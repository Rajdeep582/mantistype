import { Loading } from "./Loading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Crown, Search, Trophy, RefreshCw } from "lucide-react";
import { request, account, privateRequest } from "../account";
import { modes, durations, counts, languages, lengths, type Mode } from "../settings";
import { duration } from "../history/stats";
import {
  pageSize,
  periods,
  type Board,
  type Standing,
  type PublicProfile,
  type FormatRecord,
} from "../history/leaderboard";
import type { Actions } from "./actions";
import "./leaderboard.css";

const decimal = (n: number) => n.toFixed(2);
const pct = (n: number) => decimal(n) + "%";
const date = (n: number) =>
  new Date(n).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const base: Partial<Record<Mode, readonly string[]>> = {
  Time: durations.map((n) => n + "s"),
  Words: counts.map((n) => n + " words"),
  Adaptive: counts.map((n) => n + " words"),
  Quotes: lengths,
  Code: languages,
  Zen: ["Guided"],
  Drills: counts.map((n) => "Home row · " + n + " groups · QWERTY"),
};

function useScores<T>(path: string) {
  const [response, set] = useState<{ path: string; data?: T; error?: string }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    request<T>(path).then(
      (data) => {
        if (alive) set({ path, data });
      },
      (e) => {
        if (alive) set({ path, error: e.message });
      },
    );
    return () => {
      alive = false;
    };
  }, [path, version]);
  const current = response?.path === path ? response : undefined;
  const retry = () => {
    set(undefined);
    refresh((n) => n + 1);
  };
  return {
    data: current?.data,
    retry,
    placeholder: current?.error ? (
      <div className="rank-empty" role="alert">
        {current.error}{" "}
        <button className="secondary" onClick={retry}>
          Try again
        </button>
      </div>
    ) : (
      <Loading>Loading scores…</Loading>
    ),
  };
}
function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="rank-avatar">
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}
function PlayerRow({ row, open, mine }: { row: Standing; open: () => void; mine: boolean }) {
  const best = row.best;
  return (
    <button className="rank-line" data-place={row.rank} data-mine={mine} onClick={open}>
      <span className="place" role="img" aria-label={row.rank ? "Rank " + row.rank : "Unranked"}>
        {row.rank === 1 ? <Crown size={20} aria-hidden="true" /> : (row.rank ?? "—")}
      </span>
      <span className="rank-name">
        <Avatar name={row.displayName} />
        <span>
          <strong dir="auto">
            {row.displayName} {row.verified && <span title="Verified email">✓</span>}
          </strong>
          <small>{best ? [best.mode, best.detail].filter(Boolean).join(" · ") : "Unranked"}</small>
        </span>
        {mine && <em>You</em>}
      </span>
      <b>
        {best ? decimal(best.wpm) : "—"}
        <span className="sr-only"> WPM</span>
      </b>
      <span>
        {best ? pct(best.accuracy) : "—"}
        <span className="sr-only"> accuracy</span>
      </span>
      <span className="rank-raw">
        <span className="sr-only">Raw WPM </span>
        {best ? decimal(best.raw) : "—"}
      </span>
      <span className="rank-con">
        <span className="sr-only">Consistency </span>
        {best ? pct(best.consistency) : "—"}
      </span>
      <span className="rank-count">
        {row.tests}
        <span className="sr-only"> tests</span>
      </span>
      <span className="rank-date">{best ? date(best.date) : "—"}</span>
      <ChevronRight size={15} aria-hidden="true" />
    </button>
  );
}

