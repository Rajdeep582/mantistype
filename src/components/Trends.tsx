import { useState, useMemo } from "react";
import { privateRequest } from "../account";
import { label } from "../history/stats";
import { weighted, type Result } from "../history/analyze";
import { fingers } from "../learn/progress";
import { fingerName } from "../learn/options";
import type { Settings } from "../settings";
import { exportTable } from "../learn/Community";
import "./trends.css";
export type Saved = Result & { tags?: string; note?: string; ranked?: boolean };
type Props = { rows: Saved[]; update: (rows: Saved[]) => void; s: Settings };
const day = 86400000;
function Keys({ s }: { s: Settings }) {
  const [data, set] = useState<Result[]>(),
    [message, notice] = useState("");
  async function load(n: number) {
    try {
      set(await privateRequest<Result[]>("results?view=keys&after=" + (Date.now() - n * day)));
      notice("");
    } catch {
      notice("Could not load key data.");
    }
  }
  const byFinger = fingers(s),
    items = data ? weighted(data) : [];
  const hands = Array.from({ length: 10 }, () => ({ errors: 0, hits: 0 }));
  const keys = items
    .filter((v) => Array.from(v.name).length === 1)
    .filter((v) => v.hits > 0)
    .sort((a, b) => b.errors / b.hits - a.errors / a.hits || b.hits - a.hits);
  for (const v of keys) {
    const f = byFinger(v.name);
    if (f !== undefined) {
      hands[f]!.errors += v.errors;
      hands[f]!.hits += v.hits;
    }
  }
  return (
    <>
      <div className="insight-controls">
        <span>Key accuracy · 30 most recent runs</span>
        {[30, 90].map((n) => (
          <button key={n} onClick={() => load(n)}>
            {n} days
          </button>
        ))}
      </div>
      {data && (
        <>
          <p>
            {keys
              .slice(0, 10)
              .map((v) => v.name + " " + (v.hits ? Math.round(100 - (100 * v.errors) / v.hits) + "%" : "—"))
              .join(" · ") || "No recent samples."}
          </p>
          <p>
            {hands
              .map((v, i) =>
                v.hits ? fingerName(i) + " " + Math.round(100 - (100 * v.errors) / v.hits) + "%" : "",
              )
              .filter(Boolean)
              .join(" · ")}
          </p>
        </>
      )}
      {message}
    </>
  );
}
export function Trends({ rows, update, s, subset }: Props & { subset?: Saved[] }) {
  const [days, limit] = useState(30),
    [metric, set] = useState<"wpm" | "accuracy" | "consistency">("wpm");
  const [q, search] = useState(""),
    [sort, order] = useState("Newest"),
    [n, more] = useState(10),
    [error, warn] = useState("");
  const series = useMemo(
    () => (subset ?? rows).filter((r) => !days || r.date > Date.now() - days * day),
    [rows, days, subset],
  );
  const active = useMemo(
    () =>
      series
        .filter((v) =>
          (label(v) + " " + (v.tags ?? "") + " " + (v.note ?? "")).toLowerCase().includes(q.toLowerCase()),
        )
        .sort((a, b) =>
          sort === "Fastest"
            ? b.wpm - a.wpm
            : sort === "Accuracy"
              ? b.accuracy - a.accuracy
              : sort === "Oldest"
                ? a.date - b.date
                : b.date - a.date,
        ),
    [q, sort, series],
  );
  const values = series
    .slice()
    .reverse()
    .map((r) => r[metric]);
  const max = Math.max(1, ...values.slice(-500));
  const trend = values.slice(-500).map((_, i, all) => {
    const group = all.slice(Math.max(0, i - 9), i + 1);
    return (
      (i * 600) / Math.max(1, all.length - 1) +
      "," +
      (115 - (110 * group.reduce((n, v) => n + v, 0)) / group.length / max)
    );
  });
  const dates = new Map<number, number>(),
    modes = new Map<string, number>(),
    bands = [0, 0, 0, 0];
  for (const r of subset ?? rows) {
    const date = Math.floor(r.date / day);
    dates.set(date, (dates.get(date) ?? 0) + r.elapsed);
  }
  for (const r of series) {
    modes.set(r.mode, (modes.get(r.mode) ?? 0) + r.elapsed);
    const i = r.accuracy < 90 ? 0 : r.accuracy < 95 ? 1 : r.accuracy < 98 ? 2 : 3;
    bands[i] = bands[i]! + 1;
  }
  return (
    <details className="insights trend-tools">
      <summary>Trends, activity & session tools</summary>
      <div className="insight-controls">
        {[7, 30, 90, 365, 0].map((n) => (
          <button key={n} aria-pressed={days === n} onClick={() => limit(n)}>
            {n ? n + "d" : "All"}
          </button>
        ))}
        {(["wpm", "accuracy", "consistency"] as const).map((v) => (
          <button key={v} aria-pressed={v === metric} onClick={() => set(v)}>
            {v}
          </button>
        ))}
      </div>
      <small>
        Rolling 10 · {values.length} results · scale 0–{Math.ceil(max)} · latest 500
      </small>
      <svg role="img" aria-label="Rolling average" viewBox="0 0 600 120">
        {values.length === 1 && (
          <circle cx={4} cy={115 - (110 * values[0]!) / max} r={3} fill="var(--accent)" />
        )}
        <polyline points={trend.join(" ")} stroke="var(--accent)" fill="none" strokeWidth="2" />
      </svg>
      <p>{[...modes].map(([key, v]) => key + " " + (v / 60000).toFixed(1) + " min").join(" · ")}</p>
      <p>
        Accuracy ·{" "}
        {bands.map((count, i) => ["Below 90%", "90–95%", "95–98%", "98%+"][i] + " × " + count).join(" · ")}
      </p>
      <p>Activity · last 365 days</p>
      <div className="calendar">
        {Array.from({ length: 365 }, (_, i) => {
          const date = Math.floor(Date.now() / day) - 364 + i,
            ms = dates.get(date) ?? 0;
          return (
            <i
              key={date}
              title={
                new Date(date * day).toISOString().slice(0, 10) + " · " + (ms / 60000).toFixed(1) + " min"
              }
              style={{ opacity: ms ? Math.min(1, 0.25 + ms / 900000) : 0.075 }}
            />
          );
        })}
      </div>
      <Keys s={s} />
      <div className="insight-controls">
        <input
          aria-label="Search sessions"
          placeholder="Format, tag or note"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Sort history" value={sort} onChange={(e) => order(e.target.value)}>
          {["Newest", "Oldest", "Fastest", "Accuracy"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button
          onClick={() =>
            exportTable([
              ["Date", "Test", "WPM", "Raw", "Accuracy", "Consistency", "Seconds", "Tags", "Note"],
              ...active.map((r) => [
                new Date(r.date).toISOString(),
                label(r),
                r.wpm,
                r.raw,
                r.accuracy,
                r.consistency,
                r.elapsed / 1000,
                r.tags ?? "",
                r.note ?? "",
              ]),
            ])
          }
        >
          CSV
        </button>
      </div>
      {active.slice(0, n).map((r) => (
        <details key={r.id}>
          <summary>
            {label(r)} · {r.wpm.toFixed(1)} WPM · {new Date(r.date).toLocaleDateString()} ·{" "}
            {r.ranked ? "Eligible" : "Personal"}
          </summary>
          <form
            className="insight-controls"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              void privateRequest("results/" + r.id, fields)
                .then(() => {
                  update(
                    rows.map((x) =>
                      x === r ? { ...r, tags: String(fields.tags), note: String(fields.note) } : x,
                    ),
                  );
                  warn("Saved.");
                })
                .catch(() => warn("Couldn’t save changes."));
            }}
          >
            <input
              type="text"
              name="tags"
              aria-label="Tags"
              defaultValue={r.tags}
              maxLength={100}
              placeholder="Tags"
            />
            <input
              type="text"
              name="note"
              aria-label="Note"
              defaultValue={r.note}
              maxLength={500}
              placeholder="Note"
            />
            <button>Save</button>
            <button
              type="button"
              onClick={() => {
                if (confirm("Delete this result?"))
                  void privateRequest("results/" + r.id, {}, "DELETE")
                    .then(() => update(rows.filter((v) => v !== r)))
                    .catch(() => warn("Couldn’t delete."));
              }}
            >
              Delete
            </button>
          </form>
        </details>
      ))}
      {active.length > n && <button onClick={() => more(n + 20)}>Show more</button>}
      <p role="status">{error}</p>
    </details>
  );
}
