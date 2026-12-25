import type {
  BigramStat,
  KeyStat,
  KeystrokeRecord,
  RollingKeyMatrix,
  SessionResult,
} from '../types.ts';

export function createEmptyMatrix(): RollingKeyMatrix {
  return {
    keys: {},
    bigrams: {},
    trigrams: {},
    personalBests: {},
  };
}

function normalizeChar(ch: string): string {
  if (ch === ' ') return 'Space';
  return ch.length === 1 ? ch.toLowerCase() : ch;
}

/**
 * Pure analytics computation shared between the dedicated Web Worker and unit tests.
 */
export function aggregateSessionAnalytics(
  result: SessionResult,
  existingMatrix: RollingKeyMatrix,
): {
  updatedMatrix: RollingKeyMatrix;
  weakKeys: KeyStat[];
  slowBigrams: BigramStat[];
  isPersonalBest: boolean;
} {
  const nextMatrix: RollingKeyMatrix = {
    keys: { ...existingMatrix.keys },
    bigrams: { ...existingMatrix.bigrams },
    trigrams: { ...existingMatrix.trigrams },
    personalBests: { ...existingMatrix.personalBests },
  };

  const sessionKeyMap = new Map<
    string,
    {
      hits: number;
      errors: number;
      latencySum: number;
      latencyCount: number;
      dwellSum: number;
      dwellCount: number;
    }
  >();
  const sessionBigramMap = new Map<
    string,
    { hits: number; errors: number; latencySum: number; latencyCount: number }
  >();

  const ks: readonly KeystrokeRecord[] = result.keystrokes;

  for (let i = 0; i < ks.length; i++) {
    const rec = ks[i]!;
    if (rec.isBackspace || !rec.expected) continue;

    const kNorm = normalizeChar(rec.expected);
    const hasLat =
      rec.interKeyMs !== null && Number.isFinite(rec.interKeyMs) && rec.interKeyMs < 2500;
    const hasDwell = rec.dwellMs !== null && Number.isFinite(rec.dwellMs) && rec.dwellMs < 1500;

    // Session key stats
    let sk = sessionKeyMap.get(kNorm);
    if (!sk) {
      sk = { hits: 0, errors: 0, latencySum: 0, latencyCount: 0, dwellSum: 0, dwellCount: 0 };
      sessionKeyMap.set(kNorm, sk);
    }
    sk.hits += 1;
    if (!rec.correct) sk.errors += 1;
    if (hasLat) {
      sk.latencySum += rec.interKeyMs!;
      sk.latencyCount += 1;
    }
    if (hasDwell) {
      sk.dwellSum += rec.dwellMs!;
      sk.dwellCount += 1;
    }

    // Rolling matrix key stats
    const prevK = nextMatrix.keys[kNorm] ?? {
      hits: 0,
      errors: 0,
      totalLatencyMs: 0,
      latencyCount: 0,
      totalDwellMs: 0,
      dwellCount: 0,
    };
    nextMatrix.keys[kNorm] = {
      hits: prevK.hits + 1,
      errors: prevK.errors + (rec.correct ? 0 : 1),
      totalLatencyMs: prevK.totalLatencyMs + (hasLat ? rec.interKeyMs! : 0),
      latencyCount: prevK.latencyCount + (hasLat ? 1 : 0),
      totalDwellMs: prevK.totalDwellMs + (hasDwell ? rec.dwellMs! : 0),
      dwellCount: prevK.dwellCount + (hasDwell ? 1 : 0),
    };

    // Bigram stats (only consecutive correct-transition pairs, skipping corrected mistypes)
    if (i >= 1) {
      const prevRec = ks[i - 1]!;
      if (
        prevRec.correct &&
        !prevRec.isBackspace &&
        prevRec.expected.length === 1 &&
        rec.expected.length === 1
      ) {
        const bg = (prevRec.expected + rec.expected).toLowerCase();
        if (!bg.includes(' ')) {
          let sb = sessionBigramMap.get(bg);
          if (!sb) {
            sb = { hits: 0, errors: 0, latencySum: 0, latencyCount: 0 };
            sessionBigramMap.set(bg, sb);
          }
          sb.hits += 1;
          if (!rec.correct) sb.errors += 1;
          if (hasLat) {
            sb.latencySum += rec.interKeyMs!;
            sb.latencyCount += 1;
          }

          const prevBg = nextMatrix.bigrams[bg] ?? {
            hits: 0,
            errors: 0,
            totalLatencyMs: 0,
            latencyCount: 0,
          };
          nextMatrix.bigrams[bg] = {
            hits: prevBg.hits + 1,
            errors: prevBg.errors + (rec.correct ? 0 : 1),
            totalLatencyMs: prevBg.totalLatencyMs + (hasLat ? rec.interKeyMs! : 0),
            latencyCount: prevBg.latencyCount + (hasLat ? 1 : 0),
          };
        }
      }
    }

    // Trigram stats
    if (i >= 2) {
      const p2 = ks[i - 2]!;
      const p1 = ks[i - 1]!;
      if (p2.expected.length === 1 && p1.expected.length === 1 && rec.expected.length === 1) {
        const tg = (p2.expected + p1.expected + rec.expected).toLowerCase();
        if (!tg.includes(' ')) {
          const prevTg = nextMatrix.trigrams[tg] ?? {
            hits: 0,
            errors: 0,
            totalLatencyMs: 0,
            latencyCount: 0,
          };
          nextMatrix.trigrams[tg] = {
            hits: prevTg.hits + 1,
            errors: prevTg.errors + (rec.correct ? 0 : 1),
            totalLatencyMs: prevTg.totalLatencyMs + (hasLat ? rec.interKeyMs! : 0),
            latencyCount: prevTg.latencyCount + (hasLat ? 1 : 0),
          };
        }
      }
    }
  }

  // Rank weak keys in this session
  const weakKeys: KeyStat[] = Array.from(sessionKeyMap.entries())
    .filter(([k]) => k !== 'Space')
    .map(([key, v]) => ({
      key,
      hits: v.hits,
      errors: v.errors,
      errorRate: v.hits > 0 ? v.errors / v.hits : 0,
      avgLatencyMs: v.latencyCount > 0 ? Math.round(v.latencySum / v.latencyCount) : 0,
      avgDwellMs: v.dwellCount > 0 ? Math.round(v.dwellSum / v.dwellCount) : 0,
    }))
    .sort((a, b) => {
      const scoreA = a.errorRate * 100 + a.errors * 18 + a.avgLatencyMs * 0.08;
      const scoreB = b.errorRate * 100 + b.errors * 18 + b.avgLatencyMs * 0.08;
      return scoreB - scoreA;
    })
    .slice(0, 8);

  const slowBigrams: BigramStat[] = Array.from(sessionBigramMap.entries())
    .map(([bigram, v]) => ({
      bigram,
      hits: v.hits,
      errors: v.errors,
      avgLatencyMs: v.latencyCount > 0 ? Math.round(v.latencySum / v.latencyCount) : 0,
    }))
    .sort((a, b) => {
      const scoreA = a.errors * 180 + a.avgLatencyMs;
      const scoreB = b.errors * 180 + b.avgLatencyMs;
      return scoreB - scoreA;
    })
    .slice(0, 8);

  // Personal best bucket key: mode + subMode + layout
  const pbKey = `${result.mode}:${result.subMode}:${result.layout}`;
  const currentPb = nextMatrix.personalBests[pbKey];
  const isPersonalBest =
    result.mode !== 'zen' &&
    result.metrics.netWpm > 0 &&
    (!currentPb || result.metrics.netWpm > currentPb.wpm);

  if (isPersonalBest) {
    nextMatrix.personalBests[pbKey] = {
      wpm: result.metrics.netWpm,
      accuracy: result.metrics.accuracy,
      sessionId: result.id,
      at: result.completedAt,
    };
  }

  return { updatedMatrix: nextMatrix, weakKeys, slowBigrams, isPersonalBest };
}

/**
 * Extracts global adaptive drill targets from rolling historical matrix.
 */
export function extractAdaptiveTargets(matrix: RollingKeyMatrix): {
  weakKeys: string[];
  weakBigrams: string[];
} {
  const weakKeys = Object.entries(matrix.keys)
    .filter(([k, v]) => k !== 'Space' && k.length === 1 && v.hits >= 2)
    .map(([k, v]) => {
      const errRate = v.errors / v.hits;
      const avgLat = v.latencyCount > 0 ? v.totalLatencyMs / v.latencyCount : 0;
      return { key: k, score: errRate * 180 + avgLat * 0.25 + v.errors * 5 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.key);

  const weakBigrams = Object.entries(matrix.bigrams)
    .filter(([bg, v]) => bg.length === 2 && v.hits >= 1)
    .map(([bg, v]) => {
      const errRate = v.errors / v.hits;
      const avgLat = v.latencyCount > 0 ? v.totalLatencyMs / v.latencyCount : 0;
      return { bg, score: errRate * 220 + avgLat * 0.35 + v.errors * 12 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.bg);

  return { weakKeys, weakBigrams };
}
