import { LAYOUT_LABELS } from '../engine/layout.ts';
import type {
  AppSettings,
  CodeLanguage,
  PracticeMode,
  QuoteLength,
  TimeDuration,
  WordCount,
} from '../types.ts';
import { CommandIcon, KeyboardIcon, MaximizeIcon, SlidersIcon, VolumeIcon } from './Icons.tsx';

interface TopChromeProps {
  settings: AppSettings;
  onChangeMode: (mode: PracticeMode) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCycleOverlay: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onOpenCustom: () => void;
  onToggleFullscreen: () => void;
}

const MODES: readonly { id: PracticeMode; label: string }[] = [
  { id: 'time', label: 'time' },
  { id: 'words', label: 'words' },
  { id: 'quotes', label: 'quotes' },
  { id: 'adaptive', label: 'adaptive' },
  { id: 'code', label: 'code' },
  { id: 'zen', label: 'zen' },
  { id: 'custom', label: 'custom' },
];

const TIMES: readonly TimeDuration[] = [15, 30, 60, 120];
const WORDS: readonly WordCount[] = [10, 25, 50, 100];
const QUOTES: readonly QuoteLength[] = ['short', 'medium', 'long'];
const LANGS: readonly { id: CodeLanguage; label: string }[] = [
  { id: 'typescript', label: 'ts' },
  { id: 'python', label: 'py' },
  { id: 'rust', label: 'rs' },
  { id: 'bash', label: 'sh' },
];

export function TopChrome({
  settings,
  onChangeMode,
  onUpdateSettings,
  onCycleOverlay,
  onOpenPalette,
  onOpenSettings,
  onOpenCustom,
  onToggleFullscreen,
}: TopChromeProps) {
  return (
    <header className="kf-chrome kf-wco-drag flex flex-wrap items-center justify-between gap-3 py-1">
      {/* Minimal wordmark */}
      <div className="flex items-center gap-2.5 min-w-fit">
        <span
          className="inline-flex h-5 w-5 items-center justify-center rounded-md border"
          style={{ borderColor: 'var(--border-strong)', background: 'var(--surface)' }}
          aria-hidden="true"
        >
          <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent)' }} />
        </span>
        <span
          className="text-[15px] font-semibold tracking-[-0.02em]"
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--text)' }}
        >
          keyflow
        </span>
        <span
          className="hidden sm:inline text-[11px] font-medium px-1.5 py-0.5 rounded"
          style={{
            fontFamily: 'var(--font-mono)',
            color: 'var(--text-dim)',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          {LAYOUT_LABELS[settings.layout]}
        </span>
      </div>

      {/* Ultra-quiet centered mode pill */}
      <nav
        aria-label="Practice mode"
        className="flex items-center flex-wrap gap-0.5 rounded-xl px-2 py-1 border"
        style={{
          background: 'color-mix(in srgb, var(--surface) 80%, transparent)',
          borderColor: 'var(--border)',
          fontFamily: 'var(--font-mono)',
        }}
      >
        {MODES.map((m) => {
          const active = settings.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                if (m.id === 'custom') {
                  onOpenCustom();
                } else {
                  onChangeMode(m.id);
                }
              }}
              className="px-2 py-1 rounded-lg text-[11.5px] transition-colors cursor-pointer"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-dim)',
                background: active ? 'var(--accent-soft)' : 'transparent',
                fontWeight: active ? 600 : 400,
              }}
              aria-pressed={active}
            >
              {m.label}
            </button>
          );
        })}

        {(settings.mode === 'time' ||
          settings.mode === 'words' ||
          settings.mode === 'quotes' ||
          settings.mode === 'code') && (
          <span
            className="mx-1 h-3.5 w-px"
            style={{ background: 'var(--border-strong)' }}
            aria-hidden="true"
          />
        )}

        {settings.mode === 'time' &&
          TIMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onUpdateSettings({ timeDuration: t })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.timeDuration === t ? 'var(--text)' : 'var(--text-dim)',
                fontWeight: settings.timeDuration === t ? 600 : 400,
              }}
              aria-pressed={settings.timeDuration === t}
            >
              {t}
            </button>
          ))}

        {settings.mode === 'words' &&
          WORDS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onUpdateSettings({ wordCount: w })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.wordCount === w ? 'var(--text)' : 'var(--text-dim)',
                fontWeight: settings.wordCount === w ? 600 : 400,
              }}
              aria-pressed={settings.wordCount === w}
            >
              {w}
            </button>
          ))}

        {settings.mode === 'quotes' &&
          QUOTES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onUpdateSettings({ quoteLength: q })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.quoteLength === q ? 'var(--text)' : 'var(--text-dim)',
                fontWeight: settings.quoteLength === q ? 600 : 400,
              }}
              aria-pressed={settings.quoteLength === q}
            >
              {q}
            </button>
          ))}

        {settings.mode === 'code' &&
          LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onUpdateSettings({ codeLanguage: l.id })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.codeLanguage === l.id ? 'var(--text)' : 'var(--text-dim)',
                fontWeight: settings.codeLanguage === l.id ? 600 : 400,
              }}
              aria-pressed={settings.codeLanguage === l.id}
            >
              {l.label}
            </button>
          ))}

        {(settings.mode === 'time' || settings.mode === 'words') && (
          <>
            <span
              className="mx-1 h-3.5 w-px"
              style={{ background: 'var(--border-strong)' }}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ includePunctuation: !settings.includePunctuation })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.includePunctuation ? 'var(--accent)' : 'var(--text-dim)',
              }}
              title="Toggle punctuation"
              aria-pressed={settings.includePunctuation}
            >
              @
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ includeNumbers: !settings.includeNumbers })}
              className="min-w-6 min-h-6 px-1.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors"
              style={{
                color: settings.includeNumbers ? 'var(--accent)' : 'var(--text-dim)',
              }}
              title="Toggle numbers"
              aria-pressed={settings.includeNumbers}
            >
              #
            </button>
          </>
        )}
      </nav>

      {/* Quiet icon actions */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onCycleOverlay}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{ color: 'var(--text-muted)' }}
          title={`Keyboard overlay: ${settings.overlayMode} (Alt+K)`}
          aria-label={`Cycle keyboard overlay mode (current: ${settings.overlayMode})`}
        >
          <KeyboardIcon />
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateSettings({
              soundProfile: settings.soundProfile === 'off' ? 'thock' : 'off',
            })
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{
            color: settings.soundProfile === 'off' ? 'var(--text-dim)' : 'var(--text-muted)',
          }}
          title={
            settings.soundProfile === 'off'
              ? 'Unmute switches'
              : `Mute switches (${settings.soundProfile})`
          }
          aria-label={
            settings.soundProfile === 'off' ? 'Enable mechanical sound' : 'Mute mechanical sound'
          }
        >
          <VolumeIcon muted={settings.soundProfile === 'off'} />
        </button>
        <button
          type="button"
          onClick={onOpenPalette}
          className="inline-flex h-8 items-center gap-1 px-2 rounded-lg cursor-pointer transition-colors"
          style={{ color: 'var(--text-muted)' }}
          title="Command palette (Ctrl+K or Esc)"
          aria-label="Open command palette"
        >
          <CommandIcon />
          <span
            className="hidden md:inline text-[11px]"
            style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}
          >
            K
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{ color: 'var(--text-muted)' }}
          title="Toggle fullscreen focus mode"
          aria-label="Toggle fullscreen focus mode"
        >
          <MaximizeIcon />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{ color: 'var(--text-muted)' }}
          title="Settings"
          aria-label="Open settings"
        >
          <SlidersIcon />
        </button>
      </div>
    </header>
  );
}
