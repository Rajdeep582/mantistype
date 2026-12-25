import { expect, it } from "vitest";
import { expanded, code, prose, corpus } from "../../src/engine/corpus";
import { Session } from "../../src/engine/session";
import { analyze, processJob } from "../../src/history/analyze";
import { recallTargets, wordStats } from "../../src/history/adaptive";
import { result } from "../../src/history/schema";
import { defaults, languages, counts } from "../../src/settings";

it("ships distinct English vocabulary, prose and multiline code", () => {
  expect(new Set(expanded).size).toBe(2000);
  expect(expanded.every((word) => /^[a-z]+$/.test(word))).toBe(true);
  expect(new Set(Object.values(prose).flat()).size).toBe(54);
  for (const key of languages) {
    expect(new Set(code[key]).size).toBeGreaterThanOrEqual(8);
    for (const snippet of code[key]) {
      expect(snippet).toMatch(/\n/);
      expect(snippet).toMatch(/^[\x20-\x7e\n]+$/);
    }
  }
});
it("learns intended words once per occurrence even with corrections and strict retries", () => {
  const target = "blue river blue river garden";
  const session = new Session(target, 0, false, true);
  for (const [i, c] of [...target.slice(0, -1)].entries()) {
    if (c === "r" && target[i + 1] === "i") {
      session.type("x", "", i * 50);
      session.type("x", "", i * 50 + 10);
    }
    session.type(c, "", i * 50 + 20);
  }
  const stats = wordStats(target, session.strokes);
  expect(stats).toContainEqual({ text: "river", attempts: 2, misses: 2 });
  expect(stats).toContainEqual({ text: "blue river", attempts: 2, misses: 2 });
  expect(stats.some((s) => s.text.includes("garden"))).toBe(false);
  const job = {
    target,
    strokes: session.strokes,
    elapsed: 2000,
    correct: session.correct,
    detail: "",
    backspaces: 0,
  };
  const row = analyze({ ...job, mode: "Words" });
  expect(result.parse(row).recall).toEqual(stats);
  for (const mode of ["Custom", "Code"] as const) expect(analyze({ ...job, mode }).recall).toBeUndefined();
  const text = processJob({ settings: { ...defaults, mode: "Adaptive" }, seed: 42, rows: [row] });
  expect(String(text)).toContain("blue river");
  expect(
    String(text)
      .split(" ")
      .filter((w) => w === "river").length,
  ).toBeGreaterThan(1);
});
it("prioritizes repeated errors, retires mastered words and remembers missed spaces", () => {
  const miss = { text: "forest", attempts: 2, misses: 2 };
  const row = { recall: [{ text: "later", attempts: 1, misses: 1 }, miss] };
  expect(recallTargets([row])[0]).toBe("forest");
  const clean = { recall: [{ ...miss, attempts: 3, misses: 0 }] };
  expect(recallTargets([clean, clean, clean, row])).not.toContain("forest");
  expect(recallTargets([...Array(30).fill(clean), row])).toEqual([]);
  const s = new Session("small town");
  for (const c of "smallxtown") s.type(c, "", s.index);
  const stats = wordStats("small town", s.strokes);
  expect(recallTargets([{ recall: stats }])).toEqual(["small town"]);
});
it.each(counts)("preserves %d words, numbers and punctuation during targeted practice", (count) => {
  for (let seed = 0; seed < 30; seed++) {
    const s = { ...defaults, mode: "Adaptive" as const, count, numbers: true, punctuation: true };
    const text = corpus(s, seed, "", ["th"], "", ["with care"]);
    expect(text.split(" ")).toHaveLength(count);
    expect(text).toMatch(/with care/i);
    expect(text).toMatch(/\d/);
    expect(text).toMatch(/\.$/);
  }
});
