import type {
  EnginePhaseEvent,
  ErrorSemantics,
  HandSide,
  KeystrokeRecord,
  KeyVisualEvent,
  LayoutId,
  PracticeMode,
  SessionMetrics,
  SessionPhase,
  SessionResult,
  TargetKeyHint,
  TimelineSample,
  WordEntry,
} from '../types.ts';
import { type CorpusRequest, generateCorpus, generateMoreWords } from './corpusGenerator.ts';
import { getHandForCode } from './fingerMap.ts';
import { ImeGuard } from './imeGuard.ts';
import {
  BUILTIN_LAYOUTS,
  buildCharLookup,
  type LayoutKeyMap,
  type ReverseLookupEntry,
  resolveTargetKeyHint,
} from './layout.ts';
import { computeSessionMetrics } from './metrics.ts';

const MAX_EXTRA_CHARS_PER_WORD = 12;

export interface EngineKeyDownInput {
  key: string;
  code: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  now?: number;
}

export interface EngineKeyUpInput {
  key: string;
  code: string;
  now?: number;
}

export interface EngineTickResult {
  handled: boolean;
  domDirty: boolean;
  caretDirty: boolean;
  metricsDirty: boolean;
  appendedWords: boolean;
  visualEvents: KeyVisualEvent[];
  audioEvent?: {
    code: string;
    correct: boolean;
    kind: 'alnum' | 'space' | 'enter' | 'backspace' | 'modifier' | 'release';
  };
  timingMs: number;
}

export interface TypingEngineConfig {
  layout: LayoutId;
  layoutMap?: LayoutKeyMap;
  errorSemantics: ErrorSemantics;
  corpus: CorpusRequest;
  nowFn?: () => number;
}

function makeWordEntry(word: string, hasTrailingSpace: boolean): WordEntry {
  return {
    target: word,
    chars: Array.from(word, (expected) => ({
      expected,
      typed: null,
      state: 'pending' as const,
      wasWrong: false,
    })),
    extras: [],
    hasTrailingSpace,
    submitted: false,
    spaceCorrect: null,
  };
}

