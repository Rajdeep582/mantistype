import { expect, it } from "vitest";
import { Session } from "../../src/engine/session";
import { analyze } from "../../src/history/analyze";
import { defaults } from "../../src/settings";
import { corpus } from "../../src/engine/corpus";
import { curriculum } from "../../src/learn/course";
import { emptyJournal, confidence, stars, today } from "../../src/learn/progress";
import { summarize } from "../../src/history/stats";

it("scores an edited character, a skipped suffix and an idle interval using active time", () => {
  const s = new Session("cats dog");
  s.type("c", "KeyC", 100);
  s.type("x", "KeyX", 300);
  s.erase(false, 400);
  s.type("a", "KeyA", 550);
  s.type(" ", "Space", 800);
  expect(s.index).toBe(5);
  expect(s.strokes.at(-1)?.skippedTo).toBe(4);
  s.pause(900);
  s.resume(60900);
  s.type("d", "KeyD", 61100);
  s.type("o", "KeyO", 61300);
  s.type("g", "KeyG", 62100);
  const r = analyze({
    mode: "Words",
    detail: "2 words",
    target: "cats dog",
    strokes: s.strokes,
    elapsed: s.elapsed(62100),
    backspaces: s.backspaces,
    correct: s.correct,
  });
  expect(r).toMatchObject({
    elapsed: 2000,
    wpm: 30,
    raw: 42,
    errors: 2,
    backspaces: 1,
    buckets: [
      { raw: 4, net: 2, errors: 2 },
      { raw: 3, net: 3, errors: 0 },
    ],
  });
  expect(r.accuracy).toBeCloseTo(500 / 7, 8);
  expect(r.consistency).toBeCloseTo(600 / 7, 8);
  expect(s.mistakes()).toEqual(["cats"]);
  expect(summarize([r, { ...r, wpm: 0 }])).toMatchObject({ avg: 15, n: 2, low: 0, best: 30, time: 4000 });
  expect(stars(r, 0)).toBe(0);
});
it("handles a long first pause, a slow user and the exact deadline", () => {
  const s = new Session("rain", 60000);
  s.pause(1);
  s.resume(90000);
  s.type("r", "KeyR", 99000);
  expect(s.elapsed(99000)).toBe(0);
  s.type("a", "KeyA", 158999);
  s.type("i", "KeyI", 159000);
  expect(s.correct).toBe(2);
  expect(s.finished).toBe(true);
  expect(s.elapsed(259000)).toBe(60000);
});
it("keeps local dates and new single attempts below mastery", () => {
  const date = new Date(2026, 0, 1, 0, 0);
  expect(today(date)).toBe("2026-01-01");
  expect(confidence({ accuracy: 100, speed: 200, count: 1, due: 0, step: 0 }, emptyJournal())).toBe(0.2);
  const tasks = curriculum(defaults, "Both").flat();
  expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
});
it("matches deterministic prompts across correction modes without dropping content", () => {
  for (const mode of ["Words", "Adaptive", "Quotes", "Code", "Drills", "Time", "Zen"] as const) {
    const text = corpus({ ...defaults, mode, count: 5 }, 321);
    for (const difficulty of ["Normal", "Expert", "Master"] as const) {
      const s = new Session(text);
      s.difficulty = difficulty;
      for (const [i, char] of s.target.entries()) s.type(char, "", i * 70);
      expect(s.finished).toBe(true);
      expect(s.failed).toBeFalsy();
      expect(s.correct).toBe(s.target.length);
      expect(s.errors).toBe(0);
    }
  }
});
