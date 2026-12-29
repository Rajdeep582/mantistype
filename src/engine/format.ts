import { wordModes, type Settings, type Mode } from "../settings.ts";
export function variant(mode: Mode) {
  if (mode === "Time") return "duration";
  if (mode === "Quotes") return "length";
  if (mode === "Code") return "language";
  if (mode === "Words" || mode === "Adaptive" || mode === "Drills") return "count";
  return null;
}
export function detail(s: Settings) {
  const field = variant(s.mode),
    words = wordModes.includes(s.mode);
  const name =
    s.mode === "Drills"
      ? s.drill + " · " + s.count + " groups" + (s.drill.endsWith("row") ? " · " + s.layout : "")
      : field
        ? String(s[field]) + (field === "duration" ? "s" : field === "count" ? " words" : "")
        : s.mode === "Zen"
          ? "Guided"
          : "";
  return [
    name,
    words && s.dictionary !== "English" && s.dictionary,
    words && s.punctuation && "punctuation",
    words && s.numbers && "numbers",
    words && s.symbols && "symbols",
    words && s.capitals !== "Natural" && s.capitals,
    s.mode !== "Zen" &&
      (s.difficulty !== "Normal" ? s.difficulty : s.strict ? "Strict" : s.lockWord && "Correct words"),
  ]
    .filter(Boolean)
    .join(" · ");
}