function classifyAudioKind(
  code: string,
  key: string,
): 'alnum' | 'space' | 'enter' | 'backspace' | 'modifier' {
  if (code === 'Space' || key === ' ') return 'space';
  if (code === 'Enter' || key === 'Enter') return 'enter';
  if (code === 'Backspace' || key === 'Backspace') return 'backspace';
  if (
    code.startsWith('Shift') ||
    code.startsWith('Control') ||
    code.startsWith('Alt') ||
    code.startsWith('Meta') ||
    code === 'CapsLock' ||
    code === 'Tab'
  ) {
    return 'modifier';
  }
  return 'alnum';
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Pure TypeScript, zero-framework hot-path typing engine.
 * Owns canonical session state, timestamps, keystroke dynamics, error semantics,
 * and emits phase transitions strictly outside per-keystroke React renders.
 */
export class TypingEngine {
  private readonly nowFn: () => number;
  private readonly imeGuard = new ImeGuard();

  private layout: LayoutId;
  private layoutMap: LayoutKeyMap;
  private charLookup: Map<string, ReverseLookupEntry>;
  private errorSemantics: ErrorSemantics;
  private corpusConfig: CorpusRequest;
  private subMode = '';
  private corpusMeta: string | undefined;

  private phase: SessionPhase = 'idle';
  private words: WordEntry[] = [];
  private wordIndex = 0;
  private charIndex = 0;
  private zenText = '';

  private sessionStartMs = 0;
  private pauseStartedMs = 0;
  private pausedAccumMs = 0;
  private lastKeydownMs = -1;
  private lastKeyupMs = -1;
  private lastHand: HandSide | null = null;

  private totalTypedCharacters = 0;
  private correctKeystrokes = 0;
  private totalKeystrokes = 0;
  private errorCount = 0;
  private backspaceCount = 0;

  private keystrokes: KeystrokeRecord[] = [];
  private activeKeydowns = new Map<string, number>(); // code -> index in keystrokes
  private timeline: TimelineSample[] = [];
  private lastRecordedSecond = 0;
  private secondStartTypedChars = 0;
  private secondStartCorrectChars = 0;
  private secondErrorCount = 0;
  private extraSeedCounter = 1;

  private phaseListeners = new Set<(event: EnginePhaseEvent) => void>();
  private lastResult: SessionResult | null = null;
  private processedLatencies: number[] = [];

  constructor(config: TypingEngineConfig) {
    this.nowFn = config.nowFn ?? (() => performance.now());
    this.layout = config.layout;
    this.layoutMap = config.layoutMap ?? BUILTIN_LAYOUTS[config.layout];
    this.charLookup = buildCharLookup(this.layoutMap);
    this.errorSemantics = config.errorSemantics;
    this.corpusConfig = config.corpus;
    this.loadCorpus(config.corpus);
  }

  private loadCorpus(corpus: CorpusRequest): void {
    this.corpusConfig = corpus;
    const generated = generateCorpus(corpus);
    this.subMode = generated.subMode;
    this.corpusMeta = generated.meta;
    this.words = generated.words.map((w, i, arr) => makeWordEntry(w, i < arr.length - 1));
    this.extraSeedCounter = (corpus.seed ?? 17) + 1;
  }

  // Configuration updates
  setLayout(layout: LayoutId, layoutMap?: LayoutKeyMap): void {
    this.layout = layout;
    this.layoutMap = layoutMap ?? BUILTIN_LAYOUTS[layout];
    this.charLookup = buildCharLookup(this.layoutMap);
  }

  setErrorSemantics(semantics: ErrorSemantics): void {
    this.errorSemantics = semantics;
  }

  getLayout(): LayoutId {
    return this.layout;
  }

  getLayoutMap(): LayoutKeyMap {
    return this.layoutMap;
  }

  getErrorSemantics(): ErrorSemantics {
    return this.errorSemantics;
  }

  getMode(): PracticeMode {
    return this.corpusConfig.mode;
  }

  getSubMode(): string {
    return this.subMode;
  }

  getCorpusMeta(): string | undefined {
    return this.corpusMeta;
  }

  getTimeDuration(): number {
    return this.corpusConfig.timeDuration;
  }

  getPhase(): SessionPhase {
    return this.phase;
  }

  getWords(): readonly WordEntry[] {
    return this.words;
  }

  getZenText(): string {
    return this.zenText;
  }

  getCursor(): { wordIndex: number; charIndex: number } {
    return { wordIndex: this.wordIndex, charIndex: this.charIndex };
  }

  getImeGuard(): ImeGuard {
    return this.imeGuard;
  }

  getLastResult(): SessionResult | null {
    return this.lastResult;
  }

  getProcessedLatencies(): readonly number[] {
    return this.processedLatencies;
  }

  getElapsedSeconds(now = this.nowFn()): number {
    if (this.phase === 'idle') return 0;
    if (this.phase === 'paused') {
      return Math.max(0, (this.pauseStartedMs - this.sessionStartMs - this.pausedAccumMs) / 1000);
    }
    if (this.phase === 'finished' && this.lastResult) {
      return this.lastResult.metrics.elapsedSeconds;
    }
    return Math.max(0, (now - this.sessionStartMs - this.pausedAccumMs) / 1000);
  }

  getRemainingSeconds(now = this.nowFn()): number | null {
    if (this.corpusConfig.mode !== 'time') return null;
    return Math.max(0, this.corpusConfig.timeDuration - this.getElapsedSeconds(now));
  }

  getLiveMetrics(now = this.nowFn()): SessionMetrics {
    return computeSessionMetrics({
      words: this.words,
      totalTypedCharacters: this.totalTypedCharacters,
      correctKeystrokes: this.correctKeystrokes,
      totalKeystrokes: this.totalKeystrokes,
      errorCount: this.errorCount,
      backspaceCount: this.backspaceCount,
      elapsedSeconds: this.getElapsedSeconds(now),
      timeline: this.timeline,
    });
  }

  /**
   * Returns exact target physical key + opposite-hand Shift + finger hint for next expected char.
   */
  getTargetHint(): TargetKeyHint {
    if (this.corpusConfig.mode === 'zen' || this.phase === 'finished') {
      return resolveTargetKeyHint('', this.charLookup, this.lastHand);
    }
    const word = this.words[this.wordIndex];
    if (!word) {
      return resolveTargetKeyHint('', this.charLookup, this.lastHand);
    }
    if (this.charIndex < word.chars.length) {
      const ch = word.chars[this.charIndex]?.expected ?? '';
      return resolveTargetKeyHint(ch, this.charLookup, this.lastHand);
    }
    if (word.hasTrailingSpace) {
      return resolveTargetKeyHint(' ', this.charLookup, this.lastHand);
    }
    return resolveTargetKeyHint('', this.charLookup, this.lastHand);
  }

  subscribePhaseChange(listener: (event: EnginePhaseEvent) => void): () => void {
    this.phaseListeners.add(listener);
    return () => {
      this.phaseListeners.delete(listener);
    };
  }

  private emitPhase(event: EnginePhaseEvent): void {
    for (const listener of this.phaseListeners) {
      listener(event);
    }
  }

  reset(nextCorpus?: CorpusRequest): void {
    this.phase = 'idle';
    this.wordIndex = 0;
    this.charIndex = 0;
    this.zenText = '';
    this.sessionStartMs = 0;
    this.pauseStartedMs = 0;
    this.pausedAccumMs = 0;
    this.lastKeydownMs = -1;
    this.lastKeyupMs = -1;
    this.lastHand = null;
    this.totalTypedCharacters = 0;
    this.correctKeystrokes = 0;
    this.totalKeystrokes = 0;
    this.errorCount = 0;
    this.backspaceCount = 0;
    this.keystrokes = [];
    this.activeKeydowns.clear();
    this.timeline = [];
    this.lastRecordedSecond = 0;
    this.secondStartTypedChars = 0;
    this.secondStartCorrectChars = 0;
    this.secondErrorCount = 0;
    this.lastResult = null;
    this.processedLatencies = [];
    this.imeGuard.reset();
    this.loadCorpus(nextCorpus ?? this.corpusConfig);
    this.emitPhase({ phase: 'idle', reason: 'reset' });
  }

  pause(now = this.nowFn()): void {
    if (this.phase !== 'running') return;
    this.phase = 'paused';
    this.pauseStartedMs = now;
    this.emitPhase({ phase: 'paused', reason: 'paused' });
  }

  resume(now = this.nowFn()): void {
    if (this.phase !== 'paused') return;
    this.pausedAccumMs += Math.max(0, now - this.pauseStartedMs);
    this.pauseStartedMs = 0;
    this.phase = 'running';
    this.emitPhase({ phase: 'running', reason: 'resumed' });
  }

  /**
   * Periodic timer check (called from rAF loop during running phase).
   * Records per-second timeline buckets and ends time-mode sessions cleanly.
   */
  tick(now = this.nowFn()): { finished: boolean; secondAdvanced: boolean } {
    if (this.phase !== 'running') return { finished: false, secondAdvanced: false };

    const elapsed = this.getElapsedSeconds(now);
    let secondAdvanced = false;
    const wholeSecond = Math.floor(elapsed);

    while (wholeSecond > this.lastRecordedSecond) {
      this.lastRecordedSecond += 1;
      const deltaTyped = this.totalTypedCharacters - this.secondStartTypedChars;
      const liveCorrect = this.computeQuickCorrectCount();
      const deltaCorrect = Math.max(0, liveCorrect - this.secondStartCorrectChars);
      this.timeline.push({
        second: this.lastRecordedSecond,
        wpm: Math.round((deltaCorrect / 5) * 60 * 10) / 10,
        rawWpm: Math.round((deltaTyped / 5) * 60 * 10) / 10,
        errors: this.secondErrorCount,
      });
      this.secondStartTypedChars = this.totalTypedCharacters;
      this.secondStartCorrectChars = liveCorrect;
      this.secondErrorCount = 0;
      secondAdvanced = true;
    }

    if (this.corpusConfig.mode === 'time' && elapsed >= this.corpusConfig.timeDuration) {
      this.finish(now);
      return { finished: true, secondAdvanced: true };
    }

    return { finished: false, secondAdvanced };
  }

  finish(now = this.nowFn()): SessionResult {
    const elapsedSeconds =
      this.corpusConfig.mode === 'time'
        ? Math.min(this.corpusConfig.timeDuration, Math.max(0.01, this.getElapsedSeconds(now)))
        : Math.max(0.01, this.getElapsedSeconds(now));

    // Flush final partial bucket if > 0.25s past last full second
    if (
      elapsedSeconds - this.lastRecordedSecond >= 0.25 &&
      this.totalTypedCharacters > this.secondStartTypedChars
    ) {
      const dur = Math.max(0.25, elapsedSeconds - this.lastRecordedSecond);
      const deltaTyped = this.totalTypedCharacters - this.secondStartTypedChars;
      const liveCorrect = this.computeQuickCorrectCount();
      const deltaCorrect = Math.max(0, liveCorrect - this.secondStartCorrectChars);
      this.timeline.push({
        second: Math.round(elapsedSeconds * 10) / 10,
        wpm: Math.round((deltaCorrect / 5 / (dur / 60)) * 10) / 10,
        rawWpm: Math.round((deltaTyped / 5 / (dur / 60)) * 10) / 10,
        errors: this.secondErrorCount,
      });
    }

    const metrics = computeSessionMetrics({
      words: this.words,
      totalTypedCharacters: this.totalTypedCharacters,
      correctKeystrokes: this.correctKeystrokes,
      totalKeystrokes: this.totalKeystrokes,
      errorCount: this.errorCount,
      backspaceCount: this.backspaceCount,
      elapsedSeconds,
      timeline: this.timeline,
    });

    const result: SessionResult = {
      id: generateSessionId(),
      completedAt: Date.now(),
      mode: this.corpusConfig.mode,
      subMode: this.subMode,
      layout: this.layout,
      errorSemantics: this.errorSemantics,
      metrics,
      timeline: this.timeline.slice(),
      keystrokes: this.keystrokes.slice(),
      weakKeys: [],
      slowBigrams: [],
      isPersonalBest: false,
    };

    this.lastResult = result;
    this.phase = 'finished';
    this.emitPhase({ phase: 'finished', reason: 'finished', result });
    return result;
  }

  private computeQuickCorrectCount(): number {
    let correct = 0;
    for (let w = 0; w <= this.wordIndex && w < this.words.length; w++) {
      const word = this.words[w];
      if (!word) continue;
      let full = true;
      for (let c = 0; c < word.chars.length; c++) {
        const st = word.chars[c]?.state;
        if (st === 'correct' || st === 'corrected') correct += 1;
        else full = false;
      }
      if (word.extras.length > 0) full = false;
      if (word.hasTrailingSpace && word.submitted && word.spaceCorrect === true && full) {
        correct += 1;
      }
    }
    return correct;
  }

  private ensureTimeBuffer(): boolean {
    if (this.corpusConfig.mode !== 'time') return false;
    const remaining = this.words.length - this.wordIndex;
    if (remaining > 35) return false;
    const more = generateMoreWords(
      40,
      this.extraSeedCounter++,
      this.corpusConfig.includePunctuation,
      this.corpusConfig.includeNumbers,
    );
    const prevLast = this.words[this.words.length - 1];
    if (prevLast) prevLast.hasTrailingSpace = true;
    for (let i = 0; i < more.length; i++) {
      const w = more[i]!;
      this.words.push(makeWordEntry(w, i < more.length - 1));
    }
    return true;
  }

  handleKeyDown(input: EngineKeyDownInput): EngineTickResult {
    const startWall = this.nowFn();
    const now = input.now ?? startWall;
    const visualEvents: KeyVisualEvent[] = [];

    if (this.imeGuard.shouldIgnoreKeyDown(input)) {
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    // Visual key depression for modifiers (Shift/Ctrl/Alt/etc.) without grading
    const keyKind = classifyAudioKind(input.code, input.key);
    if (keyKind === 'modifier') {
      if (!input.repeat) {
        visualEvents.push({ type: 'down', code: input.code, correct: true, at: now });
      }
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    if (this.phase === 'finished') {
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    // Do not intercept OS/app shortcuts (Ctrl+K, Cmd+R, Alt+K, etc.) except Ctrl+Backspace
    const isCtrlBackspace =
      input.key === 'Backspace' && (input.ctrlKey === true || input.altKey === true);
    if ((input.ctrlKey || input.metaKey || input.altKey) && !isCtrlBackspace) {
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    // Resume if paused via any typing key
    if (this.phase === 'paused') {
      this.resume(now);
    }

    // Zen Freeform mode
    if (this.corpusConfig.mode === 'zen') {
      return this.handleZenKeyDown(input, now, startWall, visualEvents);
    }

    // Handle Backspace / Ctrl+Backspace
    if (input.key === 'Backspace') {
      return this.handleBackspace(input, now, startWall, isCtrlBackspace, visualEvents);
    }

    // Treat printable single chars and Space (ignore arrows, F-keys, Escape, Enter unless needed)
    if (input.key.length !== 1) {
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    // Start clock on first real typing stroke
    if (this.phase === 'idle') {
      this.phase = 'running';
      this.sessionStartMs = now;
      this.emitPhase({ phase: 'running', reason: 'started' });
    }

    const relDown = Math.max(0, now - this.sessionStartMs - this.pausedAccumMs);
    const interKeyMs = this.lastKeydownMs >= 0 ? Math.max(0, relDown - this.lastKeydownMs) : null;
    const flightMs = this.lastKeyupMs >= 0 ? Math.max(0, relDown - this.lastKeyupMs) : null;
    this.lastKeydownMs = relDown;

    const hand = getHandForCode(input.code, this.lastHand);
    if (hand) this.lastHand = hand;

    const word = this.words[this.wordIndex];
    if (!word) {
      return {
        handled: false,
        domDirty: false,
        caretDirty: false,
        metricsDirty: false,
        appendedWords: false,
        visualEvents,
        timingMs: this.nowFn() - startWall,
      };
    }

    const actual = input.key;
    const expected =
      this.charIndex < word.chars.length
        ? (word.chars[this.charIndex]?.expected ?? '')
        : word.hasTrailingSpace
          ? ' '
          : '';
    const isCorrect = expected !== '' && actual === expected;

    this.totalKeystrokes += 1;
    this.totalTypedCharacters += 1;

    const rec: KeystrokeRecord = {
      index: this.keystrokes.length,
      code: input.code,
      expected,
      actual,
      correct: isCorrect,
      keydownAt: relDown,
      keyupAt: null,
      dwellMs: null,
      flightMs,
      interKeyMs,
      isBackspace: false,
    };
    this.keystrokes.push(rec);
    this.activeKeydowns.set(input.code, rec.index);

    if (isCorrect) {
      this.correctKeystrokes += 1;
    } else {
      this.errorCount += 1;
      this.secondErrorCount += 1;
    }

    let domDirty = false;
    let caretDirty = false;
    let appendedWords = false;

    // Strict Correction mode: hold caret until expected char is typed
    if (this.errorSemantics === 'strict' && !isCorrect) {
      const targetHint = this.getTargetHint();
      visualEvents.push({
        type: 'error',
        code: input.code,
        correct: false,
        expectedCode: targetHint.code,
        at: now,
      });
      const elapsedProc = this.nowFn() - startWall;
      this.processedLatencies.push(elapsedProc);
      return {
        handled: true,
        domDirty: false,
        caretDirty: false,
        metricsDirty: true,
        appendedWords: false,
        visualEvents,
        audioEvent: { code: input.code, correct: false, kind: keyKind },
        timingMs: elapsedProc,
      };
    }

    // Space handling
    if (actual === ' ') {
      if (this.charIndex === 0 && word.chars[0]?.state === 'pending') {
        // Ignore accidental double-space at start of fresh word
        this.totalTypedCharacters -= 1;
        visualEvents.push({
          type: 'error',
          code: input.code,
          correct: false,
          expectedCode: this.getTargetHint().code,
          at: now,
        });
        domDirty = false;
      } else if (word.hasTrailingSpace) {
        word.submitted = true;
        word.spaceCorrect = this.charIndex === word.chars.length && word.extras.length === 0;
        this.wordIndex += 1;
        this.charIndex = 0;
        domDirty = true;
        caretDirty = true;
        appendedWords = this.ensureTimeBuffer();
      } else {
        // Last word completed via space isn't expected; treat as extra error char
        if (word.extras.length < MAX_EXTRA_CHARS_PER_WORD) {
          word.extras.push(actual);
          this.charIndex += 1;
          domDirty = true;
          caretDirty = true;
        }
      }
    } else if (this.charIndex < word.chars.length) {
      const ch = word.chars[this.charIndex]!;
      ch.typed = actual;
      if (actual === ch.expected) {
        ch.state = ch.wasWrong ? 'corrected' : 'correct';
      } else {
        ch.state = 'incorrect';
        ch.wasWrong = true;
      }
      this.charIndex += 1;
      domDirty = true;
      caretDirty = true;
    } else {
      // Past word end -> append extra character in Fluid mode
      if (word.extras.length < MAX_EXTRA_CHARS_PER_WORD) {
        word.extras.push(actual);
        this.charIndex += 1;
        domDirty = true;
        caretDirty = true;
      }
    }

    if (isCorrect) {
      visualEvents.push({ type: 'down', code: input.code, correct: true, at: now });
    } else {
      visualEvents.push({
        type: 'error',
        code: input.code,
        correct: false,
        expectedCode: resolveTargetKeyHint(expected, this.charLookup, this.lastHand).code,
        at: now,
      });
    }

    // Check completion on non-time fixed-length modes
    if (this.corpusConfig.mode !== 'time' && this.wordIndex === this.words.length - 1) {
      const lastWord = this.words[this.wordIndex];
      if (lastWord && this.charIndex === lastWord.chars.length) {
        this.finish(now);
      }
    }

    const elapsedProc = this.nowFn() - startWall;
    this.processedLatencies.push(elapsedProc);

    return {
      handled: true,
      domDirty,
      caretDirty,
      metricsDirty: true,
      appendedWords,
      visualEvents,
      audioEvent: { code: input.code, correct: isCorrect, kind: keyKind },
      timingMs: elapsedProc,
    };
  }

  private handleBackspace(
    input: EngineKeyDownInput,
    now: number,
    startWall: number,
    isCtrlBackspace: boolean,
    visualEvents: KeyVisualEvent[],
  ): EngineTickResult {
    this.backspaceCount += 1;
    let domDirty = false;
    let caretDirty = false;

    const word = this.words[this.wordIndex];
    if (word) {
      if (isCtrlBackspace) {
        if (this.charIndex > 0) {
          word.extras.length = 0;
          for (let i = 0; i < word.chars.length; i++) {
            const c = word.chars[i]!;
            c.typed = null;
            c.state = 'pending';
          }
          this.charIndex = 0;
          domDirty = true;
          caretDirty = true;
        } else if (this.wordIndex > 0) {
          const prev = this.words[this.wordIndex - 1]!;
          prev.submitted = false;
          prev.spaceCorrect = null;
          prev.extras.length = 0;
          for (let i = 0; i < prev.chars.length; i++) {
            const c = prev.chars[i]!;
            c.typed = null;
            c.state = 'pending';
          }
          this.wordIndex -= 1;
          this.charIndex = 0;
          domDirty = true;
          caretDirty = true;
        }
      } else if (this.charIndex > 0) {
        if (this.charIndex > word.chars.length && word.extras.length > 0) {
          word.extras.pop();
          this.charIndex -= 1;
        } else {
          this.charIndex -= 1;
          const ch = word.chars[this.charIndex];
          if (ch) {
            ch.typed = null;
            ch.state = 'pending';
          }
        }
        domDirty = true;
        caretDirty = true;
      } else if (this.wordIndex > 0) {
        const prev = this.words[this.wordIndex - 1]!;
        prev.submitted = false;
        prev.spaceCorrect = null;
        this.wordIndex -= 1;
        this.charIndex = prev.chars.length + prev.extras.length;
        domDirty = true;
        caretDirty = true;
      }
    }

    visualEvents.push({ type: 'down', code: input.code, correct: true, at: now });
    const elapsedProc = this.nowFn() - startWall;
    this.processedLatencies.push(elapsedProc);

    return {
      handled: true,
      domDirty,
      caretDirty,
      metricsDirty: true,
      appendedWords: false,
      visualEvents,
      audioEvent: { code: input.code, correct: true, kind: 'backspace' },
      timingMs: elapsedProc,
    };
  }

  private handleZenKeyDown(
    input: EngineKeyDownInput,
    now: number,
    startWall: number,
    visualEvents: KeyVisualEvent[],
  ): EngineTickResult {
    if (this.phase === 'idle') {
      this.phase = 'running';
      this.sessionStartMs = now;
      this.emitPhase({ phase: 'running', reason: 'started' });
    }

    if (input.key === 'Backspace') {
      this.backspaceCount += 1;
      if (this.zenText.length > 0) {
        this.zenText = this.zenText.slice(0, -1);
      }
      visualEvents.push({ type: 'down', code: input.code, correct: true, at: now });
      return {
        handled: true,
        domDirty: true,
        caretDirty: true,
        metricsDirty: true,
        appendedWords: false,
        visualEvents,
        audioEvent: { code: input.code, correct: true, kind: 'backspace' },
        timingMs: this.nowFn() - startWall,
      };
    }

    if (input.key === 'Enter' || input.key.length === 1) {
      const ch = input.key === 'Enter' ? '\n' : input.key;
      this.zenText += ch;
      this.totalTypedCharacters += 1;
      this.totalKeystrokes += 1;
      this.correctKeystrokes += 1;
      const relDown = Math.max(0, now - this.sessionStartMs - this.pausedAccumMs);
      const rec: KeystrokeRecord = {
        index: this.keystrokes.length,
        code: input.code,
        expected: ch,
        actual: ch,
        correct: true,
        keydownAt: relDown,
        keyupAt: null,
        dwellMs: null,
        flightMs: this.lastKeyupMs >= 0 ? Math.max(0, relDown - this.lastKeyupMs) : null,
        interKeyMs: this.lastKeydownMs >= 0 ? Math.max(0, relDown - this.lastKeydownMs) : null,
        isBackspace: false,
      };
      this.lastKeydownMs = relDown;
      this.keystrokes.push(rec);
      this.activeKeydowns.set(input.code, rec.index);
      visualEvents.push({ type: 'down', code: input.code, correct: true, at: now });
      return {
        handled: true,
        domDirty: true,
        caretDirty: true,
        metricsDirty: true,
        appendedWords: false,
        visualEvents,
        audioEvent: {
          code: input.code,
          correct: true,
          kind: classifyAudioKind(input.code, input.key),
        },
        timingMs: this.nowFn() - startWall,
      };
    }

    return {
      handled: false,
      domDirty: false,
      caretDirty: false,
      metricsDirty: false,
      appendedWords: false,
      visualEvents,
      timingMs: this.nowFn() - startWall,
    };
  }

  handleKeyUp(input: EngineKeyUpInput): { visualEvent: KeyVisualEvent; releaseAudio: boolean } {
    const now = input.now ?? this.nowFn();
    const relUp =
      this.phase === 'running' || this.phase === 'paused'
        ? Math.max(0, now - this.sessionStartMs - this.pausedAccumMs)
        : -1;

    const idx = this.activeKeydowns.get(input.code);
    if (idx !== undefined && relUp >= 0) {
      const rec = this.keystrokes[idx];
      if (rec) {
        rec.keyupAt = relUp;
        rec.dwellMs = Math.max(0, relUp - rec.keydownAt);
      }
      this.activeKeydowns.delete(input.code);
      this.lastKeyupMs = relUp;
    }

    return {
      visualEvent: { type: 'up', code: input.code, at: now },
      releaseAudio: idx !== undefined,
    };
  }
}
