// Shared by the key handler, palette and Settings reference.
export const shortcuts = {
  s: "Settings",
  q: "Quick appearance",
  r: "New test",
  j: "Retry same passage",
  p: "Next practice mode",
  g: "Cycle difficulty",
  t: "Next theme",
  k: "Cycle keyboard guide",
  b: "Show or hide keyboard",
  m: "Toggle sound",
  h: "Stats and session history",
  f: "Toggle fullscreen",
} as const;
export type Shortcut = keyof typeof shortcuts;
export const keyHint = (key: Shortcut) => "Alt + " + key.toUpperCase();
export function cycle<T>(items: readonly T[], current: T) {
  return items[(items.indexOf(current) + 1) % items.length]!;
}
