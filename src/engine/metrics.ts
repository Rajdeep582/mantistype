import type { SessionMetrics, TimelineSample, WordEntry } from '../types.ts';

/**
 * Clamp helper used across metric calculations to avoid NaN / out-of-range outputs.
 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Compute mean and population standard deviation for a numeric array.
 */
export function meanAndStdDev(values: readonly number[]): { mean: number; stdDev: number } {
  if (values.length === 0) return { mean: 0, stdDev: 0 };
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i] ?? 0;
  }
  const mean = sum / values.length;
  let varianceSum = 0;
  for (let i = 0; i < values.length; i++) {
    const diff = (values[i] ?? 0) - mean;
    varianceSum += diff * diff;
  }
  return { mean, stdDev: Math.sqrt(varianceSum / values.length) };
}

/**
 * Standard Net WPM:
 *   (correctCharacters / 5) / (elapsedSeconds / 60)
 *
 * Edge-case policy:
 * - Elapsed <= 0 returns 0 (never Infinity or NaN).
 * - Correct characters counts each accurately matched character in every word.
 * - Trailing spaces between completed words count as +1 correct character ONLY when
 *   the preceding word was submitted cleanly (zero incorrect/missing chars and zero extras).
 * - Extra characters past a word's target length never add to correctCharacters.
 * - Uncorrected errors never add to correctCharacters.
 * - Partial final word (unsubmitted word currently being typed) contributes its correctly
 *   matched characters so mid-session and timed-out finishes reflect earned accuracy.
 */
export function countCorrectCharacters(words: readonly WordEntry[]): number {
  let correct = 0;
  for (let w = 0; w < words.length; w++) {
    const word = words[w];
    if (!word) continue;
    let wordFullyCorrect = true;
    for (let c = 0; c < word.chars.length; c++) {
      const ch = word.chars[c];
      if (!ch) continue;
      if (ch.state === 'correct' || ch.state === 'corrected') {
        correct += 1;
      } else {
        wordFullyCorrect = false;
      }
    }
    if (word.extras.length > 0) {
      wordFullyCorrect = false;
    }
    if (word.hasTrailingSpace && word.submitted && word.spaceCorrect === true && wordFullyCorrect) {
      correct += 1;
    }
  }
  return correct;
}

export function computeNetWpm(correctCharacters: number, elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0 || correctCharacters <= 0) {
    return 0;
  }
  return Math.max(0, correctCharacters / 5 / (elapsedSeconds / 60));
}

/**
 * Raw WPM:
 *   (totalTypedCharacters / 5) / (elapsedSeconds / 60)
 */
export function computeRawWpm(totalTypedCharacters: number, elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0 || totalTypedCharacters <= 0) {
    return 0;
  }
  return Math.max(0, totalTypedCharacters / 5 / (elapsedSeconds / 60));
}

/**
 * Accuracy:
 *   (correctKeystrokes / totalKeystrokes) * 100
 *
 * Uses monotonic keystroke counters (correctKeystrokes and totalKeystrokes) that are
 * incremented on every non-modifier typing stroke. Backspace NEVER decrements
 * totalKeystrokes or erases prior mistypes, so accuracy cannot be inflated past 100%
 * or hide original errors.
 */
export function computeAccuracy(correctKeystrokes: number, totalKeystrokes: number): number {
  if (!Number.isFinite(totalKeystrokes) || totalKeystrokes <= 0) return 100;
  const safeCorrect = clamp(correctKeystrokes, 0, totalKeystrokes);
  return clamp((safeCorrect / totalKeystrokes) * 100, 0, 100);
}

/**
 * Consistency:
 *   clamp(100 - CV * 100, 0, 100) where CV = stdDev(samples) / mean(samples)
 *
 * Edge-case policy:
 * - No samples or mean <= 0 returns 0.
 * - Single positive sample (e.g. test < 2s with valid typing) returns 100 (zero variance).
 * - Two or more samples compute population CV normalized to [0, 100].
 */
export function computeConsistency(rawWpmSamples: readonly number[]): number {
  if (rawWpmSamples.length === 0) return 0;
  const finite = rawWpmSamples.filter((n) => Number.isFinite(n) && n >= 0);
  if (finite.length === 0) return 0;
  const { mean, stdDev } = meanAndStdDev(finite);
  if (mean <= 0) return 0;
  if (finite.length < 2) return 100;
  const cv = stdDev / mean;
  return clamp(100 - cv * 100, 0, 100);
}

export function roundMetric(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(clamp(value, 0, 99999) * factor) / factor;
}

export function computeSessionMetrics(params: {
  words: readonly WordEntry[];
  totalTypedCharacters: number;
  correctKeystrokes: number;
  totalKeystrokes: number;
  errorCount: number;
  backspaceCount: number;
  elapsedSeconds: number;
  timeline: readonly TimelineSample[];
}): SessionMetrics {
  const safeElapsed = Math.max(
    0,
    Number.isFinite(params.elapsedSeconds) ? params.elapsedSeconds : 0,
  );
  const correctCharacters = countCorrectCharacters(params.words);
  const netWpm = computeNetWpm(correctCharacters, safeElapsed);
  const rawWpm = computeRawWpm(params.totalTypedCharacters, safeElapsed);
  const accuracy = computeAccuracy(params.correctKeystrokes, params.totalKeystrokes);

  const sampleList =
    params.timeline.length > 0 ? params.timeline.map((s) => s.rawWpm) : rawWpm > 0 ? [rawWpm] : [];
  const consistency = computeConsistency(sampleList);

  return {
    netWpm: roundMetric(netWpm, 1),
    rawWpm: roundMetric(rawWpm, 1),
    accuracy: roundMetric(accuracy, 1),
    consistency: roundMetric(consistency, 1),
    elapsedSeconds: roundMetric(safeElapsed, 2),
    correctCharacters,
    totalTypedCharacters: params.totalTypedCharacters,
    correctKeystrokes: params.correctKeystrokes,
    totalKeystrokes: params.totalKeystrokes,
    errorCount: params.errorCount,
    backspaceCount: params.backspaceCount,
  };
}
