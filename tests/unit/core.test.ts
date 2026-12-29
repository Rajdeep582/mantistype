import { expect, it } from "vitest";
import { Session, split, composing } from "../../src/engine/session";
import { metrics, consistency, rate } from "../../src/engine/metrics";
import { layout, tables } from "../../src/engine/layout";
import { corpus, vocabulary } from "../../src/engine/corpus";
import { defaults, layouts } from "../../src/settings";
it("accounts for mistakes after correction", () => {
  const s = new Session("hi you");
  s.type("x", "KeyX", 0);
  s.up("KeyX", 80);
  s.erase(false);
  for (const c of "hi you") s.type(c, c, 100);
  expect(s.strokes[0]?.up).toBe(80);
  expect(s.finished).toBe(true);
  expect(s.backspaces).toBe(1);
  const result = metrics(s.strokes, s.correct, 12000);
  expect(result.wpm).toBe(6);
  expect(result.raw).toBe(7);
  expect(result.accuracy).toBeCloseTo(600 / 7);
});
it("counts partial words and deletes an entire word", () => {
  const s = new Session("fast car");
  for (const c of "fast ca") s.type(c, c, 100);
  expect(s.correct).toBe(7);
  s.erase(true);
  expect(s.buffer.join("")).toBe("fast ");
  expect(s.correct).toBe(5);
  s.erase(true);
  expect(s.correct).toBe(0);
});
it("strict correction and clock survive pauses", () => {
  const s = new Session("dog", 1000, false, true);
  expect(s.type("q", "KeyQ", 50)).toBe(true);
  expect(s.index).toBe(0);
  s.pause(500);
  s.type("d", "KeyD", 600);
  s.resume(700);
  expect(s.index).toBe(0);
  expect(s.elapsed(750)).toBe(500);
  s.type("d", "KeyD", 1300);
  expect(s.finished).toBe(true);
  expect(s.index).toBe(0);
});
it("counts graphemes, normalizes Enter and protects composition", () => {
  expect(split("e\u0301👩‍💻\r\n")).toEqual(["é", "👩‍💻", "\n"]);
  for (const evt of [{ isComposing: true }, { key: "Dead" }, { keyCode: 229 }])
    expect(composing(evt as unknown as KeyboardEvent, false)).toBeTruthy();
  const s = new Session("猫 犬", 0, true);
  s.type("猫", "", 0);
  s.erase(false);
  expect(s.target).toEqual(["猫", " ", "犬"]);
});
it("handles empty, short, steady and uneven samples", () => {
  expect(rate(30, 0)).toBe(0);
  expect(consistency([])).toBe(0);
  expect(consistency([0])).toBe(0);
  expect(consistency([2])).toBe(100);
  expect(consistency([2, 2])).toBe(100);
  expect(consistency([1, 3])).toBe(50);
  expect(metrics([], 0, 250).accuracy).toBe(100);
});
it.each(layouts)("maps %s physical keys and Shift", (name) => {
  const l = layout(name);
  expect(tables[name]).toHaveLength(47);
  expect(l.keys).toHaveLength(61);
  for (const c of "abcdefghijklmnopqrstuvwxyz") expect(l.chars.has(c)).toBeTruthy();
  for(const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ"){
    const cap = l.keys.find(k=>k.upper===letter)!;
    expect(l.chars.get(letter)).toEqual({code:cap.code,shift:cap.finger<5?"ShiftRight":"ShiftLeft"});
  }
  expect(l.chars.get(" ")?.code).toBe("Space");
  expect(l.keys.find((k) => k.code === "Space")?.finger).toBe(5);
});
it("overrides OS legends, ISO and symbols", () => {
  expect(layout("Auto", true, new Map([["KeyA", "ä"]])).chars.get("ä")?.code).toBe("KeyA");
  expect(layout("QWERTY").chars.get("?")).toEqual({ code: "Slash", shift: "ShiftLeft" });
  expect(layout("AZERTY").chars.get("1")?.shift).toBe("ShiftRight");
  expect(layout("Colemak").chars.get("e")?.code).toBe("KeyK");
  expect(layout("Dvorak").chars.get("e")?.code).toBe("KeyD");
  expect(layout("QWERTY", true).keys).toHaveLength(62);
});
it("seeds repeatably and biases drills", () => {
  expect(vocabulary.length).toBe(1000);
  expect(corpus(defaults, 8)).toEqual(corpus(defaults, 8));
  expect(
    corpus({ ...defaults, mode: "Adaptive" }, 5, "", ["z"])
      .split(" ")
      .filter((w) => w.includes("z")).length,
  ).toBeGreaterThan(15);
});
