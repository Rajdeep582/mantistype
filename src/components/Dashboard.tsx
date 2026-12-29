import { Loading } from "./Loading";
import { useState, useEffect, useMemo, useRef } from "react";
import { ChevronRight, Pencil, Check, Trophy, UserRound, LogOut } from "lucide-react";
import type { Actions } from "./actions";
import { editAccount, signOut } from "../account";
import { history, fetchResult } from "../history/db";
import type { Result } from "../history/analyze";
import { download, restore } from "../history/backup";
import { Trends } from "./Trends";
import { summarize, duration, groups, label, legacy } from "../history/stats";
import { modes, type Mode } from "../settings";

const rounded = Math.round;
function Profile({ a }: { a: Actions }) {
  const [editing, edit] = useState(false);
  const { displayName, goal } = a.user!;
  const [busy, wait] = useState(false);
  const [issue, report] = useState("");
  if (editing)
    return (
      <form
        className="edit-profile"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          wait(true);
          try {
            await editAccount(String(data.get("name")).trim(), Number(data.get("goal")));
            edit(false);
          } catch (e) {
            report((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Display name
          <input
            name="name"
            pattern={".*\\S.*"}
            required
            defaultValue={displayName}
            maxLength={32}
            placeholder="Typist"
          />
        </label>
        <label>
          WPM goal
          <input
            name="goal"
            defaultValue={goal || ""}
            type="number"
            min={0}
            max={500}
            placeholder="Optional"
          />
        </label>
        <button type="button" onClick={() => edit(false)}>
          Cancel
        </button>
        <button disabled={busy} className="primary">
          <Check size={16} /> Save
        </button>
        {issue && <p role="alert">{issue}</p>}
      </form>
    );
  return (
    <div className="identity">
      <div className="initial" aria-hidden="true">
        {displayName ? Array.from(displayName)[0]?.toUpperCase() : <UserRound />}
      </div>
      <div>
        <strong>{displayName || "Typist"}</strong>
        <a href="/account">Account & privacy →</a>
        <small>Signed in{goal ? " · Goal " + goal + " WPM" : ""}</small>
      </div>
      <button className="edit-name" onClick={() => edit(true)} aria-label="Edit profile" title="Edit profile">
        <Pencil size={16} />
      </button>
      <button
        className="sign-out"
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await signOut();
          } catch {
            report("Unable to sign out. Check your connection.");
            wait(false);
          }
        }}
      >
        <LogOut size={16} /> Sign out
      </button>
      {issue && <p role="alert">{issue}</p>}
    </div>
  );
}

