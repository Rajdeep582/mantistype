import type { Result } from "./analyze";

export function legacy(r: Result) {
  return r.mode === "Zen" && !r.detail;
}
export function label(r: Result) {
  return legacy(r)
    ? "Zen · Free typing"
    : [r.mode === "Words" ? "" : r.mode, r.detail].filter(Boolean).join(" ");
}
export function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return (ms / 1000).toFixed(1) + "s";
  const h = Math.floor(seconds / 3600);
  return [h && h + "h", Math.floor((seconds % 3600) / 60) + "m", (seconds % 60) + "s"]
    .filter(Boolean)
    .join(" ");
}
export function summarize(rows: Result[]) {
  let total = 0,
    accuracy = 0,
    time = 0,
    best = 0,
    low = Infinity;
  for (const r of rows) {
    total += r.wpm;
    time += r.elapsed;
    accuracy += r.accuracy;
    best = Math.max(best, r.wpm);
    low = Math.min(low, r.wpm);
  }
  const n = rows.length;
  return { n, best, low: n ? low : 0, avg: n ? total / n : 0, accuracy: n ? accuracy / n : 0, time };
}
export function groups(rows: Result[]) {
  const map = new Map<string, Result[]>();
  for (const r of rows) {
    const key = label(r);
    const group = map.get(key);
    if (group) group.push(r);
    else map.set(key, [r]);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
}
