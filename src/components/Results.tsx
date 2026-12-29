import { keyHint } from "../shortcuts";
import { Insights } from "../learn/Insights";
import type { Stroke } from "../engine/metrics";
import { timeline } from "../engine/metrics";
import { recent } from "../history/db";
import { label, summarize } from "../history/stats";
import { useMemo, useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  ArrowRight,
  AudioLines,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  Keyboard as KeyboardIcon,
} from "lucide-react";
import { Keyboard } from "../view/keyboard";
import { weak, type Result, type Stat } from "../history/analyze";
import type { Settings } from "../settings";
import { systemMap } from "../engine/layout";
function Chart({ r, previous }: { r: Result; previous: Result[] }) {
  const { samples, raw } = useMemo(() => {
    // For older runs without deletions, raw minus errors recovers exact net counts.
    const missing = r.buckets.some((b) => b.net === undefined);
    const raw = missing && r.backspaces > 0;
    const data = missing && !raw ? r.buckets.map((b) => ({ ...b, net: b.raw - b.errors })) : r.buckets;
    return { samples: timeline(data, r.elapsed), raw };
  }, [r]);
  const [cursor, inspect] = useState<number | null>(null);
  const baseline = previous.length
    ? previous.reduce((sum, row) => sum + (raw ? row.raw : row.wpm), 0) / previous.length
    : null;
  if (samples.length < 2 || r.elapsed <= 0)
    return (
      <div className="legend short-test">
        <span>Test too short to chart speed changes</span>
        <span>
          {r.errors} {r.errors === 1 ? "error" : "errors"} · {r.backspaces}{" "}
          {r.backspaces === 1 ? "correction" : "corrections"}
        </span>
      </div>
    );
  const max = samples.reduce((m, b) => Math.max(m, b.wpm), baseline ?? 0);
  const step = Math.max(5, Math.ceil((max * 1.06) / 20) * 5);
  const x = (t: number) => (t / r.elapsed) * 100;
  const y = (speed: number) => 100 - (speed / (step * 4)) * 100;
  const points = samples.map((b) => x(b.end) * 10 + "," + y(b.wpm) * 2);
  const last = samples.at(-1)!;
  const active = cursor === null ? null : samples[cursor];
  const info = (b: typeof last) =>
    (b.end / 1000).toFixed(1) +
    "s · " +
    b.wpm.toFixed(1) +
    " WPM · " +
    b.errors +
    (b.errors === 1 ? " error" : " errors");
  const pace = raw ? "Raw WPM" : "WPM";
  return (
    <section className="chart" aria-label="Speed over time">
      <div className="legend">
        <span>
          <i />
          {pace} · running average
        </span>
        {baseline !== null && (
          <span title={previous.map((row) => Math.round(raw ? row.raw : row.wpm) + " WPM").join(" · ")}>
            <i />
            {previous.length === 1 ? "Previous test" : "Last " + previous.length + " average"} ·{" "}
            {Math.round(baseline)}
          </span>
        )}
        <span>
          <i />
          {r.errors} {r.errors === 1 ? "error" : "errors"} · {r.backspaces}{" "}
          {r.backspaces === 1 ? "correction" : "corrections"}
        </span>
      </div>
      <div className="plot">
        {[0, 1, 2, 3, 4].map((k) => (
          <div key={k} className="grid-line" style={{ bottom: k * 25 + "%" }}>
            <span>{step * k}</span>
          </div>
        ))}
        {[0, 1, 2, 3, 4].map((k) => (
          <span key={k} className="time-label" style={{ left: k * 25 + "%" }}>
            {Number(((r.elapsed * k) / 4000).toFixed(r.elapsed < 400 ? 3 : r.elapsed < 4000 ? 2 : 1))}s
          </span>
        ))}
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--accent)" stopOpacity=".24" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {baseline !== null && (
            <path
              d={"M0 " + y(baseline) * 2 + "H1000"}
              stroke="var(--dim)"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {points.length > 1 && (
            <>
              <polygon
                points={points.join(" ") + " 1000,200 " + x(samples[0]!.end) * 10 + ",200"}
                fill="url(#fade)"
              />
              <polyline
                points={points.join(" ")}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {samples.map((b, i) =>
          b.errors > 0 || i === samples.length - 1 || samples.length < 16 ? (
            <i
              key={i}
              className={b.errors ? "mistake" : ""}
              style={{ left: x(b.end) + "%", top: y(b.wpm) + "%" }}
            />
          ) : null,
        )}
        {active && (
          <>
            <div className="guide-line" style={{ left: x(active.end) + "%" }}>
              <i style={{ top: y(active.wpm) + "%" }} />
            </div>
            <output style={{ left: "clamp(104px, " + x(active.end) + "%, 100% - 104px)" }}>
              {info(active)}
            </output>
          </>
        )}
        <input
          type="range"
          aria-label={"Inspect " + pace + " over time"}
          min={0}
          max={samples.length - 1}
          value={cursor ?? samples.length - 1}
          aria-valuetext={info(active ?? last)}
          onFocus={() => inspect(cursor ?? samples.length - 1)}
          onBlur={() => inspect(null)}
          onPointerLeave={() => inspect(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const at = ((e.clientX - box.left) / box.width) * r.elapsed;
            inspect(
              samples.reduce(
                (best, b, i) => (Math.abs(b.end - at) < Math.abs(samples[best]!.end - at) ? i : best),
                0,
              ),
            );
          }}
          onChange={(e) => inspect(Number(e.target.value))}
        />
      </div>
      {raw && <small>Raw speed is shown because this session predates correction timing.</small>}
    </section>
  );
}
const measures = ["Errors", "Latency", "Dwell", "Flight"] as const;
type Measure = (typeof measures)[number];
function value(stat: Stat, m: Measure) {
  if (m === "Errors") return stat.errors;
  if (m === "Latency") return stat.intervals ? Math.round(stat.latency / stat.intervals) : null;
  if (m === "Flight") return stat.flights ? Math.round(stat.flight / stat.flights) : null;
  return stat.releases ? Math.round(stat.dwell / stat.releases) : null;
}
function display(c: string) {
  return c === " " ? "Space" : c === "\n" ? "Enter" : c;
}
function Heat({ r, s }: { r: Result; s: Settings }) {
  const board = useRef<SVGSVGElement>(null);
  const [measure, set] = useState<Measure>("Errors");
  const [key, select] = useState("");
  const [pair, choose] = useState("");
  useLayoutEffect(() => {
    const host = board.current!;
    const signals = new AbortController();
    function render(os?: Map<string, string>) {
      if (signals.signal.aborted) return;
      const keyboard = new Keyboard(host, s, os, true);
      // Shifted and unshifted symbols belong to the same physical key.
      const scores = new Map<string, Stat>();
      for (const stat of r.stats) {
        if (pair ? stat.name !== pair : Array.from(stat.name).length !== 1) continue;
        const used = new Set<string>();
        for (const c of stat.name) {
          const code = keyboard.model.chars.get(c)?.code;
          if (!code || used.has(code)) continue;
          used.add(code);
          const row = scores.get(code);
          if (!row) {
            scores.set(code, { ...stat, name: display(stat.name) });
            continue;
          }
          row.name += " / " + display(stat.name);
          row.hits += stat.hits;
          row.errors += stat.errors;
          row.intervals += stat.intervals;
          row.releases += stat.releases;
          row.dwell += stat.dwell;
          row.flight += stat.flight;
          row.flights += stat.flights;
          row.latency += stat.latency;
        }
      }
      const max = Math.max(1, ...Array.from(scores.values(), (st) => Math.abs(value(st, measure) ?? 0)));
      for (const [code, cap] of keyboard.caps) {
        const entry = scores.get(code);
        if (!entry) continue;
        const amount = value(entry, measure);
        const label =
          entry.name +
          " · " +
          (amount === null
            ? "No samples"
            : amount + (measure === "Errors" ? (amount === 1 ? " error" : " errors") : " ms")) +
          " · " +
          entry.hits +
          (entry.hits === 1 ? " attempt" : " attempts");
        const face = cap.querySelector<SVGElement>(".face")!;
        const color = measure === "Errors" ? "var(--error)" : "var(--accent)";
        face.style.fill =
          "color-mix(in srgb," +
          color +
          " " +
          (amount === null || amount === 0 ? 0 : 6 + (Math.abs(amount) / max) * 39) +
          "%,var(--key))";
        if (pair) cap.classList.add("selected");
        cap.setAttribute("tabindex", "0");
        cap.setAttribute("role", "button");
        cap.setAttribute("aria-label", label);
        const show = () => select(label);
        cap.addEventListener("pointerenter", show, { signal: signals.signal });
        cap.addEventListener("focus", show, { signal: signals.signal });
        cap.addEventListener("click", show, { signal: signals.signal });
        cap.addEventListener(
          "keydown",
          (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              show();
            }
          },
          { signal: signals.signal },
        );
      }
    }
    if (s.layout === "Auto") systemMap().then(render);
    else render();
    return () => signals.abort();
  }, [r, s, measure, pair]);
  const keys = weak(r.stats, 1);
  const pairs = r.stats
    .filter((st) => st.name.length === 2 && st.intervals)
    .sort((a, b) => b.latency / b.intervals - a.latency / a.intervals)
    .slice(0, 3);
  return (
    <>
      <div className="heat-tools flex items-center justify-between">
        <span>{key || "Key heatmap"}</span>
        <div>
          {measures.map((m) => (
            <button
              key={m}
              aria-pressed={measure === m}
              onClick={() => {
                set(m);
                select("");
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {measure === "Flight" && <p>Release to next press, in ms. Negative values mean the keys overlapped.</p>}
      <svg ref={board} className="keyboard" aria-label="Session heatmap" />
      <div className="weak flex justify-between">
        <span>
          Focus keys <b>{keys.join("  ·  ") || "—"}</b>
        </span>
        <span>
          {pairs.length ? "Slow pairs" : "No timed pairs yet"}{" "}
          {pairs.map((p) => (
            <button
              key={p.name}
              aria-pressed={pair === p.name}
              onClick={() => {
                choose(pair === p.name ? "" : p.name);
                select("");
              }}
            >
              {p.name} {value(p, "Latency")}ms
            </button>
          ))}
        </span>
      </div>
    </>
  );
}
export default function Results({
  r,
  s,
  restart,
  drill,
  stats,
  signedIn,
  retry,
  missed,
  strokes,
  practiceMisses,
  failed,
}: {
  failed: boolean;
  retry?: () => void;
  missed: string[];
  strokes?: Stroke[];
  practiceMisses: () => void;
  r: Result;
  s: Settings;
  restart: () => void;
  drill: () => void;
  stats: () => void;
  signedIn: boolean;
}) {
  const [previous, compare] = useState<Result[]>([]);
  const [heat, expand] = useState(false);
  useEffect(() => {
    let active = true;
    if (!signedIn || failed) {
      compare([]);
      return;
    }
    recent(r).then((rows) => {
      if (active) compare(rows);
    });
    return () => {
      active = false;
    };
  }, [r, signedIn, failed]);
  const diff = Math.round((r.wpm - summarize(previous).avg) * 10) / 10;
  return (
    <main className="results">
      <div className="result-head">
        <h1>
          {label(r)} <span>· {failed ? "Challenge failed" : "Session complete"}</span>
        </h1>
        <button onClick={stats}>
          <ChartNoAxesColumn size={17} />{" "}
          {signedIn || failed ? "View stats" : s.saveHistory ? "Sign in to save" : "View stats"}{" "}
          <ChevronRight size={14} />
        </button>
      </div>
      {failed && (
        <p className="failure" role="status">
          {r.detail.endsWith("Master") ? "A key didn’t match." : "A word was submitted with a mistake."} This
          attempt won’t be saved.
        </p>
      )}
      <dl>
        <div className="headline">
          <dt>WPM</dt>
          <dd title={r.wpm.toFixed(2)}>{Math.round(r.wpm)}</dd>
        </div>
        <div>
          <dt>Raw WPM</dt>
          <dd>{Math.round(r.raw)}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>
            {r.accuracy < 100 && r.accuracy >= 99.5
              ? Math.floor(r.accuracy * 10) / 10
              : Math.round(r.accuracy)}
            %
          </dd>
        </div>
        <div>
          <dt>Consistency</dt>
          <dd>{Math.round(r.consistency)}%</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{(r.elapsed / 1000).toFixed(1)}s</dd>
        </div>
      </dl>
      {(s.pace && r.mode !== "Zen") || s.accuracyGoal || s.consistencyGoal ? (
        <fieldset className="goal-line" aria-label="Practice targets">
          {(
            [
              [r.mode === "Zen" ? 0 : s.pace, r.wpm, "WPM"],
              [s.accuracyGoal, r.accuracy, "% accuracy"],
              [s.consistencyGoal, r.consistency, "% consistency"],
            ] as const
          ).map(
            ([goal, score, name]) =>
              Number(goal) > 0 && (
                <span key={name} data-met={score >= goal}>
                  {score >= goal ? "✓" : "Target"} {goal}
                  {name === "WPM" ? " " : ""}
                  {name}
                </span>
              ),
          )}
        </fieldset>
      ) : null}
      <Chart r={r} previous={previous} />
      <div className="review-line">
        <button onClick={() => expand(!heat)} aria-expanded={heat} aria-label="Key heatmap">
          <KeyboardIcon size={18} />
          Key heatmap <ChevronDown size={15} />
        </button>
        {!heat && <small>{weak(r.stats, 1).join(" · ")}</small>}
        {retry && (
          <button onClick={retry} title={keyHint("j")}>
            Retry passage
          </button>
        )}
        {missed.length > 0 && <button onClick={practiceMisses}>Practice mistakes ({missed.length})</button>}
        {previous.length > 0 && (
          <span className="comparison">
            <b>
              {diff > 0 ? "+" : ""}
              {diff} WPM
            </b>{" "}
            vs {previous.length === 1 ? "last test" : "last " + previous.length + " average"}{" "}
            <span>{previous.map((row) => Math.round(row.wpm)).join(" · ")}</span>
          </span>
        )}
      </div>
      {heat && (
        <>
          <div className="stroke-review">
            <span>{r.buckets.reduce((n, b) => n + b.raw, 0)} keystrokes</span>
            <span>{Math.round(r.wpm * 5)} correct characters/min</span>
            {missed.length > 0 && (
              <span>
                Review{" "}
                <b>
                  {missed
                    .slice(0, 6)
                    .map((word) => Array.from(word).slice(0, 24).join(""))
                    .join(" · ")}
                </b>
              </span>
            )}
          </div>
          <Heat r={r} s={s} />
        </>
      )}
      <Insights r={r} s={s} strokes={strokes} shareable={signedIn && !failed} />
      <div className="actions flex justify-center gap-3">
        <button className="secondary" onClick={drill}>
          <AudioLines size={17} /> Practice weak keys
        </button>
        <button className="primary" onClick={restart}>
          Next test <ArrowRight size={17} />
        </button>
      </div>
    </main>
  );
}