function RecordRow({ row }: { row: FormatRecord }) {
  const { best } = row;
  return (
    <details className="format-row">
      <summary>
        <span>{row.detail || "Standard"}</span>
        <b>{decimal(best.wpm)}</b>
        <span>{decimal(row.avg)}</span>
        <span className="rank-low">{decimal(row.low)}</span>
        <span className="rank-acc">{pct(row.accuracy)}</span>
        <span>{row.tests}</span>
        <span className="rank-time">{duration(row.time)}</span>
        <ChevronRight size={15} />
      </summary>
      <div className="format-more">
        <div>
          <strong>Personal best · {date(best.date)}</strong>
          <span>
            {decimal(best.wpm)} WPM · {decimal(best.raw)} raw · {pct(best.accuracy)} accuracy ·{" "}
            {pct(best.consistency)} consistency · {duration(best.elapsed)}
          </span>
        </div>
        <div>
          <strong>
            {row.tests === 1 ? "1 test" : row.tests + " tests"} · {duration(row.time)}
          </strong>
          <span>
            {decimal(row.avg)} avg · {decimal(row.low)} low · {decimal(row.raw)} avg raw · {pct(row.accuracy)}{" "}
            accuracy · {pct(row.consistency)} consistency
          </span>
          <span>
            {row.errors} errors · {row.backspaces} corrections
          </span>
        </div>
      </div>
    </details>
  );
}

