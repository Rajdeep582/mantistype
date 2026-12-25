import { useEffect, useMemo, useRef, useState } from 'react';
import { SOUND_PROFILE_LIST } from '../audio/profiles.ts';
import { LAYOUT_LABELS } from '../engine/layout.ts';
import type {
  AppSettings,
  CaretPreset,
  CaretStyle,
  CodeLanguage,
  ErrorSemantics,
  FontSizePreset,
  KeyboardGeometry,
  LayoutId,
  OverlayMode,
  QuoteLength,
  ThemeId,
  TimeDuration,
  WordCount,
} from '../types.ts';
import { SearchIcon } from './Icons.tsx';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  keywords?: string;
  active?: boolean;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenCustom: () => void;
  onToggleFullscreen: () => void;
  onExportBackup: () => void;
  onImportBackup: () => void;
  onResetStats: () => void;
}

const THEMES: readonly { id: ThemeId; label: string }[] = [
  { id: 'obsidian', label: 'Obsidian (Dark)' },
  { id: 'paper', label: 'Paper (Light)' },
  { id: 'graphite', label: 'Graphite (Studio Dark)' },
  { id: 'matcha', label: 'Matcha (Botanical Light)' },
  { id: 'nordic-mist', label: 'Nordic Mist (Polar Dark)' },
  { id: 'amber-terminal', label: 'Amber Terminal (Phosphor Dark)' },
];

const LAYOUTS: readonly LayoutId[] = [
  'qwerty',
  'colemak',
  'colemak-dh',
  'dvorak',
  'azerty',
  'qwertz',
];

function fuzzyScore(item: CommandItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const hay = `${item.group} ${item.label} ${item.keywords ?? ''}`.toLowerCase();
  if (hay.includes(q)) return 100 - hay.indexOf(q);
  // Ordered subsequence check
  let hi = 0;
  let score = 0;
  let consecutive = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi]!;
    const found = hay.indexOf(ch, hi);
    if (found === -1) return 0;
    if (found === hi) {
      consecutive += 1;
      score += 6 + consecutive * 2;
    } else {
      consecutive = 0;
      score += 2;
    }
    hi = found + 1;
  }
  return score;
}

