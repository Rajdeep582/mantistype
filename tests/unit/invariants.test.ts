import { it, expect, vi } from "vitest";
import { Session, split } from "../../src/engine/session";
import { layout, tables, systemMap } from "../../src/engine/layout";
import { random, corpus, expanded, code, prose } from "../../src/engine/corpus";
import { metrics, timeline } from "../../src/engine/metrics";
import {
  defaults,
  layouts,
  dictionaries,
  counts,
  durations,
  languages,
  lengths,
  schema,
} from "../../src/settings";
import { analyze, aggregate } from "../../src/history/analyze";
import { result } from "../../src/history/schema";
const printable = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join("");
it.each(layouts)("%s covers all keys without overlapping or missing targets", (name) => {
  for (const iso of [false, true]) {
    const { keys, chars } = layout(name, iso);
    expect(new Set(keys.map((k) => k.code)).size).toBe(iso ? 62 : 61);
    for (const k of keys) {
      expect(k.x).toBeGreaterThanOrEqual(0);
      expect(k.x + k.width).toBeLessThanOrEqual(15);
      expect(k.finger).toBeGreaterThanOrEqual(0);
      expect(k.finger).toBeLessThan(10);
      expect(
        keys.some((other) => other !== k && other.y === k.y && other.x >= k.x && other.x < k.x + k.width),
      ).toBe(false);
    }
    const missing = [...(printable + "\n")].filter((c) => !chars.has(c));
    if (iso || (name !== "AZERTY" && name !== "QWERTZ")) expect(missing).toEqual([]);
    for (const [c, t] of chars) {
      const cap = keys.find((k) => k.code === t.code)!;
      expect(cap).toBeDefined();
      if (c !== " " && c !== "\n" && t.shift !== "AltRight") expect(t.shift ? cap.upper : cap.label).toBe(c);
      if (t.shift) expect(keys.some((k) => k.code === t.shift)).toBe(true);
    }
  }
});
it.each(layouts.slice(2))("Auto uses the %s OS legends", (name) => {
  const manual = layout(name, true),
    os = new Map(manual.keys.filter((k) => k.label.length === 1).map((k) => [k.code, k.label]));
  const auto = layout("Auto", true, os);
  for (const c of tables[name]) expect(auto.chars.get(c)?.code).toBe(manual.chars.get(c)?.code);
});
it.each(languages)("every %s sample can be completed with correct case and indentation", (language) => {
  for (const sample of code[language]) {
    const run = new Session(sample, 0, false, true);
    for (const [i, key] of [...sample].entries()) run.type(key, key, i * 42);
    expect(run.finished).toBe(true);
    expect(run.errors).toBe(0);
    expect(run.correct).toBe(sample.length);
    const report = analyze({
      strokes: run.strokes,
      correct: run.correct,
      elapsed: run.elapsed(sample.length * 42),
      mode: "Code",
      detail: language,
      backspaces: 0,
    });
    expect(result.safeParse(report).success).toBe(true);
    expect(timeline(report.buckets, report.elapsed).at(-1)?.wpm).toBeCloseTo(report.wpm, 6);
  }
});
it.each(lengths)("all %s passages are typeable on QWERTY", (length) => {
  const keys = layout("QWERTY").chars;
  for (const text of prose[length]) expect([...text].filter((c) => !keys.has(c))).toEqual([]);
});
it.each(dictionaries)("content matrix for %s with punctuation, numbers and all lengths", (dictionary) => {
  for (const mode of ["Words", "Adaptive"] as const)
    for (const count of counts)
      for (const numbers of [false, true])
        for (const punctuation of [false, true]) {
          const s = { ...defaults, dictionary, mode, count, numbers, punctuation };
          for (const seed of [0, 13, 23517, 2 ** 32 - 1]) {
            const text = corpus(s, seed);
            expect(text.split(" ")).toHaveLength(count);
            expect(/\d/.test(text)).toBe(numbers);
            expect(/^[A-Z].+\.$/.test(text)).toBe(punctuation);
            expect(text).not.toMatch(/\s{2}/);
            if (!numbers && !punctuation)
              for (const w of text.split(" ")) expect(expanded.includes(w)).toBe(true);
          }
        }
});
it.each(durations)("deadline, pause and final sample agree at %is", (duration) => {
  const limit = duration * 1000;
  const run = new Session("hello world", limit);
  run.type("h", "KeyH", 150);
  run.pause(300);
  run.type("x", "KeyX", 500);
  run.resume(5300);
  run.type("e", "KeyE", 5150 + limit - 1);
  run.type("l", "KeyL", 5150 + limit);
  expect(run.finished).toBe(true);
  expect(run.strokes).toHaveLength(2);
  expect(run.elapsed(1e9)).toBe(limit);
  const score = metrics(run.strokes, run.correct, limit);
  expect(score.wpm).toBe(24 / duration);
  expect(timeline(score.buckets, limit).at(-1)?.wpm).toBe(score.wpm);
});
it("word deletion respects target boundaries when a space was mistyped", () => {
  const run = new Session("green leaf tree");
  for (const c of "greenxleaf") run.type(c, "", run.index);
  run.erase(true, 200);
  expect(run.index).toBe(6);
  expect(run.correct).toBe(5);
  expect(run.wordsCompleted).toBe(1);
});
it.each([false, true])("reference model for 20,000 edits, pauses, errors and strict=%s", (strict) => {
  const target = "read this next ".repeat(1600);
  const s = new Session(target, 0, false, strict);
  let buffer = "",
    attempts = 0,
    errors = 0,
    now = 0;
  const rng = random(42);
  for (let i = 0; i < 20000; i++) {
    now += Math.floor(rng() * 35);
    if (i % 71 === 0) {
      s.pause(now);
      s.type("!", "", now + 1);
      now += 900;
      s.resume(now);
    }
    if (rng() < 0.18) {
      s.erase(false, now);
      buffer = buffer.slice(0, -1);
    } else {
      const expected = target[buffer.length]!,
        actual = rng() < 0.11 ? "!" : expected;
      s.type(actual, "", now);
      attempts++;
      if (actual !== expected) errors++;
      if (!strict || actual === expected) buffer += actual;
    }
    if (i % 500 === 0) expect(s.buffer.join("")).toBe(buffer);
  }
  expect(s.strokes).toHaveLength(attempts);
  expect(s.errors).toBe(errors);
  expect(s.correct).toBe([...buffer].filter((c, i) => c === target[i]).length);
  const report = metrics(s.strokes, s.correct, s.elapsed(now));
  expect(report.buckets.reduce((n, b) => n + b.net!, 0)).toBe(s.correct);
  const samples = timeline(report.buckets, report.elapsed);
  expect(samples.at(-1)?.wpm).toBeCloseTo(report.wpm, 6);
  expect(samples.reduce((n, b) => n + b.errors, 0)).toBe(errors);
  expect(samples.length).toBeLessThanOrEqual(240);
});
it("segments combined accents, emoji families, CRLF and tabs consistently", () => {
  expect(split("e\u0301👩‍💻🇮🇳\r\n\t")).toEqual(["é", "👩‍💻", "🇮🇳", "\n", " ", " "]);
});
it("invalid and out-of-range preferences do not pass validation", () => {
  for (const patch of [
    { size: 21 },
    { keyboardSize: 121 },
    { textWidth: 69 },
    { volume: -1 },
    { volume: 1.5 },
    { duration: 1 },
    { guide: "unknown" },
    { language: "" },
    { count: 0 },
    { goal: 501 },
    { font: "System" },
  ])
    expect(schema.safeParse({ ...defaults, ...patch }).success).toBe(false);
});
it("undoes an early Space in one Backspace and preserves the typed prefix", () => {
  const s = new Session("water wheel");
  for (const key of "wa ") s.type(key, "", s.index);
  expect(s.index).toBe(6);
  expect(s.next).toBe("w");
  s.erase(false, 15);
  expect(s.buffer.join("")).toBe("wa");
  expect(s.wordsCompleted).toBe(0);
  expect(s.correct).toBe(2);
  s.type(" ", "Space", 20);
  s.erase(true, 25);
  expect(s.buffer.join("")).toBe("");
  expect(s.correct).toBe(0);
});
it("skips after mistakes without inventing strokes, speed or credit for omitted letters", () => {
  const target = "garden tree";
  const s = new Session(target);
  for (const key of "gxx tree") s.type(key, key, s.strokes.length * 100);
  expect(s.finished).toBe(true);
  expect(s.strokes.map((stroke) => stroke.position)).toEqual([0, 1, 2, 3, 7, 8, 9, 10]);
  expect(s.wordsCompleted).toBe(1);
  expect(s.liveWpm(1000)).toBe(60);
  expect(metrics(s.strokes, s.correct, 1000)).toMatchObject({ wpm: 60, raw: 96, errors: 3, accuracy: 62.5 });
});
it("skips partially typed words including the final word and remembers them for adaptive practice", () => {
  const target = "quick brown fox";
  const s = new Session(target);
  for (const key of "   ") s.type(key,"Space",0);
  expect(s.index).toBe(0);
  expect(s.strokes).toHaveLength(0);
  for (const key of "x   x   x ") s.type(key, "", s.strokes.length * 100);
  expect(s.finished).toBe(true);
  expect(s.index).toBe(target.length);
  const summary = analyze({
    target,
    strokes: s.strokes,
    correct: s.correct,
    elapsed: 1000,
    mode: "Words",
    detail: "10",
    backspaces: 0,
  });
  expect(summary).toMatchObject({ accuracy: 0, wpm: 0, raw: 72, errors: 6 });
  expect(summary.recall?.filter((item) => !item.text.includes(" "))).toEqual(
    ["brown", "fox", "quick"].map((text) => ({ text, attempts: 1, misses: 1 })),
  );
  expect(result.safeParse(summary).success).toBe(true);
});
it("handles adjacent skips, ordinary spaces, indentation and word deletion", () => {
  const s = new Session("one two three!\n  four five");
  for (const key of "one   t   t ") s.type(key, "", s.strokes.length);
  expect(s.next).toBe("f");
  s.erase(true);
  expect(s.next).toBe("t");
  expect(s.index).toBe(8);
  s.erase(false);
  expect(s.buffer.join("")).toBe("one t");
  s.erase(false);
  expect(s.buffer.join("")).toBe("one ");
  for (const key of "two three!\n  four five") s.type(key, "", s.strokes.length);
  expect(s.correct).toBe(s.target.length);
  expect(s.finished).toBe(true);
});
it("skips into fresh timed text and stops exactly at the deadline", () => {
  const s = new Session("orange", 1000, false, false, () => "apple pear");
  s.type("o","KeyO",50);
  s.type(" ", "Space", 55);
  expect(s.next).toBe("a");
  expect(s.wordsCompleted).toBe(1);
  s.type("a","KeyA",1048);
  s.type(" ", "Space", 1049);
  expect(s.next).toBe("p");
  s.type(" ", "Space", 1050);
  expect(s.next).toBe("p");
  expect(s.finished).toBe(true);
  expect(s.strokes).toHaveLength(4);
});
it("does not bypass strict correction or Zen with Space", () => {
  for (const s of [new Session("a b", 0, false, true), new Session("a b", 0, true)]) {
    expect(s.type(" ", "Space", 0)).toBe(true);
    expect(s.index).toBe(0);
    for (const key of "a b") s.type(key, "", 200);
    expect(s.correct).toBe(3);
  }
});
it("uses OS keyboard labels and falls back when access is denied or unavailable", async () => {
  const map = new Map([["KeyQ", "a"]]);
  try {
    vi.stubGlobal("navigator", { keyboard: { getLayoutMap: async () => map } });
    expect(await systemMap()).toBe(map);
    vi.stubGlobal("navigator", {
      keyboard: {
        getLayoutMap: async () => {
          throw new Error("denied");
        },
      },
    });
    expect(await systemMap()).toBeUndefined();
    vi.stubGlobal("navigator", {});
    expect(await systemMap()).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("ranking uses the latest runs, combines repeated patterns and leaves source data unchanged", () => {
  const summary = (key: string) =>
    analyze({
      mode: "Words",
      detail: "10 words",
      elapsed: 1000,
      correct: 0,
      backspaces: 0,
      strokes: [{ expected: key, wrong: true, position: 0, down: 0 }],
    });
  const first = summary("z"),
    other = summary("f");
  expect(aggregate([first, other, first])[0]).toBe("z");
  expect(aggregate([other, first])[0]).toBe("f");
  expect(first.stats[0]!.hits).toBe(1);
});
it("allows negative correction buckets and rejects excess credit or inconsistent release counts", () => {
  const r = analyze({
    strokes: [{ expected: "a", position: 0, down: 0, wrong: false, erasedAt: 1300 }],
    elapsed: 1500,
    backspaces: 1,
    mode: "Words",
    detail: "10 words",
    correct: 0,
  });
  expect(r.buckets[1]!.net).toBe(-1);
  expect(result.safeParse(r).success).toBe(true);
  expect(result.safeParse({ ...r, buckets: [{ raw: 1, errors: 1, net: 1 }] }).success).toBe(false);
  for (const patch of [{ releases: 2 }, { intervals: 2 }, { flights: 1 }, { hits: 0.5 }])
    expect(result.safeParse({ ...r, stats: [{ ...r.stats[0]!, ...patch }] }).success).toBe(false);
});
