import { CODE_SNIPPETS } from '../data/codeSnippets.ts';
import { COMMON_BIGRAMS } from '../data/ngrams.ts';
import { QUOTES } from '../data/quotes.ts';
import { WORDS_EN_COMMON } from '../data/words-en.ts';
import type { CodeLanguage, PracticeMode, QuoteLength } from '../types.ts';

/**
 * Deterministic seeded PRNG (mulberry32) for reproducible tests and consistent drills.
 */
export function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AdaptiveTargets {
  weakKeys: readonly string[];
  weakBigrams: readonly string[];
}

export interface CorpusRequest {
  mode: PracticeMode;
  wordCount: number;
  timeDuration: number;
  quoteLength: QuoteLength;
  codeLanguage: CodeLanguage;
  includePunctuation: boolean;
  includeNumbers: boolean;
  customText: string;
  adaptiveTargets?: AdaptiveTargets;
  seed?: number;
}

export interface GeneratedCorpus {
  words: string[];
  meta?: string;
  subMode: string;
}

const PUNCT_END = ['.', '.', '.', ',', ',', ',', '?', '!', ';', ':'];

function applyDecorations(
  rawWords: string[],
  rng: () => number,
  includePunctuation: boolean,
  includeNumbers: boolean,
): string[] {
  const out = rawWords.slice();
  if (!includePunctuation && !includeNumbers) return out;

  let capitalizeNext = includePunctuation;
  for (let i = 0; i < out.length; i++) {
    let w = out[i] ?? '';
    if (!w) continue;

    if (includeNumbers && rng() < 0.14 && i > 0) {
      const digits = 1 + Math.floor(rng() * 4);
      const num = Math.floor(rng() * 10 ** digits);
      w = String(num);
    } else if (capitalizeNext && includePunctuation) {
      w = w.charAt(0).toUpperCase() + w.slice(1);
      capitalizeNext = false;
    }

    if (includePunctuation && i < out.length - 1 && rng() < 0.24) {
      const p = PUNCT_END[Math.floor(rng() * PUNCT_END.length)] ?? ',';
      w += p;
      if (p === '.' || p === '?' || p === '!') {
        capitalizeNext = true;
      }
    }

    out[i] = w;
  }

  if (includePunctuation && out.length > 0) {
    const lastIdx = out.length - 1;
    const last = out[lastIdx] ?? '';
    if (last && !/[.?!]$/.test(last)) {
      out[lastIdx] = `${last}.`;
    }
  }

  return out;
}

function generateStandardWords(
  count: number,
  rng: () => number,
  includePunctuation: boolean,
  includeNumbers: boolean,
): string[] {
  const pool = WORDS_EN_COMMON;
  const words: string[] = [];
  let prev = '';
  for (let i = 0; i < count; i++) {
    let next = pool[Math.floor(rng() * pool.length)] ?? 'the';
    let guard = 0;
    while (next === prev && guard < 5) {
      next = pool[Math.floor(rng() * pool.length)] ?? 'flow';
      guard++;
    }
    words.push(next);
    prev = next;
  }
  return applyDecorations(words, rng, includePunctuation, includeNumbers);
}

/**
 * Generates realistic English words strongly biased toward the user's weak keys and bigrams.
 * Falls back cleanly to high-frequency English bigrams for new users without history.
 */