function Trend({ rows, open }: { rows: Result[]; open: Actions["result"] }) {
  const latest = rows.slice(0, 24).reverse();
  const [hover, setHover] = useState<Result>();
  const max = Math.max(1, ...latest.map((r) => r.wpm));
  const current = hover ?? latest.at(-1)!;
  return (
    <section className="trend">
      <div>
        <span>Last {latest.length} tests</span>
        <span>
          {new Date(current.date).toLocaleDateString()} · {rounded(current.wpm)} WPM
        </span>
      </div>
      <div className="bars" onPointerLeave={() => setHover(undefined)}>
        {latest.map((r) => (
          <button
            key={r.id}
            onFocus={() => setHover(r)}
            onBlur={() => setHover(undefined)}
            onPointerEnter={() => setHover(r)}
            onClick={() => open(r)}
            aria-label={
              label(r) + " · " + new Date(r.date).toLocaleString() + " · " + rounded(r.wpm) + " WPM"
            }
            data-selected={current.id === r.id}
          >
            <i style={{ height: (r.wpm / max) * 100 + "%" }} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function Dashboard({ a }: { a: Actions }) {
  const [rows, set] = useState<Result[]>();
  const [mode, choose] = useState<Mode | "">("");
  const [detail, filter] = useState("");
  const [limit, more] = useState(20);
  const [problem, report] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    history()
      .then(set)
      .catch((e) => report(e.message));
    return () => {
      alive.current = false;
    };
  }, []);
  async function openResult(row: Result) {
    try {
      const data = await fetchResult(row.id);
      if (alive.current) a.result(data);
    } catch (e) {
      report((e as Error).message);
    }
  }
  const ranked = useMemo(
    () => rows?.filter((r) => !legacy(r) && !r.detail.endsWith(" · partial")) ?? [],
    [rows],
  );
  const byMode = useMemo(
    () => (mode ? (rows ?? []).filter((r) => r.mode === mode) : (rows ?? [])),
    [rows, mode],
  );
  const filtered = useMemo(
    () => (detail ? byMode.filter((r) => label(r) === detail) : byMode),
    [byMode, detail],
  );
  const records = a.panel === "Profile";
  const scored = useMemo(
    () => (records ? ranked : filtered.filter((r) => !legacy(r) && !r.detail.endsWith(" · partial"))),
    [records, ranked, filtered],
  );
  const totals = useMemo(() => summarize(scored), [scored]);
  const variants = useMemo(() => groups(byMode), [byMode]);
  function select(m: Mode | "", variant = "") {
    choose(m);
    filter(variant);
    more(20);
  }
  const n = totals.n;
  return (
    <>
      <div className="profile-bar">
        <Profile a={a} />
        <div className="switcher">
          <button aria-pressed={records} onClick={() => a.open("Profile")}>
            Records
          </button>
          <button aria-pressed={!records} onClick={() => a.open("History")}>
            History
          </button>
          <button onClick={() => a.open("Public profile")}>Public profile</button>
        </div>
      </div>
      <details className="insights">
        <summary>Backup & import</summary>
        <div className="insight-controls">
          <button onClick={() => void download(a.s).catch(() => report("Backup unavailable."))}>
            Export JSON
          </button>
          <label>
            Import private history{" "}
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const data = await restore(f);
                  if (!data.saved) throw Error();
                  set(await history());
                  a.notice("History imported");
                } catch {
                  a.notice("Could not import backup.");
                }
              }}
            />
          </label>
        </div>
      </details>
      {problem ? (
        <p role="alert">{problem}</p>
      ) : !rows ? (
        <Loading>Loading history…</Loading>
      ) : !rows.length ? (
        <p className="empty-stats">
          Your completed sessions will appear here.{" "}
          {a.s.saveHistory ? "Results are saved to your account." : "Saving is off in Settings."}
        </p>
      ) : (
        <>
          {!records && <Trends s={a.s} rows={rows} subset={filtered} update={set} />}
          {!records && (
            <div className="stats-filters">
              <select
                aria-label="Filter mode"
                value={mode}
                onChange={(e) => select(e.target.value as Mode | "")}
              >
                <option value="">All modes</option>
                {modes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <select
                aria-label="Filter format"
                value={detail}
                onChange={(e) => select(mode, e.target.value)}
              >
                <option value="">All formats</option>
                {variants.map(([name]) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="totals">
            {[
              ["Best WPM", n ? rounded(totals.best) : "—"],
              ["Avg WPM", n ? rounded(totals.avg) : "—"],
              ["Low WPM", n ? rounded(totals.low) : "—"],
              ["Accuracy", n ? rounded(totals.accuracy) + "%" : "—"],
              ["Tests", n],
              ["Time typed", duration(totals.time)],
            ].map(([title, value]) => (
              <div key={title}>
                <small>{title}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          {records ? (
            <>
              {a.user!.goal > 0 && (
                <div className="goal">
                  <Trophy size={16} />
                  <span>
                    {rounded(totals.best)} / {a.user!.goal} WPM
                  </span>
                  <progress value={totals.best} max={a.user!.goal} aria-label="Speed goal" />
                </div>
              )}
              <h3>Personal records</h3>
              <div className="score-list records">
                <div>
                  <span>Format</span>
                  <span>Best</span>
                  <span>Avg</span>
                  <span>Low</span>
                  <span>Tests</span>
                  <span>Time typed</span>
                </div>
                {groups(ranked).map(([name, list]) => {
                  const summary = summarize(list);
                  return (
                    <button
                      key={name}
                      onClick={() => {
                        select(list[0]!.mode, name);
                        a.open("History");
                      }}
                    >
                      <span>{name}</span>
                      <b>{rounded(summary.best)}</b>
                      <span>{rounded(summary.avg)}</span>
                      <span>{rounded(summary.low)}</span>
                      <span>{summary.n}</span>
                      <span>{duration(summary.time)}</span>
                      <ChevronRight size={15} />
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {n > 1 && <Trend key={mode + detail} rows={scored} open={openResult} />}
              <h3>Session history</h3>
              {!filtered.length ? (
                <p>No saved sessions for this format.</p>
              ) : (
                <div className="score-list past">
                  <div>
                    <span>Test</span>
                    <span>WPM</span>
                    <span>Raw</span>
                    <span>Acc.</span>
                    <span>Time</span>
                    <span>Completed</span>
                  </div>
                  {filtered.slice(0, limit).map((r) => (
                    <button key={r.id} onClick={() => openResult(r)}>
                      <span>{label(r)}</span>
                      <b>{rounded(r.wpm)}</b>
                      <span>{rounded(r.raw)}</span>
                      <span>{rounded(r.accuracy)}%</span>
                      <span>{duration(r.elapsed)}</span>
                      <span>
                        {new Date(r.date).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </div>
              )}
              {filtered.length > limit && (
                <button className="more-tests" onClick={() => more(limit + 20)}>
                  Show more
                </button>
              )}
            </>
          )}
          {(records ? ranked.length !== rows.length : n !== filtered.length) && (
            <p>
              Partial tests and earlier free typing sessions are available in History and excluded from
              records.
            </p>
          )}
        </>
      )}
    </>
  );
}
