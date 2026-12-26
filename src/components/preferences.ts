import {
  themes,
  layouts,
  guides,
  sizes,
  fonts,
  keyboardSizes,
  textWidths,
  liveStats,
  switches,
  accents,
  spacing,
  lineHeights,
  feedback,
  dictionaries,
  difficulties,
  drills,
  capitals,
  speedUnits,
  languages,
  lengths,
  type limits,
  type Settings,
} from "../settings";

export const choices = {
  theme: themes,
  accent: accents,
  font: fonts,
  size: sizes,
  textWidth: textWidths,
  spacing,
  lineHeight: lineHeights,
  caret: ["Bar", "Block", "Underline"],
  motion: ["Fluid", "Crisp", "Instant"],
  feedback,
  difficulty: difficulties,
  dictionary: dictionaries,
  drill: drills,
  capitals,
  length: lengths,
  language: languages,
  stats: liveStats,
  speedUnit: speedUnits,
  layout: layouts,
  guide: guides,
  fingers: ["Fingertips", "Silhouettes"],
  keyboardSize: keyboardSizes,
  sound: switches,
} as const satisfies Partial<{ [K in keyof Settings]: readonly Settings[K][] }>;
export type Option = keyof typeof choices;
export type Amount = keyof typeof limits;
export const names: Record<Option | Amount, string> = {
  theme: "Theme",
  accent: "Accent color",
  layout: "Key layout",
  guide: "Keyboard guide",
  fingers: "Finger style",
  size: "Typing font size",
  font: "Typing font",
  keyboardSize: "Keyboard size",
  textWidth: "Typing area width",
  motion: "Caret motion",
  caret: "Caret shape",
  stats: "Live stats",
  sound: "Switch sound",
  spacing: "Letter spacing",
  lineHeight: "Line spacing",
  feedback: "Error display",
  difficulty: "Difficulty",
  dictionary: "Dictionary",
  drill: "Key drill",
  capitals: "Capitalization",
  length: "Quote length",
  language: "Code language",
  speedUnit: "Live metric",
  duration: "Time limit",
  count: "Word count",
  pace: "Pace target",
  accuracyGoal: "Accuracy target",
  consistencyGoal: "Consistency target",
};
export const toggles = {
  iso: "ISO keyboard",
  zones: "Color by finger",
  contrast: "High contrast",
  strict: "Require correct key",
  lockWord: "Require correct word",
  saveHistory: "Save new results",
  instantTab: "Restart instantly with Tab",
  errorSound: "Softer error sound",
  numbers: "Numbers",
  punctuation: "Punctuation",
  symbols: "Symbols",
  muted: "Mute sound",
  blink: "Blink when idle",
  reduceMotion: "Reduce motion",
  blindKeys: "Hide key labels",
  focusWord: "Dim upcoming words",
} satisfies Partial<
  Record<{ [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings], string>
>;
export type Bool = keyof typeof toggles;
export const unit = (key: Option | Amount) =>
  key === "size" || key === "spacing"
    ? "px"
    : key === "duration"
      ? "s"
      : key === "pace"
        ? " WPM"
        : key === "keyboardSize" || key === "textWidth" || key === "accuracyGoal" || key === "consistencyGoal"
          ? "%"
          : "";
export const hints: Partial<Record<Bool | Option | Amount, string>> = {
  difficulty:
    "Expert ends a test on an incorrect word. Master ends it on the first incorrect key. Failed attempts stay out of history.",
  strict: "Retry the same character until it matches.",
  lockWord: "Use Backspace to fix a word before moving on.",
  instantTab: "Only while the typing field has focus. Tab + Enter always starts a new test.",
  feedback:
    "Letters marks mistakes immediately. Underline keeps the letters neutral. Word delays text feedback until the next word.",
  duration: "5 to 3,600 seconds in Time mode.",
  count: "5 to 1,000 words in Words or Adaptive, or groups in Drills.",
  pace: "Follow a second marker at your target speed, up to 350 WPM.",
  accuracyGoal: "Compare correct keystrokes with your target.",
  consistencyGoal: "Compare the steadiness of your rhythm with your target.",
  blindKeys: "Practice touch typing with blank letter and symbol keys.",
  focusWord: "Keep the current word clear and fade the rest of the passage ahead.",
  symbols: "Include symbols such as &, @ and braces.",
  capitals: "Practice Shift with initial or mixed capitals.",
  guide: "Adaptive fades the keyboard while you type and brings it back after a pause or error.",
  layout:
    "Auto uses the browser’s layout map when available. Row drills use the selected layout or QWERTY for Auto.",
  stats: "Choose the size of the live readout or hide it.",
  speedUnit:
    "WPM and characters per minute use the last five seconds. Raw WPM and accuracy use the entire attempt.",
  reduceMotion: "Turn off animated scrolling, blinking and transitions.",
};
export function available(key: Bool | Option, s: Settings) {
  if (key === "difficulty") return s.mode !== "Zen";
  if (key === "strict" || key === "lockWord") return s.mode !== "Zen" && s.difficulty === "Normal";
  return true;
}