export function generateAdaptiveWords(
  count: number,
  targets: AdaptiveTargets | undefined,
  rng: () => number,
): string[] {
  const weakKeys = (targets?.weakKeys ?? [])
    .map((k) => k.toLowerCase())
    .filter((k) => k.length === 1 && k !== ' ');
  const weakBigrams = (targets?.weakBigrams ?? [])
    .map((b) => b.toLowerCase())
    .filter((b) => b.length === 2 && !b.includes(' '));

  const effectiveBigrams = weakBigrams.length > 0 ? weakBigrams : COMMON_BIGRAMS.slice(0, 12);

  // Score every dictionary word once based on target presence
  const scored: Array<{ word: string; weight: number }> = [];
  for (let i = 0; i < WORDS_EN_COMMON.length; i++) {
    const word = WORDS_EN_COMMON[i] ?? '';
    if (!word) continue;
    let score = 0;
    for (let k = 0; k < weakKeys.length; k++) {
      const key = weakKeys[k];
      if (!key) continue;
      let occurrences = 0;
      for (let c = 0; c < word.length; c++) {
        if (word[c] === key) occurrences += 1;
      }
      // Emphasize highest-priority weak keys slightly more
      score += occurrences * (3.2 - Math.min(k, 4) * 0.4);
    }
    for (let b = 0; b < effectiveBigrams.length; b++) {
      const bg = effectiveBigrams[b];
      if (bg && word.includes(bg)) {
        score += 4.5 - Math.min(b, 6) * 0.35;
      }
    }
    if (score > 0) {
      scored.push({ word, weight: score });
    }
  }

  scored.sort((a, b) => b.weight - a.weight);
  const topCandidates = scored.slice(0, Math.min(90, scored.length));

  const out: string[] = [];
  let prev = '';
  for (let i = 0; i < count; i++) {
    let pick: string;
    if (topCandidates.length > 0 && rng() < 0.85) {
      // Biased toward higher-scoring weak-key/bigram words via squared roll
      const idx = Math.floor(rng() ** 1.6 * topCandidates.length);
      pick = topCandidates[idx]?.word ?? WORDS_EN_COMMON[0]!;
    } else {
      pick = WORDS_EN_COMMON[Math.floor(rng() * WORDS_EN_COMMON.length)] ?? 'calm';
    }
    if (pick === prev && topCandidates.length > 1) {
      const altIdx = Math.floor(rng() * topCandidates.length);
      pick = topCandidates[altIdx]?.word ?? pick;
    }
    out.push(pick);
    prev = pick;
  }
  return out;
}

export function generateMoreWords(
  count: number,
  seed: number,
  includePunctuation: boolean,
  includeNumbers: boolean,
): string[] {
  return generateStandardWords(count, createPrng(seed), includePunctuation, includeNumbers);
}

export function splitTextToWords(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\t/g, '  ').trim();
  if (!normalized) return ['ready'];
  return normalized
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
}

export function generateCorpus(req: CorpusRequest): GeneratedCorpus {
  const seed = req.seed ?? Math.floor(Math.random() * 0xffffffff);
  const rng = createPrng(seed);

  switch (req.mode) {
    case 'time': {
      // Pre-generate generous initial buffer; engine appends more cleanly as user approaches end
      const count = Math.max(80, Math.ceil(req.timeDuration * 2.5));
      return {
        words: generateStandardWords(count, rng, req.includePunctuation, req.includeNumbers),
        subMode: `${req.timeDuration}s`,
      };
    }

    case 'words': {
      return {
        words: generateStandardWords(
          req.wordCount,
          rng,
          req.includePunctuation,
          req.includeNumbers,
        ),
        subMode: `${req.wordCount}w`,
      };
    }

    case 'quotes': {
      const filtered = QUOTES.filter((q) => q.length === req.quoteLength);
      const quote = filtered[Math.floor(rng() * filtered.length)] ?? QUOTES[0]!;
      return {
        words: splitTextToWords(quote.text),
        meta: quote.author,
        subMode: req.quoteLength,
      };
    }

    case 'adaptive': {
      const hasCustomHistory =
        (req.adaptiveTargets?.weakKeys.length ?? 0) > 0 ||
        (req.adaptiveTargets?.weakBigrams.length ?? 0) > 0;
      const meta = hasCustomHistory
        ? `Targeting ${req.adaptiveTargets?.weakKeys.slice(0, 3).join(' · ') || 'slow pairs'}`
        : 'Common English bigrams';
      return {
        words: generateAdaptiveWords(Math.max(25, req.wordCount), req.adaptiveTargets, rng),
        meta,
        subMode: 'adaptive',
      };
    }

    case 'code': {
      const filtered = CODE_SNIPPETS.filter((s) => s.language === req.codeLanguage);
      const snippet = filtered[Math.floor(rng() * filtered.length)] ?? CODE_SNIPPETS[0]!;
      return {
        words: splitTextToWords(snippet.code),
        meta: snippet.title,
        subMode: req.codeLanguage,
      };
    }

    case 'zen': {
      return {
        words: [],
        meta: 'Freeform flow — Esc or Done to finish',
        subMode: 'zen',
      };
    }

    case 'custom': {
      const words = splitTextToWords(req.customText);
      return {
        words,
        meta: `${words.length} words`,
        subMode: 'custom',
      };
    }
  }
}
