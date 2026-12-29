import { wordStats, recallTargets, type Recall } from "./adaptive.ts";
import { metrics, type Stroke } from "../engine/metrics.ts";
import type { Mode } from "../settings";
import { corpus } from "../engine/corpus.ts";
import type { Settings } from "../settings";
export type Stat = {
  name: string;
  hits: number;
  errors: number;
  latency: number;
  dwell: number;
  flight: number;
  intervals: number;
  releases: number;
  flights: number;
};
export type Job = {
  target?: string;
  strokes: Stroke[];
  correct: number;
  elapsed: number;
  mode: Mode;
  detail: string;
  backspaces: number;
};
export type Learning = { stats: Stat[]; recall?: Recall[] };
export type Drill = { settings: Settings; seed: number; rows: Learning[] };
export function analyze({ target, strokes, correct, elapsed, mode, detail, backspaces }: Job) {
  const groups = new Map<string, Stat>();
  for (let i = 0; i < strokes.length; i++) {
    const stroke = strokes[i]!,
      prev = strokes[i - 1];
    const char = stroke.expected;
    if (char.length > 12) continue;
    let name = char;
    for (let size = 1; size <= 4; size++) {
      if (size > 1) {
        const before = strokes[i - size + 1];
        if (
          !before ||
          strokes[i - size + 2]?.interrupted ||
          before.position !== stroke.position - size + 1 ||
          /\s/.test(name + before.expected) ||
          before.expected.length + name.length > 12
        )
          break;
        name = before.expected + name;
      }
      const stat = groups.get(name) ?? {
        name,
        hits: 0,
        errors: 0,
        latency: 0,
        dwell: 0,
        flight: 0,
        intervals: 0,
        releases: 0,
        flights: 0,
      };
      stat.hits++;
      stat.errors += Number(stroke.wrong);
      if (prev && !stroke.interrupted && stroke.down >= prev.down && stroke.down - prev.down < 3000) {
        stat.latency += stroke.down - prev.down;
        stat.intervals++;
        if (prev.up !== undefined) {
          stat.flight += stroke.down - prev.up;
          stat.flights++;
        }
      }
      if (stroke.up !== undefined) {
        stat.dwell += stroke.up - stroke.down;
        stat.releases++;
      }
      groups.set(name, stat);
    }
  }
  return {
    id: String(crypto.randomUUID()),
    date: Date.now(),
    mode,
    detail,
    backspaces,
    ...metrics(strokes, correct, elapsed),
    stats: [...groups.values()],
    ...(target && mode !== "Custom" && mode !== "Code" ? { recall: wordStats(target, strokes) } : {}),
  };
}
export type Result = ReturnType<typeof analyze>;
export function score(s: Stat) {
  return (1200 * s.errors) / (s.hits + 1) + s.latency / Math.max(1, s.intervals);
}
export function weak(stats: Stat[], size: number) {
  return stats
    .filter((s) => Array.from(s.name).length === size && !/\s/.test(s.name) && (s.errors || s.latency))
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3)
    .map((s) => s.name);
}
export function weighted(results: Learning[]) {
  const all = new Map<string, Stat>();
  for (const [i, r] of results.slice(0, 30).entries()) {
    const weight = 0.88 ** i;
    for (const stat of r.stats) {
      const row = all.get(stat.name);
      const next = row ?? { ...stat };
      for (const key of [
        "errors",
        "hits",
        "latency",
        "intervals",
        "releases",
        "flights",
        "dwell",
        "flight",
      ] as const)
        next[key] = (row?.[key] ?? 0) + stat[key] * weight;
      all.set(stat.name, next);
    }
  }
  return [...all.values()];
}
export function aggregate(results: Learning[]) {
  const combined = weighted(results);
  return [...weak(combined, 1), ...weak(combined, 2), ...weak(combined, 3).slice(0, 1)];
}
export function processJob(job: Job | Drill) {
  return "strokes" in job
    ? analyze(job)
    : corpus(job.settings, job.seed, "", aggregate(job.rows), "", recallTargets(job.rows));
}
