import { expect, it } from "vitest";
import { defaults, schema, languages, lengths, counts } from "../../src/settings";
import { backup } from "../../src/history/backup";
import { Session } from "../../src/engine/session";
import { corpus } from "../../src/engine/corpus";
import { layout } from "../../src/engine/layout";
import { metrics, timeline } from "../../src/engine/metrics";
import { analyze } from "../../src/history/analyze";

it("fills the new preferences in original backups without losing previous choices", () => {
  const legacy = {
    ...defaults,
    layout: "Colemak",
    theme: "Paper",
    size: 26,
    keyboardSize: undefined,
    textWidth: undefined,
    font: undefined,
  };
  const { settings } = backup.parse({ version: 1, settings: legacy, history: [] });
  expect(settings).toMatchObject({
    layout: "Colemak",
    theme: "Paper",
    size: 26,
    font: "Geist Mono",
    keyboardSize: 100,
    textWidth: 100,
  });
  for (const invalid of [
    { size: 38 },
    { size: 19 },
    { keyboardSize: 130 },
    { textWidth: 65 },
    { font: "external" },
  ]) {
    expect(schema.safeParse({ ...defaults, ...invalid }).success).toBe(false);
  }
});
it("keeps every attempt in a dense burst, including corrected characters", () => {
  const s = new Session("a".repeat(10001));
  for (let i = 0; i < 10000; i++) {
    if (i % 5 === 0) {
      s.type("z", "KeyZ", i);
      s.erase(false);
    }
    s.type("a", "KeyA", i);
  }
  const score = metrics(s.strokes, s.correct, 10000);
  expect(s.buffer.length).toBe(10000);
  expect(s.backspaces).toBe(2000);
  expect(score).toMatchObject({ wpm: 12000, raw: 14400, errors: 2000, consistency: 100 });
  expect(score.accuracy).toBeCloseTo((100 * 10) / 12);
  expect(score.buckets.every((b) => b.raw === 1200 && b.errors === 200)).toBe(true);
});
it("preserves the deadline when timed content is replenished", () => {
  const s = new Session("ab", 15000, false, false, () => "cd");
  for (const c of "ab cd cd") s.type(c, c, 10);
  expect(s.finished).toBe(false);
  expect(s.target.join("")).toBe("ab cd cd cd");
  s.type(" ", "Space", 15010);
  expect(s.finished).toBe(true);
  expect(s.correct).toBe(8);
});
it("refills halfway through a timed passage without changing the current word", () => {
  const s = new Session("one two three four", 15000, false, false, () => "five six seven eight");
  for (const c of "one two t") s.type(c, c, 10);
  expect(s.next).toBe("h");
  expect(s.target.join("")).toBe("one two three four five six seven eight");
  s.erase(true);
  s.type("t", "KeyT", 20);
  expect(s.next).toBe("h");
  expect(s.target.join("")).toBe("one two three four five six seven eight");
});
it("tracks a full hour of guided typing with bounded chart work", () => {
  const s = new Session("s".repeat(36001), 0, true);
  for (let i = 0; i < 36000; i++) {
    s.type("s", "KeyS", 100 * i);
    s.up("KeyS", 100 * i + 40);
  }
  const result = analyze({
    strokes: s.strokes,
    correct: s.correct,
    mode: "Zen",
    elapsed: 3600000,
    detail: "",
    backspaces: 0,
  });
  expect(result).toMatchObject({ wpm: 120, raw: 120, consistency: 100, accuracy: 100 });
  expect(result.stats.find((k) => k.name === "s")?.hits).toBe(36000);
  const points = timeline(result.buckets, result.elapsed);
  expect(points).toHaveLength(240);
  expect(points.at(-1)).toEqual({ end: 3600000, wpm: 120, errors: 0 });
});
it("does not count a pause or a deletion as a pair transition", () => {
  const s = new Session("abc");
  s.type("a", "KeyA", 0);
  s.pause(20);
  s.resume(1000);
  s.type("b", "KeyB", 1020);
  s.type("x", "KeyX", 1120);
  const r = analyze({
    strokes: s.strokes,
    correct: s.correct,
    elapsed: 140,
    mode: "Custom",
    detail: "",
    backspaces: 0,
  });
  expect(r.stats.map((x) => x.name)).not.toContain("ab");
  expect(r.stats.find((x) => x.name === "bc")?.latency).toBe(100);
  const back = new Session("abcd");
  for (const c of "ax") back.type(c, c, 100);
  back.erase(false);
  back.type("b", "KeyB", 160);
  expect(back.strokes.at(-1)?.interrupted).toBe(true);
});
it("includes a very short final interval without inflating peak speed", () => {
  expect(
    timeline(
      [
        { raw: 5, errors: 1 },
        { raw: 1, errors: 1 },
      ],
      1200,
    ),
  ).toEqual([{ end: 1200, wpm: 60, errors: 2 }]);
  expect(timeline([{ raw: 4, errors: 0 }], 500)[0]?.wpm).toBe(96);
});
it.each(counts)("keeps word counts and enabled content options for %i words", (count) => {
  for (let seed = 1; seed < 100; seed++) {
    const text = corpus({ ...defaults, mode: "Words", count, numbers: true, punctuation: true }, seed);
    expect(text.split(" ")).toHaveLength(count);
    expect(text).toMatch(/[0-9]/);
    expect(text).toMatch(/^[A-Z].+\.$/);
  }
});
it.each(languages)("rotates valid multi-line practice for %s", (language) => {
  const s = { ...defaults, mode: "Code" as const, language };
  const sample = corpus(s, 100);
  expect(sample).toContain("\n");
  expect(corpus(s, 100, "", [], sample)).not.toBe(sample);
});
it.each(lengths)("avoids repeating the previous %s quote", (length) => {
  const s = { ...defaults, mode: "Quotes" as const, length };
  const sample = corpus(s, 8);
  expect(corpus(s, 8, "", [], sample)).not.toBe(sample);
});
it("supports ISO and AltGr in French and German guides", () => {
  expect(layout("AZERTY", true).chars.get("@")).toEqual({ code: "Digit0", shift: "AltRight" });
  expect(layout("QWERTZ", true).chars.get("{")).toEqual({ code: "Digit7", shift: "AltRight" });
  expect(layout("QWERTY", true).chars.get("<")?.code).toBe("Comma");
});

it("keeps current speed tied to retained characters from the past five active seconds", () => {
  const session = new Session("abcdefghijklmnopqrstuvwxyz");
  for (const [i, c] of Array.from("abcde").entries()) session.type(c, c, i * 200);
  expect(session.liveWpm(1000)).toBe(60);
  session.type("x", "KeyX", 1200);
  expect(session.liveWpm(2000)).toBe(30);
  session.erase(false);
  session.erase(false);
  expect(session.liveWpm(2000)).toBe(24);
  session.pause(2000);
  session.resume(22000);
  session.type("e", "KeyE", 24000);
  expect(session.liveWpm(session.elapsed(25000))).toBeCloseTo(9.6);
  expect(session.liveWpm(6000)).toBeCloseTo(2.4);
  expect(session.liveWpm(9000)).toBe(0);
  expect(metrics(session.strokes, session.correct, 10000)).toMatchObject({ wpm: 6, errors: 1 });
});
it("migrates older live stats preferences", () => {
  expect(schema.parse({ ...defaults, stats: "Subtle" }).stats).toBe("Standard");
  expect(schema.parse({ ...defaults, stats: "Always" }).stats).toBe("Large");
});
