import { describe, expect, it } from 'vitest';
import { parseAndValidateBackupJson } from '../../src/storage/settings.ts';
import { DEFAULT_SETTINGS, type SessionResult } from '../../src/types.ts';
import {
  aggregateSessionAnalytics,
  createEmptyMatrix,
  extractAdaptiveTargets,
} from '../../src/workers/analyticsCore.ts';

function makeSampleResult(netWpm: number): SessionResult {
  return {
    id: 'sess-1',
    completedAt: 1700000000000,
    mode: 'words',
    subMode: '25w',
    layout: 'qwerty',
    errorSemantics: 'fluid',
    metrics: {
      netWpm,
      rawWpm: netWpm + 4,
      accuracy: 92,
      consistency: 84,
      elapsedSeconds: 18.5,
      correctCharacters: 120,
      totalTypedCharacters: 130,
      correctKeystrokes: 119,
      totalKeystrokes: 130,
      errorCount: 11,
      backspaceCount: 3,
    },
    timeline: [
      { second: 1, wpm: 72, rawWpm: 78, errors: 0 },
      { second: 2, wpm: 68, rawWpm: 75, errors: 1 },
    ],
    keystrokes: [
      {
        index: 0,
        code: 'KeyQ',
        expected: 'q',
        actual: 'q',
        correct: true,
        keydownAt: 0,
        keyupAt: 50,
        dwellMs: 50,
        flightMs: null,
        interKeyMs: null,
        isBackspace: false,
      },
      {
        index: 1,
        code: 'KeyU',
        expected: 'u',
        actual: 'u',
        correct: true,
        keydownAt: 220,
        keyupAt: 265,
        dwellMs: 45,
        flightMs: 170,
        interKeyMs: 220,
        isBackspace: false,
      },
      {
        index: 2,
        code: 'KeyQ',
        expected: 'q',
        actual: 'z',
        correct: false,
        keydownAt: 420,
        keyupAt: 470,
        dwellMs: 50,
        flightMs: 155,
        interKeyMs: 200,
        isBackspace: false,
      },
      {
        index: 3,
        code: 'KeyQ',
        expected: 'q',
        actual: 'w',
        correct: false,
        keydownAt: 620,
        keyupAt: 670,
        dwellMs: 50,
        flightMs: 150,
        interKeyMs: 200,
        isBackspace: false,
      },
    ],
    weakKeys: [],
    slowBigrams: [],
    isPersonalBest: false,
  };
}

describe('analytics aggregation & Zod backup validation', () => {
  it('aggregates weak keys, bigrams, trigrams, and personal bests accurately', () => {
    const empty = createEmptyMatrix();
    const first = aggregateSessionAnalytics(makeSampleResult(82), empty);

    expect(first.isPersonalBest).toBe(true);
    expect(first.weakKeys[0]?.key).toBe('q');
    expect(first.weakKeys[0]?.errors).toBe(2);
    expect(first.slowBigrams.find((b) => b.bigram === 'qu')).toBeDefined();

    const targets = extractAdaptiveTargets(first.updatedMatrix);
    expect(targets.weakKeys).toContain('q');
    expect(targets.weakBigrams).toContain('qu');

    const secondLower = aggregateSessionAnalytics(makeSampleResult(74), first.updatedMatrix);
    expect(secondLower.isPersonalBest).toBe(false);

    const thirdHigher = aggregateSessionAnalytics(makeSampleResult(96), secondLower.updatedMatrix);
    expect(thirdHigher.isPersonalBest).toBe(true);
  });

  it('round-trips valid JSON backups and rejects malformed payloads via Zod', async () => {
    const result = makeSampleResult(88);
    const agg = aggregateSessionAnalytics(result, createEmptyMatrix());
    const payload = {
      app: 'keyflow',
      schemaVersion: 1,
      exportedAt: Date.now(),
      settings: DEFAULT_SETTINGS,
      sessions: [result],
      matrix: agg.updatedMatrix,
    };

    const parsed = await parseAndValidateBackupJson(JSON.stringify(payload));
    expect(parsed.app).toBe('keyflow');
    expect(parsed.sessions).toHaveLength(1);

    await expect(parseAndValidateBackupJson('not json')).rejects.toThrow();
    await expect(
      parseAndValidateBackupJson(JSON.stringify({ ...payload, schemaVersion: 99 })),
    ).rejects.toThrow();
    await expect(
      parseAndValidateBackupJson(
        JSON.stringify({
          ...payload,
          settings: { ...DEFAULT_SETTINGS, soundVolume: 4.5 },
        }),
      ),
    ).rejects.toThrow();
  });
});
