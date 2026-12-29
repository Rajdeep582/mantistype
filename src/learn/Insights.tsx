import { useState, useEffect, useMemo } from "react";
import type { Result } from "../history/analyze";
import type { Settings } from "../settings";
import type { Stroke } from "../engine/metrics";
import { fingers } from "./progress";
import { fingerName } from "./options";
import { account, privateRequest } from "../account";
import "./insights.css";
function Replay({ strokes, duration }: { strokes: Stroke[]; duration: number }) {
  const [at, seek] = useState(0),
    [playing, play] = useState(false),
    [speed, change] = useState(1),
    [pause, stop] = useState(true);
  const events = useMemo(
    () =>
      strokes
        .flatMap((s) =>
          s.erasedAt === undefined
            ? [{ t: s.down, s, erase: false }]
            : [
                { t: s.down, s, erase: false },
                { t: s.erasedAt, s, erase: true },
              ],
        )
        .sort((a, b) => a.t - b.t),
    [strokes],
  );
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const initial = at,
      start = performance.now(),
      until = pause ? (strokes.find((s) => s.wrong && s.down > initial)?.down ?? duration) : duration;
    const move = (time: number) => {
      const now = Math.min(until, initial + (time - start) * speed);
      seek(now);
      if (now >= until) play(false);
      else frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, pause, strokes, duration]);
  const [limit, more] = useState(20);
  const misses = useMemo(() => strokes.filter((v) => v.wrong), [strokes]);
  const cells = new Map<number, Stroke>();
  let cursor = 0;
  for (const event of events) {
    if (event.t > at) break;
    const { s } = event;
    cursor = s.position;
    if (event.erase) cells.delete(cursor);
    else cells.set(cursor, s);
  }
  const recent = [...cells.values()].filter((s) => s.position >= cursor - 70 && s.position <= cursor + 10);
  return (
    <div>
      {!!misses.length && (
        <details>
          <summary>Expected vs typed · {misses.length} errors</summary>
          {misses.slice(0, limit).map((v, i) => (
            <button
              key={i}
              onClick={() => {
                play(false);
                seek(v.down);
              }}
            >
              {(v.down / 1000).toFixed(2)}s · {JSON.stringify(v.expected)} → {JSON.stringify(v.actual)}
              {v.skippedTo
                ? " · skipped " + (v.skippedTo - v.position)
                : v.erasedAt !== undefined
                  ? " · corrected"
                  : ""}
            </button>
          ))}
          {misses.length > limit && <button onClick={() => more(limit + 20)}>Show more</button>}
        </details>
      )}
      <div className="replay">
        {recent.map((s) => (
          <span key={s.position} className={s.wrong ? "missed" : ""} title={"Expected " + s.expected}>
            {s.skippedTo !== undefined
              ? "␣…" + (s.skippedTo - s.position)
              : s.actual === "\n"
                ? "↵"
                : s.actual === " "
                  ? "␣"
                  : s.actual || s.expected}
          </span>
        ))}
        ▏
      </div>
      <div className="insight-controls">
        <button
          onClick={() => {
            if (at >= duration) seek(0);
            play(!playing);
          }}
        >
          {playing ? "Pause" : "Replay"}
        </button>
        <input
          type="range"
          aria-label="Replay position"
          min={0}
          max={duration}
          value={at}
          onChange={(e) => {
            play(false);
            seek(+e.target.value);
          }}
        />
        <span>{(at / 1000).toFixed(1)}s</span>
        <select aria-label="Playback speed" value={speed} onChange={(e) => change(+e.target.value)}>
          {[0.5, 1, 2, 4].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={pause} onChange={() => stop(!pause)} /> Pause on errors
        </label>
      </div>
    </div>
  );
}
function DetailChart({ r }: { r: Result }) {
  const [smooth, set] = useState(3),
    [lines, show] = useState(["Net", "Raw", "Errors"]);
  const series = useMemo(() => {
    let sum = 0;
    return r.buckets.map((b, i) => {
      const slice = r.buckets.slice(Math.max(0, i - smooth + 1), i + 1);
      const ms = Math.min((i + 1) * 1000, r.elapsed);
      const elapsed = Math.max(1, ms - (i + 1 - slice.length) * 1000);
      sum += b.net ?? b.raw - b.errors;
      return [
        (sum * 12000) / Math.max(1, ms),
        (slice.reduce((n, x) => n + x.raw, 0) * 12000) / elapsed,
        (slice.reduce((n, x) => n + (x.net ?? x.raw - x.errors), 0) * 12000) / elapsed,
        b.errors,
      ];
    });
  }, [r, smooth]);
  const labels = ["Net", "Raw", "Instant", "Errors"],
    colors = ["var(--accent)", "var(--dim)", "var(--ink)", "var(--error)"];
  const max = series.reduce((max, row) => Math.max(max, ...row), 1);
  return (
    <>
      <div className="insight-controls">
        {labels.map((v, i) => (
          <button
            key={v}
            style={{ color: colors[i] }}
            aria-pressed={lines.includes(v)}
            disabled={lines.length === 1 && lines[0] === v}
            onClick={() => show(lines.includes(v) ? lines.filter((k) => k !== v) : [...lines, v])}
          >
            {v}
          </button>
        ))}
        <select aria-label="Smoothing" value={smooth} onChange={(e) => set(+e.target.value)}>
          {[1, 3, 5, 10].map((v) => (
            <option key={v} value={v}>
              {v}s average
            </option>
          ))}
        </select>
      </div>
      <svg viewBox="0 0 620 132" role="img" aria-label="WPM over active time">
        {[0, 0.5, 1].map((y) => (
          <g key={y}>
            <path d={"M32 " + (116 - 105 * y) + "h580"} stroke="var(--border)" />
            <text x="0" y={120 - 105 * y} fill="currentColor" fontSize={10}>
              {Math.round(max * y)}
            </text>
          </g>
        ))}
        {labels.map((v, i) =>
          !lines.includes(v) ? null : i === 3 ? (
            <g key={v}>
              {series.map((row, n) =>
                row[3] ? (
                  <circle
                    key={n}
                    cx={32 + (575 * n) / Math.max(1, series.length - 1)}
                    cy={116 - (105 * row[3]!) / max}
                    r={Math.min(6, 2 + row[3])}
                    fill={colors[3]}
                  >
                    <title>
                      {n + 1}s · {row[3]} errors
                    </title>
                  </circle>
                ) : null,
              )}
            </g>
          ) : (
            <polyline
              key={v}
              fill="none"
              stroke={colors[i]}
              strokeWidth="1.6"
              points={series
                .map(
                  (row, n) =>
                    32 +
                    (575 * n) / Math.max(1, series.length - 1) +
                    "," +
                    (116 - (105 * Math.max(0, row[i]!)) / max),
                )
                .join(" ")}
            />
          ),
        )}
      </svg>
    </>
  );
}
function saveCard(r: Result, copy: boolean, notice?: (msg: string) => void) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 540;
  const ctx = c.getContext("2d")!,
    css = getComputedStyle(document.body);
  ctx.fillStyle = css.getPropertyValue("--bg");
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = css.getPropertyValue("--accent");
  ctx.font = "bold 36px sans-serif";
  ctx.fillText("mantistype", 65, 85);
  ctx.font = "bold 125px monospace";
  ctx.fillText(Math.round(r.wpm) + " WPM", 58, 278);
  ctx.fillStyle = css.getPropertyValue("--ink");
  ctx.font = "32px sans-serif";
  ctx.fillText(
    r.accuracy.toFixed(1) + "% accuracy     " + Math.round(r.consistency) + "% consistency",
    65,
    365,
  );
  ctx.fillText(r.mode + "  ·  " + r.detail, 65, 470, 930);
  c.toBlob((blob) => {
    if (!blob) return notice?.("Could not create image.");
    const download = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mantistype.png";
      a.click();
      notice?.("Downloaded score card.");
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    if (copy && window.ClipboardItem && navigator.clipboard?.write)
      void navigator.clipboard
        .write([new ClipboardItem({ "image/png": blob })])
        .then(() => notice?.("Score card copied."))
        .catch(download);
    else download();
  });
}
export function Insights({
  r,
  s,
  strokes,
  shareable,
}: {
  r: Result;
  s: Settings;
  strokes?: Stroke[];
  shareable?: boolean;
}) {
  const [msg, notice] = useState("");
  const [bench, compare] = useState<{
    eligible: boolean;
    prior?: number;
    total: number;
    percentile: number | null;
  }>();
  useEffect(() => {
    if (!shareable || r.mode === "Custom" || r.detail.endsWith(" · partial")) return;
    const query = new URLSearchParams({
      mode: r.mode,
      detail: r.detail,
      score: String(r.wpm),
      id: r.id,
      date: String(r.date),
    });
    let active = true;
    void import("../history/db")
      .then((m) => m.waitForSaves())
      .then(() => privateRequest<NonNullable<typeof bench>>("benchmark?" + query))
      .then((data) => {
        if (active) compare(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [r, shareable]);
  const stats = useMemo(() => {
    const finger = fingers(s),
      rows = Array.from({ length: 10 }, () => ({ hits: 0, errors: 0, latency: 0, n: 0 }));
    let same = 0,
      alt = 0,
      sn = 0,
      an = 0;
    for (const v of r.stats) {
      const [a, b, ...more] = [...v.name];
      if (!a || more.length) continue;
      const f = finger(a),
        g = b ? finger(b) : undefined;
      if (f === undefined) continue;
      if (!b) {
        const row = rows[f]!;
        row.hits += v.hits;
        row.errors += v.errors;
        row.latency += v.latency;
        row.n += v.intervals;
      } else if (a !== b && g === f) {
        same += v.latency;
        sn += v.intervals;
      } else if (g !== undefined && g < 5 !== f < 5) {
        alt += v.latency;
        an += v.intervals;
      }
    }
    const left = rows.slice(0, 5).reduce((n, v) => n + v.hits, 0),
      total = rows.reduce((n, v) => n + v.hits, 0);
    const errors = new Map<string, number>();
    let overlaps = 0,
      released = 0;
    strokes?.forEach((v, i) => {
      const prev = strokes[i - 1];
      if (prev?.up !== undefined && !v.interrupted) {
        released++;
        if (prev.up > v.down) overlaps++;
      }
      if (v.wrong) {
        const key = v.expected + " → " + (v.actual === " " ? "Space" : v.actual);
        errors.set(key, 1 + (errors.get(key) ?? 0));
      }
    });
    const half = r.elapsed / 2,
      first = r.buckets.slice(0, Math.floor(half / 1000)).reduce((n, v) => n + v.raw, 0);
    return {
      left: total ? Math.round((100 * left) / total) : null,
      rows,
      same: sn ? Math.round(same / sn) : 0,
      alt: an ? Math.round(alt / an) : 0,
      errors: [...errors].sort((a, b) => b[1] - a[1]),
      overlap: released ? Math.round((overlaps / released) * 100) : null,
      delta:
        r.elapsed >= 60000
          ? Math.round(
              (r.buckets.slice(-Math.floor(half / 1000)).reduce((n, v) => n + v.raw, 0) * 12000) / half -
                (first * 12000) / half,
            )
          : 0,
    };
  }, [r, s, strokes]);
  async function share() {
    try {
      const row = await privateRequest<{ url: string }>("share", { id: r.id });
      notice(location.origin + row.url);
    } catch {
      notice("Sharing requires a saved, eligible result. Try again after sync.");
    }
  }
  return (
    <details className="insights">
      <summary>Detailed analysis {strokes ? "& replay" : ""}</summary>
      {bench && (
        <p>
          {bench.prior !== undefined &&
            (r.wpm > bench.prior
              ? "Above prior ranked best by "
              : r.wpm === bench.prior
                ? "Matched prior ranked best · "
                : "Prior ranked best · ") +
              (r.wpm > bench.prior ? (r.wpm - bench.prior).toFixed(1) : bench.prior.toFixed(1)) +
              " WPM"}{" "}
          {bench.percentile !== null &&
            " · Faster than " + bench.percentile + "% of " + bench.total + " eligible results"}
        </p>
      )}
      <DetailChart r={r} />
      {strokes && <Replay strokes={strokes} duration={r.elapsed} />}
      <p>
        {stats.left === null ? "No mapped finger data" : `Left ${stats.left}% · Right ${100 - stats.left}%`}{" "}
        {stats.overlap !== null && " · " + stats.overlap + "% overlapping presses"}{" "}
        {r.elapsed >= 60000 && " · Second half " + (stats.delta > 0 ? "+" : "") + stats.delta + " raw WPM"}
      </p>
      <p>
        Same finger {stats.same || "—"} ms · Alternating hands {stats.alt || "—"} ms
      </p>
      <div className="finger-report">
        {stats.rows.map(
          (v, i) =>
            v.hits > 0 && (
              <div key={i}>
                <b>{fingerName(i)}</b>
                <br />
                {v.errors}/{v.hits} misses · {v.n ? Math.round(v.latency / v.n) + "ms" : "—"}
              </div>
            ),
        )}
      </div>
      {stats.errors.length > 0 && (
        <p>
          Expected → typed ·{" "}
          {stats.errors
            .slice(0, 8)
            .map(([k, v]) => k + " ×" + v)
            .join(" · ")}
        </p>
      )}
      <p>
        {stats.delta < -8
          ? "Speed fell in the second half. Try a shorter, steady round."
          : stats.same > stats.alt + 50 && stats.alt
            ? "Try the same-finger drill to smooth those transitions."
            : r.accuracy < 96
              ? "Slow down for a clean round before increasing your pace."
              : "Try reading one word ahead while keeping an even rhythm."}{" "}
        <a href="/learn#workouts">Open workouts →</a>
      </p>
      <div className="insight-controls">
        <button onClick={() => saveCard(r, false)}>Download PNG</button>
        <button onClick={() => saveCard(r, true, notice)}>Copy card</button>
        {shareable && bench?.eligible && account() && r.detail && (
          <button onClick={share}>Publish score link</button>
        )}
      </div>
      {msg && <p role="status">{msg.startsWith("http") ? <a href={msg}>{msg}</a> : msg}</p>}
    </details>
  );
}
