import { describe, expect, it } from 'vitest';
import { WORDS_EN_COMMON } from '../../src/data/words-en.ts';
import { createPrng, generateAdaptiveWords } from '../../src/engine/corpusGenerator.ts';
import { TypingEngine } from '../../src/engine/typingEngine.ts';

function makeEngine(opts?: {
  mode?: 'words' | 'time' | 'zen' | 'custom';
  errorSemantics?: 'fluid' | 'strict';
  customText?: string;
  wordCount?: number;
  timeDuration?: number;
}) {
  let clock = 1000;
  const engine = new TypingEngine({
    layout: 'qwerty',
    errorSemantics: opts?.errorSemantics ?? 'fluid',
    corpus: {
      mode: opts?.mode ?? 'custom',
      wordCount: opts?.wordCount ?? 10,
      timeDuration: opts?.timeDuration ?? 15,
      quoteLength: 'short',
      codeLanguage: 'typescript',
      includePunctuation: false,
      includeNumbers: false,
      customText: opts?.customText ?? 'calm flow',
      seed: 42,
    },
    nowFn: () => clock,
  });

  const advance = (ms: number) => {
    clock += ms;
    return clock;
  };

  return { engine, advance };
}

describe('TypingEngine core state machine', () => {
  it('completes a custom phrase and computes accurate metrics with dwell/flight times', () => {
    const { engine, advance } = makeEngine({ customText: 'hi go' });

    const typeKey = (key: string, code: string) => {
      advance(80);
      engine.handleKeyDown({ key, code });
      advance(45);
      engine.handleKeyUp({ key, code });
    };

    typeKey('h', 'KeyH');
    typeKey('i', 'KeyI');
    typeKey(' ', 'Space');
    typeKey('g', 'KeyG');
    typeKey('o', 'KeyO');

    expect(engine.getPhase()).toBe('finished');
    const result = engine.getLastResult();
    expect(result).not.toBeNull();
    expect(result!.metrics.accuracy).toBe(100);
    expect(result!.metrics.correctCharacters).toBe(5); // 'hi' + ' ' + 'go'
    expect(result!.metrics.netWpm).toBeGreaterThan(0);
    expect(result!.keystrokes).toHaveLength(5);
    expect(result!.keystrokes[0]!.dwellMs).toBeCloseTo(45, 1);
    expect(result!.keystrokes[1]!.flightMs).toBeCloseTo(80, 1);
    expect(result!.keystrokes[1]!.interKeyMs).toBeCloseTo(125, 1);
  });

  it('keeps accuracy monotonic when mistypes are corrected via backspace', () => {
    const { engine, advance } = makeEngine({ customText: 'ab' });
    advance(50);
    engine.handleKeyDown({ key: 'x', code: 'KeyX' }); // wrong!
    advance(50);
    engine.handleKeyDown({ key: 'Backspace', code: 'Backspace' });
    advance(50);
    engine.handleKeyDown({ key: 'a', code: 'KeyA' });
    advance(50);
    engine.handleKeyDown({ key: 'b', code: 'KeyB' });

    const result = engine.getLastResult()!;
    // 2 correct out of 3 total keystrokes (x, a, b) = 66.7%
    expect(result.metrics.accuracy).toBeCloseTo(66.7, 1);
    expect(result.metrics.errorCount).toBe(1);
    expect(result.metrics.backspaceCount).toBe(1);
    expect(engine.getWords()[0]!.chars[0]!.state).toBe('corrected');
  });

  it('holds caret on mistypes in Strict Correction mode until fixed', () => {
    const { engine, advance } = makeEngine({ customText: 'ok', errorSemantics: 'strict' });
    advance(50);
    const res = engine.handleKeyDown({ key: 'z', code: 'KeyZ' });
    expect(res.handled).toBe(true);
    expect(res.caretDirty).toBe(false);
    expect(engine.getCursor()).toEqual({ wordIndex: 0, charIndex: 0 });
    expect(res.visualEvents[0]?.type).toBe('error');
    expect(res.visualEvents[0]?.expectedCode).toBe('KeyO');

    advance(50);
    engine.handleKeyDown({ key: 'o', code: 'KeyO' });
    expect(engine.getCursor()).toEqual({ wordIndex: 0, charIndex: 1 });
  });

  it('blocks grading during IME composition and dead keys', () => {
    const { engine } = makeEngine({ customText: 'zen' });
    engine.getImeGuard().onCompositionStart();
    const blocked = engine.handleKeyDown({ key: 'z', code: 'KeyZ' });
    expect(blocked.handled).toBe(false);
    expect(engine.getPhase()).toBe('idle');

    engine.getImeGuard().onCompositionEnd();
    const dead = engine.handleKeyDown({ key: 'Dead', code: 'Quote' });
    expect(dead.handled).toBe(false);

    const k229 = engine.handleKeyDown({ key: 'z', code: 'KeyZ', keyCode: 229 });
    expect(k229.handled).toBe(false);

    const ok = engine.handleKeyDown({ key: 'z', code: 'KeyZ' });
    expect(ok.handled).toBe(true);
    expect(engine.getPhase()).toBe('running');
  });

  it('supports Ctrl+Backspace word clear cleanly', () => {
    const { engine, advance } = makeEngine({ customText: 'swift calm' });
    for (const ch of 'swift') {
      advance(40);
      engine.handleKeyDown({ key: ch, code: `Key${ch.toUpperCase()}` });
    }
    advance(40);
    engine.handleKeyDown({ key: ' ', code: 'Space' });
    advance(40);
    engine.handleKeyDown({ key: 'c', code: 'KeyC' });
    advance(40);
    engine.handleKeyDown({ key: 'a', code: 'KeyA' });
    advance(40);
    engine.handleKeyDown({ key: 'Backspace', code: 'Backspace', ctrlKey: true });
    expect(engine.getCursor()).toEqual({ wordIndex: 1, charIndex: 0 });
  });

  it('biasses Adaptive words demonstrably toward weak keys and bigrams', () => {
    const weakWords = generateAdaptiveWords(
      40,
      { weakKeys: ['q', 'z'], weakBigrams: ['qu'] },
      createPrng(1234),
    );
    const baselineWords = WORDS_EN_COMMON;
    const hitRate = (list: readonly string[]) =>
      list.filter((w) => w.includes('q') || w.includes('z')).length / list.length;

    expect(hitRate(weakWords)).toBeGreaterThan(hitRate(baselineWords) * 4);
  });

  it('processes bursts far below the 1ms p99 budget', () => {
    const { engine } = makeEngine({
      mode: 'words',
      wordCount: 50,
    });
    const samples: number[] = [];
    const words = engine.getWords();
    for (let w = 0; w < 20; w++) {
      const target = words[w]!.target;
      for (let c = 0; c < target.length; c++) {
        const ch = target[c]!;
        const t0 = performance.now();
        engine.handleKeyDown({ key: ch, code: `Key${ch.toUpperCase()}` });
        samples.push(performance.now() - t0);
      }
      engine.handleKeyDown({ key: ' ', code: 'Space' });
    }
    samples.sort((a, b) => a - b);
    const p99 = samples[Math.floor(samples.length * 0.99)] ?? 0;
    expect(p99).toBeLessThan(1.0);
  });
});
