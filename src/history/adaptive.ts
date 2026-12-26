import type { Stroke } from "../engine/metrics";
export type Recall = { text: string; attempts: number; misses: number };

// Only the supplied practice text is examined. Strict retries and corrections
// at the same position are evidence of difficulty, not separate word attempts.
export function wordStats(target: string, strokes: Stroke[]) {
  const missed = new Set<number>();
  let end = 0;
  for (const stroke of strokes) {
    const until = stroke.skippedTo ?? stroke.position + 1;
    if (stroke.wrong) {
      for (let i = stroke.position; i < until; i++) missed.add(i);
    }
    end = Math.max(end, until);
  }
  const counts = new Map<string, Recall>();
  const record = (text: string, wrong: boolean) => {
    const entry = counts.get(text) ?? { text, attempts: 0, misses: 0 };
    entry.attempts++;
    if (wrong) entry.misses++;
    counts.set(text, entry);
  };
  let previous = "",
    last = -1;
  for (const match of target.toLowerCase().matchAll(/[a-z]+/g)) {
    const word = match[0],
      start = match.index;
    if (start + word.length > end) break;
    let wrong = false;
    for (let i = start; i < start + word.length; i++) wrong ||= missed.has(i);
    if (word.length <= 24 && word.length >= 2) record(word, wrong);
    if (previous && previous.length <= 24 && word.length <= 24 && start === last + 1 && target[last] === " ")
      record(previous + " " + word, wrong || missed.has(last));
    previous = word;
    last = start + word.length;
  }
  return [...counts.values()]
    .sort((a, b) => b.misses - a.misses || a.text.localeCompare(b.text))
    .slice(0, 400);
}

// The newest tests come first. Successful repetitions reduce old error weight,
// so mastered words retire even before the 30-test window rolls over.
export function recallTargets(rows: { recall?: Recall[] }[]) {
  const scores = new Map<string, { failures: number; clean: number }>();
  rows.slice(0, 30).forEach((row, i) => {
    const weight = 0.88 ** i;
    for (const { text, attempts, misses } of row.recall ?? []) {
      const item = scores.get(text) ?? { failures: 0, clean: 0 };
      item.failures += weight * Math.min(misses, attempts);
      item.clean += weight * Math.max(0, attempts - misses);
      scores.set(text, item);
    }
  });
  const ranked = [...scores]
    .map(([text, { failures, clean }]) => ({
      text,
      score: (failures / (1 + clean * 0.75)) * (text.includes(" ") ? 0.8 : 1),
    }))
    .filter((item) => item.score >= 0.32)
    .sort((a, b) => b.score - a.score);
  const words = ranked.filter((item) => !item.text.includes(" ")).slice(0, 6);
  const pairs = ranked.filter((item) => item.text.includes(" ")).slice(0, 3);
  return [...words.slice(0, 1), ...pairs.slice(0, 1), ...words.slice(1), ...pairs.slice(1)].map(
    (item) => item.text,
  );
}
