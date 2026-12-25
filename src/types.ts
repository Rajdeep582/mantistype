export type ThemeId =
  'obsidian' | 'paper' | 'graphite' | 'matcha' | 'nordic-mist' | 'amber-terminal';

export type LayoutId = 'qwerty' | 'colemak' | 'colemak-dh' | 'dvorak' | 'azerty' | 'qwertz';

export type KeyboardGeometry = 'ansi' | 'iso';

export type OverlayMode = 'full' | 'keys' | 'adaptive' | 'hidden';

export type HandStyle = 'fingertips' | 'silhouettes';

export type FingerPaletteMode = 'zone' | 'mono';

export type CaretStyle = 'bar' | 'block' | 'underline';

export type CaretPreset = 'crisp' | 'fluid' | 'instant';

export type SoundProfileId = 'thock' | 'tactile' | 'clicky' | 'silent-cream' | 'typewriter' | 'off';

export type PracticeMode = 'time' | 'words' | 'quotes' | 'adaptive' | 'code' | 'zen' | 'custom';

export type TimeDuration = 15 | 30 | 60 | 120;

export type WordCount = 10 | 25 | 50 | 100;

export type QuoteLength = 'short' | 'medium' | 'long';

export type CodeLanguage = 'typescript' | 'python' | 'rust' | 'bash';

export type ErrorSemantics = 'fluid' | 'strict';

export type FontSizePreset = 'sm' | 'md' | 'lg' | 'xl';

export type RestartBehavior = 'tab-enter' | 'tab';

export type LiveStatsVisibility = 'subtle' | 'visible' | 'hidden';

export type SessionPhase = 'idle' | 'running' | 'paused' | 'finished';

export type HandSide = 'left' | 'right';

export type FingerId =
  | 'l-pinky'
  | 'l-ring'
  | 'l-middle'
  | 'l-index'
  | 'l-thumb'
  | 'r-thumb'
  | 'r-index'
  | 'r-middle'
  | 'r-ring'
  | 'r-pinky';

export interface AppSettings {
  schemaVersion: 1;
  theme: ThemeId;
  highContrast: boolean;
  layout: LayoutId;
  geometry: KeyboardGeometry;
  useSystemLayoutMap: boolean;
  overlayMode: OverlayMode;
  handStyle: HandStyle;
  fingerPalette: FingerPaletteMode;
  showReachArc: boolean;
  caretStyle: CaretStyle;
  caretPreset: CaretPreset;
  soundProfile: SoundProfileId;
  soundVolume: number; // 0..1
  soundErrorThud: boolean;
  mode: PracticeMode;
  timeDuration: TimeDuration;
  wordCount: WordCount;
  quoteLength: QuoteLength;
  codeLanguage: CodeLanguage;
  includePunctuation: boolean;
  includeNumbers: boolean;
  errorSemantics: ErrorSemantics;
  fontSize: FontSizePreset;
  restartBehavior: RestartBehavior;
  liveStats: LiveStatsVisibility;
  customText: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: 1,
  theme: 'obsidian',
  highContrast: false,
  layout: 'qwerty',
  geometry: 'ansi',
  useSystemLayoutMap: false,
  overlayMode: 'full',
  handStyle: 'fingertips',
  fingerPalette: 'zone',
  showReachArc: true,
  caretStyle: 'bar',
  caretPreset: 'fluid',
  soundProfile: 'thock',
  soundVolume: 0.55,
  soundErrorThud: true,
  mode: 'words',
  timeDuration: 30,
  wordCount: 25,
  quoteLength: 'medium',
  codeLanguage: 'typescript',
  includePunctuation: false,
  includeNumbers: false,
  errorSemantics: 'fluid',
  fontSize: 'md',
  restartBehavior: 'tab-enter',
  liveStats: 'subtle',
  customText: 'Quiet hands find natural speed through steady attention and clear rhythm.',
};

export interface KeystrokeRecord {
  index: number;
  code: string;
  expected: string;
  actual: string;
  correct: boolean;
  keydownAt: number; // ms relative to session start (performance.now())
  keyupAt: number | null;
  dwellMs: number | null;
  flightMs: number | null; // current keydown - prev keyup
  interKeyMs: number | null; // current keydown - prev keydown
  isBackspace: boolean;
}

export interface TimelineSample {
  second: number;
  wpm: number;
  rawWpm: number;
  errors: number;
}

export interface SessionMetrics {
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  elapsedSeconds: number;
  correctCharacters: number;
  totalTypedCharacters: number;
  correctKeystrokes: number;
  totalKeystrokes: number;
  errorCount: number;
  backspaceCount: number;
}

export interface SessionResult {
  id: string;
  completedAt: number;
  mode: PracticeMode;
  subMode: string;
  layout: LayoutId;
  errorSemantics: ErrorSemantics;
  metrics: SessionMetrics;
  timeline: TimelineSample[];
  keystrokes: KeystrokeRecord[];
  weakKeys: KeyStat[];
  slowBigrams: BigramStat[];
  isPersonalBest: boolean;
}

export interface KeyStat {
  key: string;
  hits: number;
  errors: number;
  errorRate: number;
  avgLatencyMs: number;
  avgDwellMs: number;
}

export interface BigramStat {
  bigram: string;
  hits: number;
  errors: number;
  avgLatencyMs: number;
}

export interface RollingKeyMatrix {
  keys: Record<
    string,
    {
      hits: number;
      errors: number;
      totalLatencyMs: number;
      latencyCount: number;
      totalDwellMs: number;
      dwellCount: number;
    }
  >;
  bigrams: Record<
    string,
    {
      hits: number;
      errors: number;
      totalLatencyMs: number;
      latencyCount: number;
    }
  >;
  trigrams: Record<
    string,
    {
      hits: number;
      errors: number;
      totalLatencyMs: number;
      latencyCount: number;
    }
  >;
  personalBests: Record<string, { wpm: number; accuracy: number; sessionId: string; at: number }>;
}

export interface CharState {
  expected: string;
  typed: string | null;
  state: 'pending' | 'correct' | 'incorrect' | 'corrected';
  wasWrong: boolean;
}

export interface WordEntry {
  target: string;
  chars: CharState[];
  extras: string[];
  hasTrailingSpace: boolean;
  submitted: boolean;
  spaceCorrect: boolean | null;
}

export interface TargetKeyHint {
  code: string | null;
  char: string;
  needsShift: boolean;
  shiftCode: 'ShiftLeft' | 'ShiftRight' | null;
  shiftFinger: FingerId | null;
  finger: FingerId | null;
  hand: HandSide | null;
}

export interface KeyVisualEvent {
  type: 'down' | 'up' | 'error' | 'reset';
  code: string;
  correct?: boolean;
  expectedCode?: string | null;
  at: number;
}

export interface EnginePhaseEvent {
  phase: SessionPhase;
  reason?: 'started' | 'paused' | 'resumed' | 'finished' | 'reset' | 'timer';
  result?: SessionResult;
}
