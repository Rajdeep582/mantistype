import { layout } from "../engine/layout";
import type { Settings } from "../settings";
import { expanded, random } from "../engine/corpus";
import { confidence, skillKey, type Journal, fingers } from "./progress";
export type Task = {
  id: string;
  title: string;
  text: string;
  hint?: string;
  seconds?: number;
  unit?: number;
  anchor?: string;
  shift?: boolean;
  blind?: boolean;
  code?: boolean;
  pad?: boolean;
  exam?: boolean;
  placementHand?: string;
  min?: number;
  game?: string;
  dictate?: boolean;
  flash?: string;
  finish?: () => void;
  round?: number;
  physical?: boolean;
  challenge?: string;
  room?: string;
  private?: boolean;
  assigned?: { noTimer: boolean; zoom: number; extra: number };
  ghost?: number[];
  difficulty?: Settings["difficulty"];
};
export type Start = (task: Task) => void;
export function series(items: string[], length = 24, seed = Math.random() * 2 ** 32, separator = " ") {
  const rng = random(seed);
  if (!items.length) return "";
  let pool: string[] = [];
  return Array.from({ length }, () => {
    if (!pool.length) pool = [...items];
    return pool.splice(Math.floor(rng() * pool.length), 1)[0];
  }).join(separator);
}
export function curriculum(s: Settings, hand: string) {
  const m = layout(s.layout, s.iso);
  const tasks: Task[][] = Array.from({ length: 9 }, () => []);
  const row = (n: number) =>
    m.keys.filter((k) => k.y === n && k.upper && (hand === "Both" || (hand === "Left") === k.finger < 5));
  const lesson = (unit: number, title: string, text: string, hint: string, more: Partial<Task> = {}) => {
    if (hand !== "Both" && unit >= 5) {
      const allowed = new Set(
        row(0)
          .concat(row(1), row(2), row(3))
          .flatMap((k) => [k.label, k.upper]),
      );
      const samples = text.split(/\s+/).filter((w) => w && [...w].every((c) => allowed.has(c)));
      // Keep single-hand practice on the selected half even in later mixed-text units.
      if (unit === 8) text = series(words().length ? words() : alphabet, (more.seconds ?? 30) * 5);
      else if (samples.length !== text.split(/\s+/).length) {
        const symbols = row(0).map((k) => k.upper + k.label);
        const shifted = alphabet.filter((c) => allowed.has(c.toUpperCase())).map((c) => c.toUpperCase() + c);
        text = series([...samples, ...(unit === 5 ? shifted : symbols)], 16);
        if (unit === 7) {
          title = ["Operator reaches", "Indented patterns", "Checkpoint"][tasks[unit]!.length]!;
          if (more.code) text = text.replaceAll(" ", "\n  ");
        }
        hint = "Use your selected hand for each pattern.";
      }
      if (title === "Opposite Shift") {
        title = "Shift & case";
        hint = "Use Shift for each capital letter.";
      }
    }
    if (text)
      tasks[unit]!.push({
        unit,
        id: "unit " + unit + "." + tasks[unit]!.length + "." + hand,
        title,
        text,
        hint,
        ...more,
      });
  };
  const rest = row(2).filter((k) => !["KeyG", "KeyH", "Quote", "Backslash"].includes(k.code));
  const home = (i: number) => rest.find((k) => k.finger === i)?.label ?? "";
  const pair = (a: string, b: string) => [a + a, b + b, a + b, b + a, a + b + b + a, b + a + a + b];
  const drill = (items: string[], n = 14) => (items.length ? series(items, n) : "");
  const alphabet: string[] = [];
  const words = () => expanded.filter((w) => w.length > 2 && [...w].every((c) => alphabet.includes(c)));
  lesson(
    0,
    "Find home without looking",
    rest.map((k) => k.label.repeat(3)).join(" "),
    "Feel the ridges under your index fingers. Tap each resting key three times.",
    { blind: false },
  );
  for (const [unit, y, pairs] of [
    [1, 2, ["F J", "D K", "S L", "A Semicolon", "G H"]],
    [2, 1, ["R U", "E I", "W O", "Q P", "T Y"]],
    [3, 3, ["V M", "C Comma", "X Period", "Z Slash", "B N"]],
  ] as const) {
    for (const codes of pairs) {
      const keys = row(y).filter((k) => codes.split(" ").includes(k.code.replace(/^Key/, "")));
      if (!keys.length) continue;
      alphabet.push(...keys.map((k) => k.label));
      const reaches = keys.map((k) => home(k.finger) + k.label + home(k.finger));
      const [a, b] = keys.map((k) => k.label);
      lesson(
        unit,
        keys.map((k) => k.label.toUpperCase()).join("  ·  "),
        drill([...reaches, ...pair(a!, b ?? a!)]),
        unit === 1
          ? "Alternate lightly. Let each finger settle after its tap."
          : "Reach with one finger. Return to its home position.",
      );
    }
    if (unit === 1 && hand === "Both")
      for (const left of [true, false]) {
        const key = left ? "KeyF" : "KeyJ";
        lesson(
          1,
          "Anchor " + m.keys.find((k) => k.code === key)!.label.toUpperCase(),
          drill(rest.filter((k) => k.finger < 5 !== left).map((k) => k.label.repeat(2))),
          "Hold the anchor while the opposite hand types.",
          { anchor: key },
        );
      }
    lesson(
      unit,
      "Finger gym",
      drill(alphabet.map((c, i) => c + alphabet[(i + 1) % alphabet.length] + c)),
      "Keep your fingers relaxed.",
    );
    lesson(
      unit,
      "Checkpoint",
      drill([...words().slice(0, 80), ...alphabet.map((c) => c + c)], 28),
      "Work through everything you know. Reach 90% to advance.",
    );
  }
  const bank = words();
  const combos = alphabet.flatMap((a) => alphabet.map((b) => a + b));
  const frequency = new Map(combos.map((c) => [c, bank.filter((w) => w.includes(c)).length]));
  combos.sort((a, b) => frequency.get(b)! - frequency.get(a)!);
  lesson(
    4,
    "Common transitions",
    drill(combos.slice(0, 30), 40),
    "Practice frequent pairs in your available vocabulary.",
  );
  lesson(
    4,
    "New patterns",
    drill(
      combos.slice(0, 30).map((c, i) => c + combos[(i + 2) % combos.length]),
      28,
    ),
    "Read each invented word as two familiar movements.",
  );
  lesson(4, "Checkpoint", drill(bank.length ? bank : combos, 35), "Read a word ahead.");
  lesson(
    5,
    "Opposite Shift",
    drill(
      alphabet.map((c) => c.toUpperCase() + c).filter((c) => c.toLowerCase() !== c),
      24,
    ),
    "Use the little finger on the opposite hand for Shift.",
    { shift: hand === "Both" },
  );
  lesson(
    5,
    "Punctuation",
    "Wait, is it time? Yes! Let's try again. Wait, is it time? Yes!",
    "Release Shift before the following letter.",
    { shift: hand === "Both" },
  );
  lesson(
    5,
    "Checkpoint",
    "A small step, repeated daily, becomes a habit. Which key comes next?",
    "Alternate case and punctuation.",
    { shift: hand === "Both" },
  );
  const line = row(0);
  lesson(
    6,
    "Number reaches",
    drill(line.map((k) => home(k.finger) + k.label + home(k.finger))),
    "Reach up and return to the home row.",
  );
  lesson(6, "Symbol pairs", drill(line.map((k) => k.upper + k.label)), "Use the opposite Shift.", {
    shift: hand === "Both",
  });
  lesson(
    6,
    "Checkpoint",
    drill(["$27.50", "64%", "12:40", "3+8=11", "#245", "(32)", "a@b.io"]),
    "Work carefully through each symbol.",
  );
  lesson(
    7,
    "Brackets and operators",
    drill(["{}", "[]", "()", "!==", "=>", "&&", "||", "++", "::", "/* */"]),
    "Keep paired symbols together.",
  );
  lesson(
    7,
    "Indentation",
    "function sum(a, b) {\n  return a + b;\n}",
    "Use Enter for a newline and two spaces to indent.",
    { code: true },
  );
  lesson(
    7,
    "Checkpoint",
    'SELECT name FROM users WHERE id = 42;\ngit status\n{"active":true}\n^([a-z]+)$\n:wq',
    "Practice SQL, Git, JSON, a pattern and an editor command.",
    { code: true },
  );
  for (const [name, time] of [
    ["Steady rhythm", 30],
    ["Speed burst", 15],
    ["Read ahead", 45],
    ["Checkpoint", 120],
  ] as const)
    lesson(
      8,
      name,
      drill(expanded.slice(0, 500), time * 5),
      "Keep your gaze one word ahead and relax your grip.",
      { seconds: time },
    );
  return tasks;
}
export function unlock(s: Settings, j: Journal) {
  const order = [..."etaoinshrdlucmfwypvbgkjqxz"];
  let n = 6;
  while (n < order.length && order.slice(0, n).every((c) => confidence(j.skills[skillKey(s, c)], j) >= 1))
    n++;
  const keys = order.slice(0, n);
  return { keys, words: expanded.filter((w) => Array.from(w).every((c) => keys.includes(c))) };
}
export function grams(s: Settings, size: number, kind: string) {
  const finger = fingers(s),
    counts = new Map<string, number>();
  for (const w of expanded)
    for (let i = 0; i <= w.length - size; i++) {
      const token = w.slice(i, i + size),
        pairs = [...token].slice(1).map((c, i) => [token[i]!, c] as const);
      if (kind === "Doubles" && !pairs.some(([a, b]) => a === b)) continue;
      if (
        kind === "Same finger" &&
        !pairs.some(([a, b]) => a !== b && finger(a) !== undefined && finger(a) === finger(b))
      )
        continue;
      counts.set(token, 1 + (counts.get(token) ?? 0));
    }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}
