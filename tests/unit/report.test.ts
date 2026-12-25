import { it, expect } from "vitest";
import { metrics, timeline } from "../../src/engine/metrics";
import { Session } from "../../src/engine/session";
import { summarize, groups, legacy } from "../../src/history/stats";
import { analyze } from "../../src/history/analyze";
it("debits correct letters when erased and ends the running average at the exact score", () => {
  const s = new Session("abcdef");
  s.type("a", "KeyA", 100);
  s.type("b", "KeyB", 400);
  s.erase(false, 1280);
  s.type("x", "KeyX", 2250);
  s.erase(false, 2300);
  s.type("b", "KeyB", 2420);
  s.type("c", "KeyC", 3200);
  const r = metrics(s.strokes, s.correct, 3100);
  expect(r.buckets.map((b) => b.net)).toEqual([2, -1, 1, 1]);
  expect(timeline(r.buckets, 3100)).toEqual([
    { end: 1000, wpm: 24, errors: 0 },
    { end: 2000, wpm: 6, errors: 0 },
    { end: 3100, wpm: r.wpm, errors: 1 },
  ]);
  expect(r.wpm).toBeCloseTo(36 / 3.1);
});
it("prevents random characters from advancing guided Zen, and refills without a clock", () => {
  const zen = new Session("one two", 0, true, false, () => "three four");
  for (const c of "zzz") zen.type(c, "", 0);
  expect(zen.index).toBe(0);
  expect(zen.errors).toBe(3);
  for (const c of "one two") zen.type(c, "", 100);
  expect(zen.completedWords).toBe(2);
  expect(zen.target.join("")).toBe("one two three four");
  zen.erase(true, 200);
  expect(zen.completedWords).toBe(1);
  expect(zen.next).toBe("t");
});
it("separates formats and retains a true zero score in averages and lows", () => {
  const row = analyze({
    mode: "Time",
    detail: "15s",
    correct: 0,
    elapsed: 15000,
    backspaces: 0,
    strokes: [],
  });
  const rows = [row, { ...row, wpm: 60 }, { ...row, detail: "60s", elapsed: 60000, wpm: 100 }];
  expect(groups(rows).map(([k, rs]) => [k, rs.length])).toEqual([
    ["Time 15s", 2],
    ["Time 60s", 1],
  ]);
  expect(summarize(rows)).toMatchObject({ best: 100, low: 0, avg: 160 / 3, time: 90000, n: 3 });
  expect(legacy({ ...row, mode: "Zen", detail: "" })).toBe(true);
  expect(legacy({ ...row, mode: "Zen", detail: "Guided" })).toBe(false);
});
