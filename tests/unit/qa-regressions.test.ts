import { expect, it } from "vitest";
import { Session } from "../../src/engine/session";
import { analyze } from "../../src/history/analyze";
import { acceptsBase, alignWords } from "../../src/learn/grading";
import { paginate } from "../../src/learn/reading";
import { withoutComments, tokens } from "../../src/learn/syntax";
import { snippets, sourceFiles } from "../../src/learn/content";
import { transcription } from "../../src/learn/transcription";
import { indic, remington } from "../../src/learn/geometry";
import { curriculum, grams } from "../../src/learn/course";
import { defaults, layouts } from "../../src/settings";
import { layout } from "../../src/engine/layout";
it("does not accept a different accent or remove Hindi vowel signs", () => {
  expect(acceptsBase("e", "é")).toBe(true);
  expect(acceptsBase("è", "é")).toBe(false);
  expect(acceptsBase("क", "की")).toBe(false);
  expect(indic("Digit8", true)).toBe("श्र");
  expect(remington("र्क")).toBe("dZ");
  expect(remington("क्र")).not.toEqual(remington("प्र"));
});
it("aligns multi-word omissions and keeps half mistakes distinct", () => {
  expect(alignWords("One two three four five.", "one four five")).toEqual({ full: 2, half: 2, words: 5 });
  expect(alignWords("One two", "")).toMatchObject({ full: 2 });
  expect(alignWords("One two", "One and a two")).toMatchObject({ full: 2 });
  expect(transcription("dest")).toHaveLength(2000);
  expect(transcription("dest")).not.toMatch(/\s\.$/);
});
it("keeps syntax while removing language-specific comments", () => {
  const c = '#include <stdio.h>\n#define MAX 3\n// Notes\nputs("https://host");';
  const output = withoutComments("C", c);
  expect(output).toContain("#include");
  expect(output).toContain("#define");
  expect(output).toContain("https://host");
  expect(output).not.toContain("Notes");
  expect(withoutComments("CSS", "#main { color: red; } /* x */")).toBe("#main { color: red; }");
  expect(withoutComments("Markdown", "# Intro\n\nText")).toContain("# Intro");
  expect(tokens("Go", "return 6")).toContain("keyword");
  expect(Object.keys(snippets)).toHaveLength(23);
  expect(Object.keys(sourceFiles).length).toBeGreaterThanOrEqual(8);
  for (const [name, pack] of Object.entries(snippets)) {
    for (const s of pack) {
      expect(s).not.toContain("NAME(");
      expect(withoutComments(name, s).trim()).not.toBe("");
    }
  }
});
it("keeps legacy page offsets while bounding large paragraphs", () => {
  const { pages, offsets } = paginate(
    "word ".repeat(3000) + "\n\n[Illustration: A picture]\n\nChapter 2\n\nFinish",
  );
  expect(pages.every((p) => p.length <= 1200)).toBe(true);
  expect(pages.join("")).not.toContain("Illustration");
  expect(pages.join("").match(/word/g)).toHaveLength(3000);
  expect(offsets.at(-1)).toBeGreaterThan(10);
});
it("tracks four-letter groups without crossing spaces or edits", () => {
  const s = new Session("tree cats");
  for (const c of "tree cats") s.type(c, "", s.index * 150);
  const row = analyze({
    mode: "Words",
    detail: "2 words",
    strokes: s.strokes,
    elapsed: 1350,
    backspaces: 0,
    correct: s.correct,
  });
  expect(row.stats.filter((v) => v.name.length === 4).map((v) => v.name)).toEqual(["tree", "cats"]);
  expect(grams(defaults, 4, "Doubles").some((v) => v[1] === v[2] && v[0] !== v[1])).toBe(true);
});
it("keeps all supported curricula usable and the first lesson guided", () => {
  for (const name of layouts) {
    for (const hand of ["Left", "Right", "Both"]) {
      const lessons = curriculum({ ...defaults, layout: name }, hand).flat();
      expect(lessons[0]?.blind).not.toBe(true);
      expect(lessons.some((t) => !t.text.trim() || t.text.includes("undefined"))).toBe(false);
    }
  }
  expect(layout("Bépo").chars.get("&")).toEqual({ code: "KeyE", shift: "AltRight" });
});

import { corpus } from "../../src/engine/corpus";
import { validFormat } from "../../server/leaderboard";
it("validates ranked formats and limits practice targets to the selected dictionary", () => {
  expect(validFormat("Time", "60s")).toBe(true);
  expect(validFormat("Time", "000s")).toBe(false);
  expect(validFormat("Words", "25 words")).toBe(true);
  expect(validFormat("Code", "C++")).toBe(true);
  expect(validFormat("Adaptive", "10 words")).toBe(true);
  expect(validFormat("Time", "invalid")).toBe(false);
  const mixed = corpus({ ...defaults, mode: "Time", mix: "40%" }, 47, "", ["the", "zzzzzz"]);
  expect(mixed.split(" ").filter((w) => w === "the").length).toBeGreaterThan(8);
  expect(mixed).not.toContain("zzzzzz");
  const adaptive = corpus({ ...defaults, mode: "Adaptive", count: 50 }, 5, "", ["TH", "a b", "$"]);
  expect(adaptive).toContain("TH");
  expect(adaptive).toContain("$");
});
