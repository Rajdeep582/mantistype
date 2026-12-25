import {
  type AppSettings,
  DEFAULT_SETTINGS,
  type RollingKeyMatrix,
  type SessionResult,
} from '../types.ts';

export const SETTINGS_STORAGE_KEY = 'keyflow:settings:v1';

const THEME_SET = new Set([
  'obsidian',
  'paper',
  'graphite',
  'matcha',
  'nordic-mist',
  'amber-terminal',
]);
const LAYOUT_SET = new Set(['qwerty', 'colemak', 'colemak-dh', 'dvorak', 'azerty', 'qwertz']);
const GEO_SET = new Set(['ansi', 'iso']);
const OVERLAY_SET = new Set(['full', 'keys', 'adaptive', 'hidden']);
const HAND_STYLE_SET = new Set(['fingertips', 'silhouettes']);
const PALETTE_SET = new Set(['zone', 'mono']);
const CARET_STYLE_SET = new Set(['bar', 'block', 'underline']);
const CARET_PRESET_SET = new Set(['crisp', 'fluid', 'instant']);
const SOUND_SET = new Set(['thock', 'tactile', 'clicky', 'silent-cream', 'typewriter', 'off']);
const MODE_SET = new Set(['time', 'words', 'quotes', 'adaptive', 'code', 'zen', 'custom']);
const TIME_SET = new Set([15, 30, 60, 120]);
const WORD_SET = new Set([10, 25, 50, 100]);
const QUOTE_SET = new Set(['short', 'medium', 'long']);
const CODE_SET = new Set(['typescript', 'python', 'rust', 'bash']);
const ERROR_SET = new Set(['fluid', 'strict']);
const FONT_SET = new Set(['sm', 'md', 'lg', 'xl']);
const RESTART_SET = new Set(['tab-enter', 'tab']);
const LIVE_STATS_SET = new Set(['subtle', 'visible', 'hidden']);

/**
 * Fast synchronous sanitizer used before first paint so initial bundle never pays
 * schema-library parsing cost during hot boot.
 */
function sanitizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;
  return {
    schemaVersion: 1,
    theme: (THEME_SET.has(String(obj.theme))
      ? obj.theme
      : DEFAULT_SETTINGS.theme) as AppSettings['theme'],
    highContrast:
      typeof obj.highContrast === 'boolean' ? obj.highContrast : DEFAULT_SETTINGS.highContrast,
    layout: (LAYOUT_SET.has(String(obj.layout))
      ? obj.layout
      : DEFAULT_SETTINGS.layout) as AppSettings['layout'],
    geometry: (GEO_SET.has(String(obj.geometry))
      ? obj.geometry
      : DEFAULT_SETTINGS.geometry) as AppSettings['geometry'],
    useSystemLayoutMap:
      typeof obj.useSystemLayoutMap === 'boolean'
        ? obj.useSystemLayoutMap
        : DEFAULT_SETTINGS.useSystemLayoutMap,
    overlayMode: (OVERLAY_SET.has(String(obj.overlayMode))
      ? obj.overlayMode
      : DEFAULT_SETTINGS.overlayMode) as AppSettings['overlayMode'],
    handStyle: (HAND_STYLE_SET.has(String(obj.handStyle))
      ? obj.handStyle
      : DEFAULT_SETTINGS.handStyle) as AppSettings['handStyle'],
    fingerPalette: (PALETTE_SET.has(String(obj.fingerPalette))
      ? obj.fingerPalette
      : DEFAULT_SETTINGS.fingerPalette) as AppSettings['fingerPalette'],
    showReachArc:
      typeof obj.showReachArc === 'boolean' ? obj.showReachArc : DEFAULT_SETTINGS.showReachArc,
    caretStyle: (CARET_STYLE_SET.has(String(obj.caretStyle))
      ? obj.caretStyle
      : DEFAULT_SETTINGS.caretStyle) as AppSettings['caretStyle'],
    caretPreset: (CARET_PRESET_SET.has(String(obj.caretPreset))
      ? obj.caretPreset
      : DEFAULT_SETTINGS.caretPreset) as AppSettings['caretPreset'],
    soundProfile: (SOUND_SET.has(String(obj.soundProfile))
      ? obj.soundProfile
      : DEFAULT_SETTINGS.soundProfile) as AppSettings['soundProfile'],
    soundVolume:
      typeof obj.soundVolume === 'number' && Number.isFinite(obj.soundVolume)
        ? Math.min(1, Math.max(0, obj.soundVolume))
        : DEFAULT_SETTINGS.soundVolume,
    soundErrorThud:
      typeof obj.soundErrorThud === 'boolean'
        ? obj.soundErrorThud
        : DEFAULT_SETTINGS.soundErrorThud,
    mode: (MODE_SET.has(String(obj.mode))
      ? obj.mode
      : DEFAULT_SETTINGS.mode) as AppSettings['mode'],
    timeDuration: (TIME_SET.has(Number(obj.timeDuration))
      ? Number(obj.timeDuration)
      : DEFAULT_SETTINGS.timeDuration) as AppSettings['timeDuration'],
    wordCount: (WORD_SET.has(Number(obj.wordCount))
      ? Number(obj.wordCount)
      : DEFAULT_SETTINGS.wordCount) as AppSettings['wordCount'],
    quoteLength: (QUOTE_SET.has(String(obj.quoteLength))
      ? obj.quoteLength
      : DEFAULT_SETTINGS.quoteLength) as AppSettings['quoteLength'],
    codeLanguage: (CODE_SET.has(String(obj.codeLanguage))
      ? obj.codeLanguage
      : DEFAULT_SETTINGS.codeLanguage) as AppSettings['codeLanguage'],
    includePunctuation:
      typeof obj.includePunctuation === 'boolean'
        ? obj.includePunctuation
        : DEFAULT_SETTINGS.includePunctuation,
    includeNumbers:
      typeof obj.includeNumbers === 'boolean'
        ? obj.includeNumbers
        : DEFAULT_SETTINGS.includeNumbers,
    errorSemantics: (ERROR_SET.has(String(obj.errorSemantics))
      ? obj.errorSemantics
      : DEFAULT_SETTINGS.errorSemantics) as AppSettings['errorSemantics'],
    fontSize: (FONT_SET.has(String(obj.fontSize))
      ? obj.fontSize
      : DEFAULT_SETTINGS.fontSize) as AppSettings['fontSize'],
    restartBehavior: (RESTART_SET.has(String(obj.restartBehavior))
      ? obj.restartBehavior
      : DEFAULT_SETTINGS.restartBehavior) as AppSettings['restartBehavior'],
    liveStats: (LIVE_STATS_SET.has(String(obj.liveStats))
      ? obj.liveStats
      : DEFAULT_SETTINGS.liveStats) as AppSettings['liveStats'],
    customText:
      typeof obj.customText === 'string' && obj.customText.trim().length > 0
        ? obj.customText.slice(0, 8000)
        : DEFAULT_SETTINGS.customText,
  };
}