export default function CommandPalette({
  settings,
  onClose,
  onUpdateSettings,
  onRestart,
  onOpenSettings,
  onOpenCustom,
  onToggleFullscreen,
  onExportBackup,
  onImportBackup,
  onResetStats,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: 'act-restart',
        group: 'Actions',
        label: 'Restart Session',
        keywords: 'reset new fresh',
        shortcut: 'Tab+⏎',
        run: onRestart,
      },
      {
        id: 'act-settings',
        group: 'Actions',
        label: 'Open Settings Drawer',
        keywords: 'preferences options',
        run: onOpenSettings,
      },
      {
        id: 'act-custom',
        group: 'Actions',
        label: 'Paste Custom Text',
        keywords: 'snippet import text',
        run: onOpenCustom,
      },
      {
        id: 'act-fullscreen',
        group: 'Actions',
        label: 'Toggle Fullscreen Focus Mode',
        keywords: 'zen lock keyboard',
        run: onToggleFullscreen,
      },

      // Practice Modes
      ...([15, 30, 60, 120] as TimeDuration[]).map((t) => ({
        id: `mode-time-${t}`,
        group: 'Mode',
        label: `Time: ${t} seconds`,
        keywords: 'timer countdown',
        active: settings.mode === 'time' && settings.timeDuration === t,
        run: () => onUpdateSettings({ mode: 'time', timeDuration: t }),
      })),
      ...([10, 25, 50, 100] as WordCount[]).map((w) => ({
        id: `mode-words-${w}`,
        group: 'Mode',
        label: `Words: ${w}`,
        keywords: 'count',
        active: settings.mode === 'words' && settings.wordCount === w,
        run: () => onUpdateSettings({ mode: 'words', wordCount: w }),
      })),
      ...(['short', 'medium', 'long'] as QuoteLength[]).map((q) => ({
        id: `mode-quote-${q}`,
        group: 'Mode',
        label: `Quotes: ${q}`,
        keywords: 'prose sentences',
        active: settings.mode === 'quotes' && settings.quoteLength === q,
        run: () => onUpdateSettings({ mode: 'quotes', quoteLength: q }),
      })),
      {
        id: 'mode-adaptive',
        group: 'Mode',
        label: 'Adaptive: Weak Keys & Bigrams',
        keywords: 'drill smart practice slow error',
        active: settings.mode === 'adaptive',
        run: () => onUpdateSettings({ mode: 'adaptive' }),
      },
      ...(['typescript', 'python', 'rust', 'bash'] as CodeLanguage[]).map((lang) => ({
        id: `mode-code-${lang}`,
        group: 'Mode',
        label: `Code Syntax: ${lang}`,
        keywords: 'programming snippet brackets',
        active: settings.mode === 'code' && settings.codeLanguage === lang,
        run: () => onUpdateSettings({ mode: 'code', codeLanguage: lang }),
      })),
      {
        id: 'mode-zen',
        group: 'Mode',
        label: 'Zen / Freeform',
        keywords: 'untimed free write',
        active: settings.mode === 'zen',
        run: () => onUpdateSettings({ mode: 'zen' }),
      },

      // Themes
      ...THEMES.map((t) => ({
        id: `theme-${t.id}`,
        group: 'Theme',
        label: t.label,
        keywords: 'color palette dark light',
        active: settings.theme === t.id,
        run: () => onUpdateSettings({ theme: t.id }),
      })),
      {
        id: 'contrast-toggle',
        group: 'Theme',
        label: `High Contrast: ${settings.highContrast ? 'On' : 'Off'}`,
        keywords: 'accessibility wcag',
        active: settings.highContrast,
        run: () => onUpdateSettings({ highContrast: !settings.highContrast }),
      },

      // Keyboard Layouts & Geometry
      ...LAYOUTS.map((l) => ({
        id: `layout-${l}`,
        group: 'Layout',
        label: `Layout: ${LAYOUT_LABELS[l]}`,
        keywords: 'keymap',
        active: settings.layout === l,
        run: () => onUpdateSettings({ layout: l }),
      })),
      ...(['ansi', 'iso'] as KeyboardGeometry[]).map((g) => ({
        id: `geo-${g}`,
        group: 'Layout',
        label: `Geometry: ${g.toUpperCase()}`,
        keywords: 'enter shape physical',
        active: settings.geometry === g,
        run: () => onUpdateSettings({ geometry: g }),
      })),

      // Keyboard & Hand Overlay
      ...(
        [
          { id: 'full', label: 'Overlay: Full (Keys + Hand Guide)' },
          { id: 'keys', label: 'Overlay: Keys Only' },
          { id: 'adaptive', label: 'Overlay: Adaptive (Show on Error/Pause)' },
          { id: 'hidden', label: 'Overlay: Hidden (Blind Mode)' },
        ] as Array<{ id: OverlayMode; label: string }>
      ).map((o) => ({
        id: `overlay-${o.id}`,
        group: 'Guide',
        label: o.label,
        keywords: 'keyboard hand finger blind',
        active: settings.overlayMode === o.id,
        shortcut: o.id === 'full' ? 'Alt+K' : undefined,
        run: () => onUpdateSettings({ overlayMode: o.id }),
      })),
      {
        id: 'hand-style-fingertips',
        group: 'Guide',
        label: 'Hand Style: Minimal Fingertips',
        active: settings.handStyle === 'fingertips',
        run: () => onUpdateSettings({ handStyle: 'fingertips' }),
      },
      {
        id: 'hand-style-silhouettes',
        group: 'Guide',
        label: 'Hand Style: Translucent Silhouettes',
        active: settings.handStyle === 'silhouettes',
        run: () => onUpdateSettings({ handStyle: 'silhouettes' }),
      },
      {
        id: 'palette-zone',
        group: 'Guide',
        label: 'Finger Palette: Color-Zoned',
        active: settings.fingerPalette === 'zone',
        run: () => onUpdateSettings({ fingerPalette: 'zone' }),
      },
      {
        id: 'palette-mono',
        group: 'Guide',
        label: 'Finger Palette: Monochrome',
        active: settings.fingerPalette === 'mono',
        run: () => onUpdateSettings({ fingerPalette: 'mono' }),
      },
      {
        id: 'reach-arc',
        group: 'Guide',
        label: `Reach Arc: ${settings.showReachArc ? 'On' : 'Off'}`,
        active: settings.showReachArc,
        run: () => onUpdateSettings({ showReachArc: !settings.showReachArc }),
      },

      // Switch Sound Profiles
      ...SOUND_PROFILE_LIST.map((s) => ({
        id: `sound-${s.id}`,
        group: 'Audio',
        label: `Switch Sound: ${s.label}`,
        keywords: 'audio mechanical click mute',
        active: settings.soundProfile === s.id,
        run: () => onUpdateSettings({ soundProfile: s.id }),
      })),

      // Caret & Typography
      ...(['bar', 'block', 'underline'] as CaretStyle[]).map((c) => ({
        id: `caret-${c}`,
        group: 'Caret',
        label: `Caret Style: ${c}`,
        keywords: 'cursor',
        active: settings.caretStyle === c,
        run: () => onUpdateSettings({ caretStyle: c }),
      })),
      ...(['fluid', 'crisp', 'instant'] as CaretPreset[]).map((p) => ({
        id: `caret-preset-${p}`,
        group: 'Caret',
        label: `Caret Motion: ${p}`,
        keywords: 'spring smooth',
        active: settings.caretPreset === p,
        run: () => onUpdateSettings({ caretPreset: p }),
      })),
      ...(['sm', 'md', 'lg', 'xl'] as FontSizePreset[]).map((f) => ({
        id: `font-${f}`,
        group: 'Typography',
        label: `Font Size: ${f.toUpperCase()}`,
        keywords: 'scale text size',
        active: settings.fontSize === f,
        run: () => onUpdateSettings({ fontSize: f }),
      })),
      ...(['fluid', 'strict'] as ErrorSemantics[]).map((e) => ({
        id: `error-${e}`,
        group: 'Behavior',
        label: `Error Handling: ${e === 'fluid' ? 'Fluid (Continue)' : 'Strict (Hold Caret)'}`,
        keywords: 'mistake stop backspace',
        active: settings.errorSemantics === e,
        run: () => onUpdateSettings({ errorSemantics: e }),
      })),
      {
        id: 'punct-toggle',
        group: 'Behavior',
        label: `Punctuation: ${settings.includePunctuation ? 'On' : 'Off'}`,
        active: settings.includePunctuation,
        run: () => onUpdateSettings({ includePunctuation: !settings.includePunctuation }),
      },
      {
        id: 'num-toggle',
        group: 'Behavior',
        label: `Numbers: ${settings.includeNumbers ? 'On' : 'Off'}`,
        active: settings.includeNumbers,
        run: () => onUpdateSettings({ includeNumbers: !settings.includeNumbers }),
      },

      // Data Management
      {
        id: 'data-export',
        group: 'Data',
        label: 'Export Backup JSON',
        keywords: 'save download history',
        run: onExportBackup,
      },
      {
        id: 'data-import',
        group: 'Data',
        label: 'Import Backup JSON',
        keywords: 'restore upload',
        run: onImportBackup,
      },
      {
        id: 'data-reset',
        group: 'Data',
        label: 'Reset All Local Stats',
        keywords: 'clear delete history',
        run: onResetStats,
      },
    ];
    return items;
  }, [
    settings,
    onRestart,
    onOpenSettings,
    onOpenCustom,
    onToggleFullscreen,
    onUpdateSettings,
    onExportBackup,
    onImportBackup,
    onResetStats,
  ]);

  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    return commands
      .map((item) => ({ item, score: fuzzyScore(item, query) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [commands, query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  const execute = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="kf-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIdx((i) => Math.max(0, i - 1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          execute(filtered[activeIdx]);
        }
      }}
    >
      <div className="kf-panel w-full max-w-xl overflow-hidden flex flex-col max-h-[76vh]">
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <SearchIcon style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Type a command, theme, layout, sound, or mode…"
            className="w-full bg-transparent text-[14px] outline-none kf-palette-input"
            style={{ color: 'var(--text)', fontFamily: 'var(--font-sans)' }}
            aria-label="Search commands"
          />
          <span className="kf-kbd">esc</span>
        </div>

        <div ref={listRef} className="overflow-y-auto py-2" role="listbox">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm" style={{ color: 'var(--text-dim)' }}>
              No matching commands
            </p>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  data-idx={idx}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => execute(item)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-[13.5px] cursor-pointer transition-colors"
                  style={{
                    background: selected ? 'var(--accent-soft)' : 'transparent',
                    color: selected ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="text-[11px] uppercase tracking-wider shrink-0 w-20"
                      style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
                    >
                      {item.group}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.active && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: 'var(--accent)' }}
                        title="Active"
                        aria-hidden="true"
                      />
                    )}
                    {item.shortcut && <span className="kf-kbd">{item.shortcut}</span>}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
