import * as z from "zod/mini";
export const modes = ["Time", "Words", "Quotes", "Adaptive", "Code", "Zen", "Custom"] as const;
export const themes = ["Obsidian", "Paper", "Graphite", "Matcha", "Nordic Mist", "Amber Terminal"] as const;
export const layouts = ["QWERTY", "Auto", "Colemak", "Colemak-DH", "Dvorak", "AZERTY", "QWERTZ"] as const;
export const switches = ["Thock", "Tactile", "Clicky", "Silent Cream", "Typewriter"] as const;
export const lengths = ["Short", "Medium", "Long"] as const;
export const languages = ["C", "C++", "Java", "Python", "JavaScript", "TypeScript", "Rust", "Bash"] as const;
export const dictionaries = ["English", "English 1k", "English 2k"] as const;
export const guides = ["Full", "Keys only", "Adaptive", "Hidden"] as const;
export const counts = [10, 25, 50, 100] as const;
export const durations = [15, 30, 60, 120] as const;
export const sizes = [20, 22, 24, 26, 28, 30, 32, 34, 36] as const;
export const fonts = ["Geist Mono", "JetBrains Mono", "Roboto Mono"] as const;
export const keyboardSizes = [70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120] as const;
export const textWidths = [70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130] as const;
export const liveStats = ["Standard", "Large", "Hidden"] as const;
export const schema = z.object({
  mode: z.enum(modes),
  displayName: z._default(z.string().check(z.maxLength(32)), ""),
  goal: z._default(z.int().check(z.minimum(0), z.maximum(500)), 0),
  theme: z.enum(themes),
  duration: z.literal(durations),
  count: z.literal(counts),
  punctuation: z.boolean(),
  numbers: z.boolean(),
  length: z.enum(lengths),
  language: z.enum(languages),
  layout: z.enum(layouts),
  iso: z.boolean(),
  guide: z.enum(guides),
  fingers: z.enum(["Fingertips", "Silhouettes"]),
  zones: z.boolean(),
  strict: z.boolean(),
  saveHistory: z._default(z.boolean(), true),
  instantTab: z.boolean(),
  caret: z.enum(["Bar", "Block", "Underline"]),
  motion: z.enum(["Fluid", "Crisp", "Instant"]),
  size: z.literal(sizes),
  font: z._default(z.enum(fonts), "Geist Mono"),
  keyboardSize: z._default(z.literal(keyboardSizes), 100),
  textWidth: z._default(z.literal(textWidths), 100),
  contrast: z.boolean(),
  stats: z.pipe(
    z.enum([...liveStats, "Subtle", "Always"]),
    z.transform((v) => (v === "Always" ? ("Large" as const) : v === "Subtle" ? ("Standard" as const) : v)),
  ),
  sound: z.enum(switches),
  muted: z.boolean(),
  volume: z.number().check(z.minimum(0), z.maximum(1)),
  errorSound: z.boolean(),
  dictionary: z.enum(dictionaries),
});
export type Settings = z.infer<typeof schema>;
export type Mode = Settings["mode"];
export function plainDrill(p: Settings) {
  return (
    !p.punctuation && (p.mode === "Time" || p.mode === "Words" || p.mode === "Adaptive" || p.mode === "Zen")
  );
}
export const defaults: Settings = {
  mode: "Time",
  displayName: "",
  goal: 0,
  theme: "Obsidian",
  duration: 30,
  count: 25,
  punctuation: false,
  numbers: false,
  length: "Medium",
  language: "C",
  layout: "QWERTY",
  iso: false,
  guide: "Full",
  fingers: "Fingertips",
  zones: false,
  strict: false,
  saveHistory: true,
  instantTab: false,
  caret: "Bar",
  motion: "Fluid",
  size: 28,
  font: "Geist Mono",
  keyboardSize: 100,
  textWidth: 100,
  contrast: false,
  stats: "Standard",
  sound: "Thock",
  muted: true,
  volume: 0.45,
  errorSound: true,
  dictionary: "English",
};
// Keep the original storage key so existing installations retain their preferences.
const key = "keyflow.settings";
export function loadSettings(): Settings {
  try {
    return schema.parse({ ...defaults, ...JSON.parse(localStorage.getItem(key) ?? "{}") });
  } catch {
    return { ...defaults };
  }
}
export function saveSettings(s: Settings) {
  const root = document.documentElement;
  root.style.setProperty("--keyboard-scale", String(s.keyboardSize / 100));
  root.style.setProperty("--text-scale", String(s.textWidth / 100));
  root.style.setProperty("--size", s.size + "px");
  root.style.setProperty("--typing-font", '"' + s.font + '", monospace');
  root.dataset.theme = s.theme;
  document.documentElement.classList.toggle("contrast", s.contrast);
  document.documentElement.dataset.stats = s.stats;
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    /* Private browsing can deny access. */
  }
}