export function loadSettingsSync(): AppSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettingsSync(settings: AppSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore quota/privacy storage errors */
  }
}

const THEME_BG_COLORS: Readonly<Record<AppSettings['theme'], string>> = {
  obsidian: '#0c0f12',
  paper: '#f5f4ef',
  graphite: '#181a1e',
  matcha: '#eef2eb',
  'nordic-mist': '#121820',
  'amber-terminal': '#110f0c',
};

export function applyThemeAttributes(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.contrast = settings.highContrast ? 'high' : 'normal';
  root.dataset.fingerPalette = settings.fingerPalette;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_BG_COLORS[settings.theme]);
  }
}

export interface BackupPayload {
  app: 'keyflow';
  schemaVersion: 1;
  exportedAt: number;
  settings: AppSettings;
  sessions: SessionResult[];
  matrix: RollingKeyMatrix;
}

/**
 * Lazy-loaded Zod schema validation for JSON backup export/import.
 * Rejects malformed or corrupted backup payloads strictly with clear error messages,
 * while keeping Zod completely out of the initial boot bundle!
 */
export async function parseAndValidateBackupJson(jsonText: string): Promise<BackupPayload> {
  const { z } = await import('zod');

  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  const keyStatsSchema = z.object({
    hits: z.number().finite().nonnegative(),
    errors: z.number().finite().nonnegative(),
    totalLatencyMs: z.number().finite().nonnegative(),
    latencyCount: z.number().finite().nonnegative(),
    totalDwellMs: z.number().finite().nonnegative(),
    dwellCount: z.number().finite().nonnegative(),
  });

  const pairStatsSchema = z.object({
    hits: z.number().finite().nonnegative(),
    errors: z.number().finite().nonnegative(),
    totalLatencyMs: z.number().finite().nonnegative(),
    latencyCount: z.number().finite().nonnegative(),
  });

  const settingsSchema = z.object({
    schemaVersion: z.literal(1),
    theme: z.enum(['obsidian', 'paper', 'graphite', 'matcha', 'nordic-mist', 'amber-terminal']),
    highContrast: z.boolean(),
    layout: z.enum(['qwerty', 'colemak', 'colemak-dh', 'dvorak', 'azerty', 'qwertz']),
    geometry: z.enum(['ansi', 'iso']),
    useSystemLayoutMap: z.boolean(),
    overlayMode: z.enum(['full', 'keys', 'adaptive', 'hidden']),
    handStyle: z.enum(['fingertips', 'silhouettes']),
    fingerPalette: z.enum(['zone', 'mono']),
    showReachArc: z.boolean(),
    caretStyle: z.enum(['bar', 'block', 'underline']),
    caretPreset: z.enum(['crisp', 'fluid', 'instant']),
    soundProfile: z.enum(['thock', 'tactile', 'clicky', 'silent-cream', 'typewriter', 'off']),
    soundVolume: z.number().finite().min(0).max(1),
    soundErrorThud: z.boolean(),
    mode: z.enum(['time', 'words', 'quotes', 'adaptive', 'code', 'zen', 'custom']),
    timeDuration: z.union([z.literal(15), z.literal(30), z.literal(60), z.literal(120)]),
    wordCount: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
    quoteLength: z.enum(['short', 'medium', 'long']),
    codeLanguage: z.enum(['typescript', 'python', 'rust', 'bash']),
    includePunctuation: z.boolean(),
    includeNumbers: z.boolean(),
    errorSemantics: z.enum(['fluid', 'strict']),
    fontSize: z.enum(['sm', 'md', 'lg', 'xl']),
    restartBehavior: z.enum(['tab-enter', 'tab']),
    liveStats: z.enum(['subtle', 'visible', 'hidden']),
    customText: z.string().max(8000),
  });

  const sessionMetricsSchema = z.object({
    netWpm: z.number().finite().nonnegative(),
    rawWpm: z.number().finite().nonnegative(),
    accuracy: z.number().finite().min(0).max(100),
    consistency: z.number().finite().min(0).max(100),
    elapsedSeconds: z.number().finite().nonnegative(),
    correctCharacters: z.number().finite().nonnegative(),
    totalTypedCharacters: z.number().finite().nonnegative(),
    correctKeystrokes: z.number().finite().nonnegative(),
    totalKeystrokes: z.number().finite().nonnegative(),
    errorCount: z.number().finite().nonnegative(),
    backspaceCount: z.number().finite().nonnegative(),
  });

  const sessionSchema = z.object({
    id: z.string().min(1),
    completedAt: z.number().finite().positive(),
    mode: z.enum(['time', 'words', 'quotes', 'adaptive', 'code', 'zen', 'custom']),
    subMode: z.string(),
    layout: z.enum(['qwerty', 'colemak', 'colemak-dh', 'dvorak', 'azerty', 'qwertz']),
    errorSemantics: z.enum(['fluid', 'strict']),
    metrics: sessionMetricsSchema,
    timeline: z.array(
      z.object({
        second: z.number().finite().nonnegative(),
        wpm: z.number().finite().nonnegative(),
        rawWpm: z.number().finite().nonnegative(),
        errors: z.number().finite().nonnegative(),
      }),
    ),
    keystrokes: z.array(
      z.object({
        index: z.number().int().nonnegative(),
        code: z.string(),
        expected: z.string(),
        actual: z.string(),
        correct: z.boolean(),
        keydownAt: z.number().finite().nonnegative(),
        keyupAt: z.number().finite().nullable(),
        dwellMs: z.number().finite().nonnegative().nullable(),
        flightMs: z.number().finite().nonnegative().nullable(),
        interKeyMs: z.number().finite().nonnegative().nullable(),
        isBackspace: z.boolean(),
      }),
    ),
    weakKeys: z.array(
      z.object({
        key: z.string(),
        hits: z.number().finite().nonnegative(),
        errors: z.number().finite().nonnegative(),
        errorRate: z.number().finite().min(0).max(1),
        avgLatencyMs: z.number().finite().nonnegative(),
        avgDwellMs: z.number().finite().nonnegative(),
      }),
    ),
    slowBigrams: z.array(
      z.object({
        bigram: z.string(),
        hits: z.number().finite().nonnegative(),
        errors: z.number().finite().nonnegative(),
        avgLatencyMs: z.number().finite().nonnegative(),
      }),
    ),
    isPersonalBest: z.boolean(),
  });

  const backupSchema = z.object({
    app: z.literal('keyflow'),
    schemaVersion: z.literal(1),
    exportedAt: z.number().finite().positive(),
    settings: settingsSchema,
    sessions: z.array(sessionSchema),
    matrix: z.object({
      keys: z.record(z.string(), keyStatsSchema),
      bigrams: z.record(z.string(), pairStatsSchema),
      trigrams: z.record(z.string(), pairStatsSchema),
      personalBests: z.record(
        z.string(),
        z.object({
          wpm: z.number().finite().nonnegative(),
          accuracy: z.number().finite().min(0).max(100),
          sessionId: z.string(),
          at: z.number().finite().positive(),
        }),
      ),
    }),
  });

  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `Invalid backup schema${firstIssue ? ` at "${firstIssue.path.join('.')}" (${firstIssue.message})` : ''}.`,
    );
  }
  return parsed.data;
}
