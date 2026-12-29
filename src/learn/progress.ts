import { validJournal } from "./journal";
import { account, privateRequest } from "../account";
import { layout } from "../engine/layout";
import type { Result } from "../history/analyze";
import type { Settings } from "../settings";
export type Skill = {
  accuracy: number;
  speed: number;
  count: number;
  step: number;
  due: number;
};
type Mark = { stars: number; best: number; attempts: number };
export type Journal = {
  marks: Record<string, Mark>;
  skills: Record<string, Skill>;
  days: Record<string, { ms: number; words: number; xp: number }>;
  bookmarks: Record<string, number>;
  badges: string[];
  minutes: number;
  words: number;
  goal: number;
  accuracy: number;
  ghosts: Record<string, { wpm: number; bins: number[] }>;
  updated: number;
};
export function read<T>(key: string, fallback: T, owner = account()?.id ?? "guest"): T {
  try {
    return JSON.parse(localStorage.getItem("mt." + owner + "." + key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function write<T>(key: string, value: T, owner = account()?.id ?? "guest") {
  try {
    localStorage.setItem("mt." + owner + "." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function snapshot(owner: string) {
  const raw = localStorage.getItem("mt." + owner + ".progress");
  if (raw === null) return { value: emptyJournal() };
  try {
    const value: unknown = JSON.parse(raw);
    if (validJournal(value)) return { value };
  } catch {
    // Preserve the original bytes even when parsing failed.
  }
  return { damaged: raw };
}
export function journal(owner = account()?.id ?? "guest"): Journal {
  try {
    return snapshot(owner).value ?? emptyJournal();
  } catch {
    return emptyJournal();
  }
}
export function progressWarning(owner = account()?.id ?? "guest") {
  try {
    return snapshot(owner).damaged !== undefined
      ? "Saved progress is unreadable. Practice can continue. The damaged copy will be kept separately on this device."
      : "";
  } catch {
    return "Device storage is unavailable. Progress may not be saved.";
  }
}
function saveJournal(owner: string, value: Journal) {
  try {
    const key = "mt." + owner + ".progress";
    const { damaged, value: current } = snapshot(owner);
    if (damaged !== undefined) localStorage.setItem(key + ".damaged", damaged);
    if (current && current.updated > value.updated) return false;
    return write("progress", value, owner);
  } catch {
    return false;
  }
}
export function emptyJournal(): Journal {
  return {
    marks: {},
    skills: {},
    days: {},
    bookmarks: {},
    badges: [],
    minutes: 10,
    words: 300,
    goal: 35,
    accuracy: 96,
    ghosts: {},
    updated: 0,
  };
}
export function today(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export async function reconcile(owner: string) {
  const cloud = await privateRequest<Journal | null>("vault/progress", undefined, "GET", owner);
  const local = journal(owner);
  if (cloud && !validJournal(cloud)) throw Error("Unreadable cloud progress. Your device copy is unchanged.");
  if (cloud && cloud.updated > local.updated) {
    if (!saveJournal(owner, cloud)) throw Error("Cannot save cloud progress locally.");
  } else if (
    local.updated &&
    (!cloud || local.updated > cloud.updated || JSON.stringify(local) !== JSON.stringify(cloud))
  ) {
    // The server distinguishes identical retries (including reordered keys) from conflicting versions.
    await privateRequest("vault/progress", { value: local }, "POST", owner);
  }
}
export function store(j: Journal, owner = account()?.id ?? "guest") {
  j.updated = Math.max(j.updated + 1, Date.now());
  const saved = validJournal(j) && saveJournal(owner, j);
  if (!saved && typeof window !== "undefined") window.dispatchEvent(new Event("mantis-storage-error"));
  if (saved && owner !== "guest" && read("sync", false, owner))
    void privateRequest("vault/progress", { value: j }, "POST", owner).catch(() =>
      window.dispatchEvent(new Event("mantis-sync-error")),
    );
  return saved;
}
export function skillKey(s: Settings, token: string) {
  return s.layout + "|" + token;
}
export const ghostKey = (s: Settings, id: string) => skillKey(s, (s.iso ? "ISO|" : "ANSI|") + id);
export function stars(r: Result, speed: number) {
  if (r.accuracy < 90) return 0;
  if (r.accuracy < 95 || r.wpm < speed) return 1;
  return r.accuracy >= 98 && r.consistency >= 75 ? 3 : 2;
}
export function record(
  r: Result,
  s: Settings,
  owner = account()?.id ?? "guest",
  lesson = "",
  tier = 20,
  passed = true,
) {
  const j = journal(owner),
    now = Date.now(),
    day = today();
  const mark = skillKey(s, lesson);
  if (lesson) {
    const old = j.marks[mark] ?? { stars: 0, best: 0, attempts: 0 };
    j.marks[mark] = {
      stars: Math.max(old.stars, passed ? stars(r, tier) : 0),
      best: Math.max(old.best, r.wpm),
      attempts: old.attempts + 1,
    };
  }
  j.days[day] ??= { ms: 0, words: 0, xp: 0 };
  const activity = j.days[day];
  const count = r.buckets.reduce((n, b) => n + b.raw, 0);
  activity.ms += r.elapsed;
  activity.words += (r.wpm * r.elapsed) / 60000;
  if (count >= 10 && r.elapsed >= 5000)
    activity.xp += Math.floor(Math.min(r.elapsed / 3000, count / 3) * (r.accuracy / 100) ** 2);
  if (r.mode !== "Custom")
    for (const row of r.stats) {
      if (!row.name.trim() || row.name.length > 4) continue;
      const key = skillKey(s, row.name),
        old = j.skills[key];
      const w = old ? Math.min(0.6, row.hits / (row.hits + Math.min(old.count, 12))) : 1;
      const speed = row.latency ? (12000 * row.intervals) / row.latency : r.wpm;
      const acc = 100 * (1 - row.errors / row.hits);
      const step = row.errors
        ? acc >= j.accuracy && old
          ? Math.max(0, old.step - 1)
          : 0
        : Math.min(3, (old?.step ?? -1) + (old && old.due > now ? 0 : 1));
      j.skills[key] = {
        speed: (old?.speed ?? 0) * (1 - w) + Math.min(350, speed) * w,
        accuracy: Math.min(100, Math.max(0, (old?.accuracy ?? 0) * (1 - w) + acc * w)),
        count: (old?.count ?? 0) + row.hits,
        step,
        due: row.errors || !old || old.due <= now ? now + [1, 3, 7, 21][step]! * 86400000 : old.due,
      };
    }
  const skills = Object.entries(j.skills);
  if (skills.length > 3000)
    for (const [k] of skills
      .filter(([key]) => key.slice(key.indexOf("|") + 1).length > 1)
      .sort((a, b) => a[1].due - b[1].due)
      .slice(0, skills.length - 3000))
      delete j.skills[k];
  const badge = (text: string) => {
    if (!j.badges.includes(text)) j.badges.push(text);
  };
  if (r.accuracy === 100 && (r.elapsed * r.wpm) / 60000 >= 50) badge("Perfect 50");
  if (r.consistency >= 90 && r.elapsed >= 30000) badge("Steady hands");
  if (s.difficulty === "Master" && r.elapsed >= 30000) badge("Master");
  if (r.mode === "Code") badge(s.language);
  if (lesson.startsWith("code") && passed && r.accuracy >= 90) badge(lesson.slice(4));
  if (lesson.startsWith("unit") && passed && r.accuracy >= 90) badge(lesson);
  if (lesson.startsWith("book") && passed && r.accuracy >= 90) badge("Reader");
  if (lesson.startsWith("language") && passed) badge(lesson.slice(9));
  const k = ghostKey(s, lesson || r.mode + " " + r.detail);
  if (r.elapsed >= 5000 && r.buckets.length <= 3600 && r.wpm > (j.ghosts[k]?.wpm ?? 0)) {
    j.ghosts[k] = { wpm: r.wpm, bins: r.buckets.map((b) => b.net ?? b.raw) };
    const keys = Object.keys(j.ghosts);
    if (keys.length > 48)
      delete j.ghosts[keys.find((key) => !key.includes("|Time ") && key !== k) ?? keys[0]!];
  }
  store(j, owner);
  return j;
}
export function weakest(s: Settings, j: Journal, due = false) {
  return Object.entries(j.skills)
    .filter(([k, v]) => k.startsWith(s.layout + "|") && (!due || v.due <= Date.now()))
    .sort((a, b) => confidence(a[1], j) - confidence(b[1], j))
    .map(([k]) => k.slice(s.layout.length + 1));
}
export function confidence(v: Skill | undefined, j: Journal) {
  return v ? Math.min(1, v.count / 5, v.speed / j.goal, v.accuracy / j.accuracy) : 0;
}
export function fingers(s: Settings) {
  const m = layout(s.layout, s.iso);
  const caps = new Map(m.keys.map((k) => [k.code, k.finger]));
  return (key: string) => caps.get(m.chars.get(key)?.code ?? "");
}

export function mixWords(s: Settings, words: string[]) {
  const weak = weakest(s, journal())
    .slice(0, 6)
    .map((k) => k.toLowerCase());
  return words.filter((w) => weak.some((c) => w.includes(c)));
}
