import { it, expect } from "vitest";
import { Session } from "../../src/engine/session";
import { metrics } from "../../src/engine/metrics";
import { drills, defaults, schema, limits, layouts } from "../../src/settings";
import { corpus } from "../../src/engine/corpus";
import { backup } from "../../src/history/schema";
import { detail } from "../../src/components/Toolbar";
import { cycle } from "../../src/shortcuts";

function enter(s: Session, keys: string) {
  for (const key of keys) s.type(key, key, s.strokes.length * 50);
}
it("Expert permits corrected errors but fails at word, newline, skip, and final boundaries", () => {
  const s = new Session("red oak");
  s.difficulty = "Expert";
  enter(s, "rex");
  expect(s.failed).toBe(false);
  s.erase(false, 175);
  enter(s, "d oak");
  expect(s.failed).toBe(false);
  expect(s.finished).toBe(true);
  expect(s.mistakes()).toEqual(["red"]);
  expect(metrics(s.strokes, s.correct, 1000).accuracy).toBe(87.5);
  for (const input of ["rex ", "r ", " ", "redX", "red oar", "rex\n"]) {
    const run = new Session(input.endsWith("\n") ? "red\noak" : "red oak");
    run.difficulty = "Expert";
    enter(run, input);
    expect(run.failed, input).toBe(true);
    expect(run.finished).toBe(true);
    const index = run.index;
    enter(run, "ignored");
    expect(run.index).toBe(index);
  }
});
it("Master stops on the first mismatch even with retry settings enabled", () => {
  const s = new Session("red oak", 0, false, true);
  s.difficulty = "Master";
  enter(s, "rex oak");
  expect(s.failed).toBe(true);
  expect(s.strokes).toHaveLength(3);
  expect(s.correct).toBe(2);
  expect(s.mistakes()).toEqual(["red"]);
});
it("word correction holds a premature space and lets a corrected word through", () => {
  const s = new Session("green tree");
  s.lockWord = true;
  enter(s, "gr ");
  expect(s.blocked).toBe(true);
  expect(s.index).toBe(2);
  enter(s, "een ");
  expect(s.blocked).toBe(false);
  enter(s, "trxe");
  expect(s.finished).toBe(false);
  s.erase(false);
  enter(s, "ee");
  expect(s.finished).toBe(true);
  expect(s.failed).toBe(false);
  expect(s.mistakes()).toEqual(["green", "tree"]);
});
it("mistake practice respects graphemes, original case and repeated skips", () => {
  const s = new Session("👋🏿a Key! Key! done");
  enter(s, "   done");
  expect(s.mistakes()).toEqual(["👋🏿a", "Key!"]);
  const typed = new Session("just one");
  enter(typed, "justxone");
  expect(typed.mistakes()).toEqual(["just"]);
});
it.each(drills)("builds balanced %s exercises for every layout", (drill) => {
  for (const layout of layouts) {
    const prefs = { ...defaults, mode: "Drills" as const, drill, layout, count: 10 };
    const text = corpus(prefs, 8);
    expect(text).toBe(corpus(prefs, 8));
    expect(text.split(" ")).toHaveLength(10);
    expect(detail(prefs)).toContain(drill);
    const compact = text.replaceAll(" ", "");
    expect(compact).toMatch(
      drill === "Digits"
        ? /^\d+$/
        : drill === "Shift"
          ? /^[A-Z]+$/
          : drill === "Symbols"
            ? /^[^a-zA-Z0-9]+$/
            : /^\p{Ll}+$/u,
    );
    if (layout === "QWERTY" && drill === "Home row") expect(compact).toMatch(/^[asdfghjkl]+$/);
    expect(new Set(compact).size).toBeGreaterThanOrEqual(6);
  }
});
it("uses custom ranges and mixed modifiers without changing the word count or adaptive focus", () => {
  for (const capitals of ["Title case", "Mixed case"] as const) {
    for (const count of [5, 17, 1000]) {
      const s = {
        ...defaults,
        mode: "Adaptive" as const,
        count,
        capitals,
        symbols: true,
        numbers: true,
        punctuation: true,
        difficulty: "Expert" as const,
      };
      const text = corpus(s, 43, "", ["th"], "", ["red sky"]);
      expect(text.split(" ")).toHaveLength(count);
      expect(text).toMatch(/\d/);
      expect(text).toMatch(/[A-Z]/);
      expect(text.split(" ")[0]).toMatch(/[!@#$%&*+=?(){}[\]/-]/);
      expect(text.toLowerCase()).toContain("red sky");
      expect(detail(s).length).toBeLessThanOrEqual(120);
      expect(detail(s)).toContain("Expert");
    }
  }
});
it("accepts original backups and bounds all numeric fields", () => {
  const old = JSON.parse(JSON.stringify(defaults));
  for (const key of [
    "lockWord",
    "spacing",
    "pace",
    "speedUnit",
    "accent",
    "difficulty",
    "capitals",
    "reduceMotion",
  ])
    delete old[key];
  expect(backup.parse({ version: 1, settings: old, history: [] }).settings).toEqual(defaults);
  for (const [key, [min, max]] of Object.entries(limits)) {
    for (const value of [min, max])
      expect(schema.safeParse({ ...defaults, [key]: value }).success).toBe(true);
    for (const value of [min - 1, max + 1, 1.1])
      expect(schema.safeParse({ ...defaults, [key]: value }).success).toBe(false);
  }
  expect(cycle(drills, "Shift")).toBe("Home row");
});
