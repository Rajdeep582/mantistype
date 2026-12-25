import { describe, expect, it } from 'vitest';
import {
  computeAccuracy,
  computeConsistency,
  computeNetWpm,
  computeRawWpm,
  countCorrectCharacters,
} from '../../src/engine/metrics.ts';
import type { WordEntry } from '../../src/types.ts';

function makeWord(
  target: string,
  states: Array<'pending' | 'correct' | 'incorrect' | 'corrected'>,
  opts?: {
    extras?: string[];
    hasTrailingSpace?: boolean;
    submitted?: boolean;
    spaceCorrect?: boolean | null;
  },
): WordEntry {
  return {
    target,
    chars: Array.from(target, (expected, i) => ({
      expected,
      typed: states[i] === 'pending' ? null : expected,
      state: states[i] ?? 'pending',
      wasWrong: states[i] === 'incorrect' || states[i] === 'corrected',
    })),
    extras: opts?.extras ?? [],
    hasTrailingSpace: opts?.hasTrailingSpace ?? true,
    submitted: opts?.submitted ?? true,
    spaceCorrect: opts?.spaceCorrect ?? true,
  };
}

describe('metrics math specification', () => {
  it('computes net WPM and guards zero/negative elapsed time', () => {
    expect(computeNetWpm(50, 60)).toBeCloseTo(10, 5);
    expect(computeNetWpm(250, 60)).toBeCloseTo(50, 5);
    expect(computeNetWpm(100, 0)).toBe(0);
    expect(computeNetWpm(100, -5)).toBe(0);
    expect(computeNetWpm(0, 30)).toBe(0);
  });

  it('computes raw WPM from total typed characters including errors', () => {
    expect(computeRawWpm(300, 60)).toBeCloseTo(60, 5);
    expect(computeRawWpm(10, 0)).toBe(0);
    expect(computeRawWpm(0, 15)).toBe(0);
  });

  it('counts trailing spaces only for cleanly completed words and ignores extras', () => {
    const cleanWord = makeWord('calm', ['correct', 'correct', 'correct', 'correct'], {
      hasTrailingSpace: true,
      submitted: true,
      spaceCorrect: true,
    });
    const dirtyWord = makeWord('flow', ['correct', 'incorrect', 'correct', 'correct'], {
      hasTrailingSpace: true,
      submitted: true,
      spaceCorrect: true,
    });
    const extraWord = makeWord('key', ['correct', 'correct', 'correct'], {
      extras: ['z'],
      hasTrailingSpace: true,
      submitted: true,
      spaceCorrect: false,
    });
    const partialLast = makeWord(
      'studio',
      ['correct', 'correct', 'correct', 'pending', 'pending', 'pending'],
      {
        hasTrailingSpace: false,
        submitted: false,
        spaceCorrect: null,
      },
    );

    // cleanWord: 4 + 1 space = 5
    // dirtyWord: 3 (space excluded because word has uncorrected error)
    // extraWord: 3 (extras excluded, space excluded)
    // partialLast: 3
    expect(countCorrectCharacters([cleanWord, dirtyWord, extraWord, partialLast])).toBe(14);
  });

  it('never lets accuracy exceed 100% or drop below 0%', () => {
    expect(computeAccuracy(0, 0)).toBe(100);
    expect(computeAccuracy(50, 50)).toBe(100);
    expect(computeAccuracy(60, 50)).toBe(100);
    expect(computeAccuracy(45, 50)).toBeCloseTo(90, 5);
    expect(computeAccuracy(-3, 10)).toBe(0);
  });

  it('handles consistency edge cases cleanly (< 2s, flat samples, erratic samples)', () => {
    expect(computeConsistency([])).toBe(0);
    expect(computeConsistency([0, 0, 0])).toBe(0);
    expect(computeConsistency([62])).toBe(100); // Single sample < 2s test
    expect(computeConsistency([80, 80, 80, 80])).toBeCloseTo(100, 5);
    expect(computeConsistency([100, 60, 100, 60])).toBeCloseTo(75, 5); // mean=80, std=20, CV=0.25 -> 75
    expect(computeConsistency([500, 0, 0, 0])).toBeGreaterThanOrEqual(0);
    expect(computeConsistency([500, 0, 0, 0])).toBeLessThanOrEqual(100);
  });
});
