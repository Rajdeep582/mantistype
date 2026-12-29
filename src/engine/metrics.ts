export interface Stroke {
  actual?: string;
  expected: string;
  down: number;
  up?: number;
  wrong: boolean;
  position: number;
  /** Exclusive end of an unfinished word skipped with Space. */
  skippedTo?: number;
  interrupted?: boolean;
  erasedAt?: number;
}
export function rate(characters: number, ms: number) {
  return ms > 0 ? (characters * 12000) / ms : 0;
}
export function consistency(buckets: number[]) {
  if (!buckets.length) return 0;
  const mean = buckets.reduce((a, b) => a + b, 0) / buckets.length;
  if (!mean) return 0;
  const deviation = Math.sqrt(buckets.reduce((sum, x) => sum + (x - mean) ** 2, 0) / buckets.length);
  return Math.max(0, 100 - (100 * deviation) / mean);
}
export function accuracy(total: number, errors: number) {
  return total ? (100 * (total - errors)) / total : 100;
}
// Older backups contain only raw strokes and mistakes.
export type Bucket = { raw: number; errors: number; net?: number };
export function metrics(strokes: Stroke[], correct: number, elapsed: number) {
  const buckets = Array.from({ length: Math.max(1, Math.ceil(elapsed / 1000)) }, () => ({
    raw: 0,
    errors: 0,
    net: 0,
  }));
  let errors = 0;
  const at = (ms: number) => buckets[Math.min(buckets.length - 1, Math.floor(ms / 1000))]!;
  for (const stroke of strokes) {
    const sample = at(stroke.down);
    sample.raw++;
    if (stroke.wrong) {
      errors++;
      sample.errors++;
    } else {
      sample.net++;
      if (stroke.erasedAt !== undefined) at(stroke.erasedAt).net--;
    }
  }
  // Don't let a short last bucket distort the consistency score.
  const full = buckets.slice(0, Math.floor(elapsed / 1000));
  return {
    wpm: rate(correct, elapsed),
    raw: rate(strokes.length, elapsed),
    accuracy: accuracy(strokes.length, errors),
    consistency: consistency((full.length ? full : buckets).map((x) => x.raw)),
    elapsed,
    errors,
    buckets: buckets as Bucket[],
  };
}
// Cumulative speed uses the actual elapsed time, including the fractional final second.
// Preserve error counts when combining bins on long runs.
export function timeline(buckets: Bucket[], elapsed: number) {
  const step = Math.max(1, Math.ceil(buckets.length / 240));
  const samples: { end: number; wpm: number; errors: number }[] = [];
  const rawOnly = buckets.some((b) => b.net === undefined);
  let count = 0,
    errors = 0;
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i]!;
    count += rawOnly ? b.raw : b.net!;
    errors += b.errors;
    const end = Math.min((i + 1) * 1000, elapsed);
    if (i + 1 !== buckets.length && ((i + 1) % step || elapsed - end < 500)) continue;
    samples.push({ end, wpm: rate(count, end), errors });
    errors = 0;
  }
  return samples;
}
