import type { Journal } from "./progress.ts";

// Only persisted data goes through this contract. Keystrokes never walk the journal.
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === "number" && v >= 0 && v <= max;
const integer = (v: unknown, max?: number) => number(v, max) && Number.isSafeInteger(v);
const target = (v: unknown, max: number) => integer(v, max) && v !== 0;
const records = (v: unknown, valid: (item: Record<string, unknown>) => boolean) =>
  object(v) && Object.values(v).every((item) => object(item) && valid(item));

export function validJournal(v: unknown): v is Journal {
  return (
    object(v) &&
    integer(v.updated) &&
    target(v.minutes, 9999) &&
    target(v.words, 9999) &&
    target(v.goal, 250) &&
    target(v.accuracy, 100) &&
    Array.isArray(v.badges) &&
    v.badges.every((b) => typeof b === "string") &&
    object(v.bookmarks) &&
    Object.values(v.bookmarks).every((n) => integer(n)) &&
    records(v.marks, (m) => integer(m.stars, 3) && number(m.best) && integer(m.attempts)) &&
    records(v.days, (d) => number(d.ms) && number(d.words) && integer(d.xp)) &&
    records(
      v.skills,
      (k) =>
        number(k.accuracy, 100) &&
        number(k.speed) &&
        integer(k.count) &&
        integer(k.step, 3) &&
        integer(k.due),
    ) &&
    records(
      v.ghosts,
      (g) => number(g.wpm) && Array.isArray(g.bins) && g.bins.length <= 3600 && g.bins.every(Number.isFinite),
    )
  );
}