export function PlayerProfile({
  id,
  mine,
  back,
  backLabel,
}: {
  id: string;
  mine: boolean;
  back: () => void;
  backLabel: string;
}) {
  const { data, placeholder } = useScores<PublicProfile>("players/" + id);
  const [filter, setFilter] = useState("");
  const [flag, report] = useState("");
  const [followError, warn] = useState("");
  const [following, follow] = useState(false);
  useEffect(() => {
    if (account() && data)
      void privateRequest<{ following?: string[] }>("following")
        .then((v) => follow(!!v.following?.includes(data.id)))
        .catch(() => {});
  }, [data]);
  const records = data?.records ?? [];
  const selected = records.filter((row) => !filter || row.mode === filter);
  const tests = selected.reduce((n, r) => n + r.tests, 0);
  const mean = (key: "avg" | "accuracy" | "consistency") =>
    selected.reduce((n, r) => n + r[key] * r.tests, 0) / tests;
  const top = selected.reduce<FormatRecord | undefined>(
    (best, row) => (!best || row.best.wpm > best.best.wpm ? row : best),
    undefined,
  );
  const totals = [
    ["Best WPM", top ? decimal(top.best.wpm) : "—"],
    ["Avg WPM", tests ? decimal(mean("avg")) : "—"],
    ["Accuracy", tests ? pct(mean("accuracy")) : "—"],
    ["Consistency", tests ? pct(mean("consistency")) : "—"],
    ["Tests", tests],
    ["Time typed", duration(selected.reduce((n, r) => n + r.time, 0))],
  ];
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    el.closest("dialog")?.scrollTo(0, 0);
    el.querySelector("button")?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="player-view" ref={root}>
      <button className="rank-back" onClick={back}>
        <ArrowLeft size={15} />
        {backLabel}
      </button>
      {data ? (
        <>
          <div className="player-title">
            <Avatar name={data.displayName} />
            <div>
              <h3 dir="auto">
                {data.displayName}
                {data.verified && <span title="Verified email"> ✓</span>}
              </h3>
              {data.createdAt && <small>Joined {new Date(data.createdAt).toLocaleDateString()}</small>}
              <p>
                {data.avatar}{" "}
                {data.handle && (
                  <a href={"/u/" + data.handle} target="_blank" rel="noreferrer">
                    @{data.handle}
                  </a>
                )}{" "}
                {data.country} {data.bio}
              </p>
              {account() && data.id !== account()?.id && (
                <button
                  onClick={() =>
                    void privateRequest("follow", { id: data.id, follow: !following })
                      .then(() => {
                        follow(!following);
                        warn("");
                      })
                      .catch((e) => warn(e.message))
                  }
                >
                  {following ? "Unfollow" : "Follow"}
                </button>
              )}
              {account() && account()?.id !== data.id && (
                <button
                  disabled={flag === "Reported"}
                  onClick={() => {
                    if (confirm("Send this profile to the moderator for review?"))
                      void privateRequest("report", { id: data.id })
                        .then(() => report("Reported"))
                        .catch(() => report("Try again"));
                  }}
                >
                  {flag || "Report"}
                </button>
              )}
              {followError && <p role="status">{followError}</p>}
              <small>
                {mine || data.id === account()?.id ? "Your public profile" : "Player profile"} · All time
              </small>
            </div>
            <select
              aria-label="Profile mode"
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
            >
              <option value="">All modes</option>
              {modes
                .filter((m) => m !== "Custom")
                .map((m) => (
                  <option key={m}>{m}</option>
                ))}
            </select>
          </div>
          <dl className="rank-totals">
            {totals.map(([title, value]) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {modes
            .filter((m) => !filter || filter === m)
            .map((mode) => {
              const rows = selected
                .filter((r) => r.mode === mode)
                .sort((a, b) => a.detail.localeCompare(b.detail, "en", { numeric: true }));
              if (!rows.length) return null;
              return (
                <section className="format-group" key={mode}>
                  <h3>
                    {mode}
                    <small>
                      {rows.length} {rows.length === 1 ? "format" : "formats"}
                    </small>
                  </h3>
                  <div className="format-labels">
                    <span>Format</span>
                    <span>Best WPM</span>
                    <span>Avg</span>
                    <span className="rank-low">Low</span>
                    <span className="rank-acc">Avg acc.</span>
                    <span>Tests</span>
                    <span className="rank-time">Time typed</span>
                    <span />
                  </div>
                  {rows.map((row) => (
                    <RecordRow key={row.detail} row={row} />
                  ))}
                </section>
              );
            })}
          {!tests ? (
            <p className="rank-empty">No recorded tests {filter ? "in this mode " : ""}yet.</p>
          ) : (
            <p>Open a format to see its best run, averages, errors and corrections.</p>
          )}
        </>
      ) : (
        placeholder
      )}
    </div>
  );
}

export function Leaderboard({ a }: { a: Actions }) {
  const personal = a.panel === "Public profile";
  const [player, choose] = useState(personal ? a.user?.id : undefined);
  const [period, setPeriod] = useState<(typeof periods)[number]>("All time");
  const [mode, setMode] = useState<Mode | "">("Time");
  const [format, setFormat] = useState<string | null>("30s");
  const [all, unranked] = useState(false),
    [friends, followed] = useState(false);
  const [search, edit] = useState("");
  const [q, query] = useState("");
  const [page, go] = useState(1);
  const restore = useRef<{ index: number; scroll: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (search === q) return;
    const id = setTimeout(() => {
      query(search);
      go(1);
    }, 220);
    return () => clearTimeout(id);
  }, [search, q]);
  const params = new URLSearchParams({ mode, period, q, page: String(page) });
  if (all) params.set("all", "1");
  if (friends) params.set("friends", "1");
  if (format !== null) params.set("format", format);
  const { data, placeholder, retry } = useScores<Board>(personal ? "" : "leaderboard?" + params);
  useLayoutEffect(() => {
    if (!player && restore.current && root.current) {
      root.current.closest("dialog")!.scrollTop = restore.current.scroll;
      root.current
        .querySelectorAll<HTMLButtonElement>("button.rank-line")
        [restore.current.index]?.focus({ preventScroll: true });
      restore.current = null;
    }
  }, [player]);
  if (player)
    return (
      <PlayerProfile
        id={player}
        mine={player === a.user?.id}
        back={() => (personal ? a.open("Profile") : choose(undefined))}
        backLabel={personal ? "My records" : "Back to leaderboard"}
      />
    );
  const available = [
    ...new Set([
      ...(mode ? (base[mode] ?? []) : []),
      ...(data?.formats ?? []),
      ...(format === null ? [] : [format]),
    ]),
  ];
  const pages = Math.max(1, Math.ceil((data?.matches ?? 0) / pageSize));
  const rows = data?.players ?? [];
  const me = data?.me;
  function row(p: Standing, i: number) {
    return (
      <PlayerRow
        key={p.id}
        row={p}
        mine={p.id === a.user?.id}
        open={() => {
          restore.current = { index: i, scroll: root.current!.closest("dialog")!.scrollTop };
          choose(p.id);
        }}
      />
    );
  }
  function switchPage(n: number) {
    go(n);
    root.current!.closest("dialog")!.scrollTop = 0;
  }
  return (
    <div ref={root} className="rank-view">
      <div className="flex gap-4 flex-wrap items-center mb-3">
        <small>Three eligible runs per filter to rank · refreshes every 30s</small>
        <label>
          <input
            type="checkbox"
            checked={all}
            onChange={() => {
              unranked(!all);
              go(1);
            }}
          />{" "}
          Show unranked
        </label>
        {a.user && (
          <label>
            <input
              type="checkbox"
              checked={friends}
              onChange={() => {
                followed(!friends);
                go(1);
              }}
            />{" "}
            Following
          </label>
        )}
      </div>
      <div className="rank-filters">
        <div className="rank-period">
          {periods.map((v) => (
            <button
              key={v}
              aria-pressed={v === period}
              onClick={() => {
                setPeriod(v);
                go(1);
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <select
          aria-label="Leaderboard mode"
          value={mode}
          onChange={(e) => {
            setMode(e.currentTarget.value as Mode | "");
            setFormat(null);
            go(1);
          }}
        >
          <option value="">All modes</option>
          {modes
            .filter((m) => m !== "Custom")
            .map((m) => (
              <option key={m}>{m}</option>
            ))}
        </select>
        {mode && (
          <select
            aria-label="Leaderboard format"
            value={format ?? "*"}
            onChange={(e) => {
              setFormat(e.currentTarget.value === "*" ? null : e.currentTarget.value);
              go(1);
            }}
          >
            <option value="*">All formats</option>
            {available.map((d) => (
              <option key={d} value={d}>
                {d || "Standard"}
              </option>
            ))}
          </select>
        )}
        <div className="rank-search">
          <Search size={16} />
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-label="Find player"
            placeholder="Find player"
            maxLength={64}
            value={search}
            onChange={(e) => edit(e.currentTarget.value)}
          />
        </div>
      </div>
      {data ? (
        <>
          <div className="rank-caption">
            <span>
              {data.ranked} ranked · {data.total} registered {data.total === 1 ? "player" : "players"}
              {q && " · " + data.matches + " found"}
            </span>
            <button onClick={retry} aria-label="Refresh leaderboard" title="Refresh">
              <RefreshCw size={15} />
            </button>
          </div>
          <div className="rank-line rank-labels">
            <span>#</span>
            <span>Player</span>
            <span>WPM</span>
            <span>Accuracy</span>
            <span className="rank-raw">Raw</span>
            <span className="rank-con">Consistency</span>
            <span className="rank-count">Tests</span>
            <span className="rank-date">Achieved</span>
            <span />
          </div>
          {rows.map(row)}
          {!rows.length && (
            <p className="rank-empty">
              {!data.total
                ? "No registered players yet."
                : q
                  ? "No players match this name."
                  : "No scores on this page."}
            </p>
          )}
          {me && !rows.some((p) => p.id === me.id) && !q && (
            <div className="rank-self">{row(me, rows.length)}</div>
          )}
          {pages > 1 && (
            <div className="rank-pager">
              <button aria-label="Previous page" disabled={page === 1} onClick={() => switchPage(page - 1)}>
                <ChevronLeft size={17} />
              </button>
              {page} / {pages}
              <button aria-label="Next page" disabled={page >= pages} onClick={() => switchPage(page + 1)}>
                <ChevronRight size={17} />
              </button>
            </div>
          )}
          {me && me.tests < 3 && <small>{me.tests} / 3 eligible results for this ranking</small>}
          <p className="rank-note">
            <Trophy size={14} />
            Best eligible WPM per player. Accuracy and consistency break ties. Exact ties share rank.
            {period === "This season" && " Seasons restart on the first of each month, UTC."}
            {period === "Today" ? " Today starts at midnight UTC." : ""} Select a player for all formats.
          </p>
        </>
      ) : (
        placeholder
      )}
    </div>
  );
}
