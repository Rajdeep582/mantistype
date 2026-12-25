import { it, expect } from "vitest";
import { Session } from "../../src/engine/session";
import { analyze, aggregate } from "../../src/history/analyze";
import { backup } from "../../src/history/backup";
import { defaults, schema } from "../../src/settings";
import { profiles } from "../../src/audio";
import { advance } from "../../src/view/stream";
import { corpus } from "../../src/engine/corpus";
const session = new Session("test");
session.type("t", "KeyT", 25);
session.type("x", "KeyX", 125);
session.up("KeyT", 145);
session.up("KeyX", 165);
session.type("s", "KeyS", 285);
session.type("t", "KeyT", 460);
const result = analyze({
  strokes: session.strokes,
  elapsed: 435,
  correct: session.correct,
  mode: "Custom",
  backspaces: 0,
  detail: "",
});
it("keeps negative rollover flight times, dwell and transitions", () => {
  expect(result.stats.find((x) => x.name === "e")).toMatchObject({
    flight: -20,
    dwell: 40,
    errors: 1,
    latency: 100,
  });
  expect(result.stats.find((x) => x.name === "te")?.errors).toBe(1);
  expect(result.stats.find((x) => x.name === "tes")?.latency).toBe(160);
  expect(aggregate([result])[0]).toBe("e");
});
it("round-trips approved settings and rejects malformed files", () => {
  const payload = { version: 1, settings: defaults, history: [result] };
  expect(backup.parse(JSON.parse(JSON.stringify(payload)))).toEqual(payload);
  expect(backup.safeParse({ ...payload, version: 2 }).success).toBe(false);
  expect(backup.safeParse({ ...payload, history: [{ ...result, accuracy: 103 }] }).success).toBe(false);
  expect(schema.safeParse({ ...defaults, volume: 5 }).success).toBe(false);
});
it.each(Object.values(profiles))(
  "bounds audio parameters for %i Hz",
  (pitch, ring, cutoff, decay, strength) => {
    for (const param of [pitch, ring, cutoff, decay, strength]) {
      expect(Number.isFinite(param)).toBe(true);
      expect(param).toBeGreaterThan(0);
    }
    expect(cutoff * 1.5).toBeLessThan(20000);
    expect(strength).toBeLessThan(1);
    expect(decay).toBeLessThan(0.2);
  },
);
it("maintains the same spring position at 60, 120 and 240 Hz", () => {
  const run = (fps: number) => {
    let x = 0,
      v = 0;
    for (let i = 0; i < fps / 10; i++) [x, v] = advance(x, v, 16, 1 / fps, 52);
    return x;
  };
  expect(run(60)).toBeCloseTo(run(240), 8);
  expect(run(120)).toBeGreaterThan(15);
});
it("creates valid targets in each mode", () => {
  expect(corpus({ ...defaults, mode: "Words" }, 1).split(" ")).toHaveLength(25);
  expect(corpus({ ...defaults, mode: "Zen" }, 1).split(" ")).toHaveLength(105);
  expect(corpus({ ...defaults, mode: "Custom" }, 1, "A\nB")).toBe("A\nB");
  expect(corpus({ ...defaults, mode: "Code" }, 1)).toContain("\n");
  expect(corpus({ ...defaults, mode: "Quotes" }, 1).length).toBeGreaterThan(40);
});
