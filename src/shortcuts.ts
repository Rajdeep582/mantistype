// Shared by the key handler, palette and Settings reference.
export const shortcuts = {
  x: "Finish early · private result",
  l: "Learn and train",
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
export function bindings(): Record<Shortcut, string> {
  const items = Object.keys(shortcuts) as Shortcut[];
  try {
    const values = JSON.parse(localStorage.getItem("mantis.keys") || "{}");
    const used = new Set<string>();
    const merged = {} as Record<Shortcut, string>;
    for (const k of items) {
      const v = values[k];
      if (typeof v === "string" && /^[a-z]$/.test(v) && !used.has(v)) {
        merged[k] = v;
        used.add(v);
      }
    }
    for (const k of items)
      if (!merged[k]) {
        merged[k] = used.has(k) ? [..."abcdefghijklmnopqrstuvwxyz"].find((v) => !used.has(v))! : k;
        used.add(merged[k]);
      }
    return merged;
  } catch {
    /* Restricted storage */
  }
  return Object.fromEntries(items.map((k) => [k, k])) as Record<Shortcut, string>;
}
export const keyHint = (key: Shortcut) => "Alt + " + bindings()[key].toUpperCase();
export function shortcutFor(key: string) {
  const map = bindings();
  return (Object.keys(map) as Shortcut[]).find((k) => map[k] === key);
}
export function cycle<T>(items: readonly T[], current: T) {
  return items[(items.indexOf(current) + 1) % items.length]!;
}
