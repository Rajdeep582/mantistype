import { SOUND_PROFILE_LIST } from '../audio/profiles.ts';
import { LAYOUT_LABELS } from '../engine/layout.ts';
import type {
  AppSettings,
  CaretPreset,
  CaretStyle,
  ErrorSemantics,
  FingerPaletteMode,
  FontSizePreset,
  HandStyle,
  KeyboardGeometry,
  LayoutId,
  LiveStatsVisibility,
  OverlayMode,
  RestartBehavior,
  ThemeId,
} from '../types.ts';
import { CloseIcon } from './Icons.tsx';

interface SettingsSheetProps {
  settings: AppSettings;
  statusMessage: string | null;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: () => void;
  onResetStats: () => void;
}

const THEMES: readonly { id: ThemeId; label: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Obsidian', swatch: '#0c0f12' },
  { id: 'paper', label: 'Paper', swatch: '#f5f4ef' },
  { id: 'graphite', label: 'Graphite', swatch: '#181a1e' },
  { id: 'matcha', label: 'Matcha', swatch: '#eef2eb' },
  { id: 'nordic-mist', label: 'Nordic Mist', swatch: '#121820' },
  { id: 'amber-terminal', label: 'Amber', swatch: '#110f0c' },
];

const LAYOUTS: readonly LayoutId[] = [
  'qwerty',
  'colemak',
  'colemak-dh',
  'dvorak',
  'azerty',
  'qwertz',
];

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <div
        className="flex flex-wrap gap-1 p-1 rounded-lg border"
        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className="px-2.5 py-1 rounded-md text-[12px] cursor-pointer transition-colors"
              style={{
                background: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text-dim)',
                fontWeight: active ? 600 : 400,
              }}
              aria-pressed={active}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13px]" style={{ color: 'var(--text)' }}>
          {label}
        </div>
        {description && (
          <div className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
            {description}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full border cursor-pointer transition-colors"
        style={{
          background: checked ? 'var(--accent)' : 'var(--bg)',
          borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <span
          className="absolute top-0.5 h-4.5 w-4.5 rounded-full transition-transform"
          style={{
            left: '2px',
            background: checked ? 'var(--accent-ink)' : 'var(--text-dim)',
            transform: checked ? 'translateX(19px)' : 'translateX(0)',
          }}
        />
      </button>
    </div>
  );
}

export default function SettingsSheet({
  settings,
  statusMessage,
  onClose,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetStats,
}: SettingsSheetProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      style={{
        background: 'color-mix(in srgb, var(--bg) 52%, transparent)',
        backdropFilter: 'blur(4px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <aside className="kf-panel h-full w-full max-w-md rounded-none rounded-l-2xl border-r-0 flex flex-col overflow-hidden">
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="text-[15px] font-semibold tracking-tight">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-6">
          {/* Theme */}
          <section className="flex flex-col gap-3">
            <h3
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              Theme & Contrast
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t.id })}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[12px] cursor-pointer transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      background: active ? 'var(--accent-soft)' : 'var(--bg)',
                      color: active ? 'var(--text)' : 'var(--text-muted)',
                    }}
                    aria-pressed={active}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border shrink-0"
                      style={{ background: t.swatch, borderColor: 'var(--border-strong)' }}
                    />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <ToggleRow
              label="High Contrast"
              description="Strengthen text and border contrast"
              checked={settings.highContrast}
              onChange={(v) => onUpdateSettings({ highContrast: v })}
            />
          </section>

          {/* Keyboard & Hand Guide */}
          <section
            className="flex flex-col gap-3 pt-4 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              Keyboard & Hand Guide
            </h3>
            <SegmentedRow<OverlayMode>
              label="Overlay Mode (Alt+K)"
              value={settings.overlayMode}
              options={[
                { id: 'full', label: 'Full' },
                { id: 'keys', label: 'Keys' },
                { id: 'adaptive', label: 'Adaptive' },
                { id: 'hidden', label: 'Blind' },
              ]}
              onChange={(overlayMode) => onUpdateSettings({ overlayMode })}
            />
            <SegmentedRow<HandStyle>
              label="Hand Style"
              value={settings.handStyle}
              options={[
                { id: 'fingertips', label: 'Fingertips' },
                { id: 'silhouettes', label: 'Silhouettes' },
              ]}
              onChange={(handStyle) => onUpdateSettings({ handStyle })}
            />
            <SegmentedRow<FingerPaletteMode>
              label="Finger Palette"
              value={settings.fingerPalette}
              options={[
                { id: 'zone', label: 'Color-Zoned' },
                { id: 'mono', label: 'Monochrome' },
              ]}
              onChange={(fingerPalette) => onUpdateSettings({ fingerPalette })}
            />
            <ToggleRow
              label="Reach Arc"
              description="Hairline path from home key to target key"
              checked={settings.showReachArc}
              onChange={(showReachArc) => onUpdateSettings({ showReachArc })}
            />
            <SegmentedRow<LayoutId>
              label="Keymap Layout"
              value={settings.layout}
              options={LAYOUTS.map((l) => ({ id: l, label: LAYOUT_LABELS[l] }))}
              onChange={(layout) => onUpdateSettings({ layout })}
            />
            <SegmentedRow<KeyboardGeometry>
              label="Physical Geometry"
              value={settings.geometry}
              options={[
                { id: 'ansi', label: 'ANSI' },
                { id: 'iso', label: 'ISO' },
              ]}
              onChange={(geometry) => onUpdateSettings({ geometry })}
            />
            <ToggleRow
              label="Sync OS Layout Map"
              description="Progressive navigator.keyboard.getLayoutMap() legends"
              checked={settings.useSystemLayoutMap}
              onChange={(useSystemLayoutMap) => onUpdateSettings({ useSystemLayoutMap })}
            />
          </section>

          {/* Audio */}
          <section
            className="flex flex-col gap-3 pt-4 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              Procedural Switch Audio
            </h3>
            <SegmentedRow
              label="Switch Profile"
              value={settings.soundProfile}
              options={SOUND_PROFILE_LIST}
              onChange={(soundProfile) => onUpdateSettings({ soundProfile })}
            />
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span style={{ color: 'var(--text-muted)' }}>Volume</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
                  {Math.round(settings.soundVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundVolume}
                onChange={(e) => onUpdateSettings({ soundVolume: Number(e.target.value) })}
                className="w-full accent-[var(--accent)] cursor-pointer"
                aria-label="Master sound volume"
              />
            </div>
            <ToggleRow
              label="Muted Error Thud"
              checked={settings.soundErrorThud}
              onChange={(soundErrorThud) => onUpdateSettings({ soundErrorThud })}
            />
          </section>

          {/* Typing & Caret */}
          <section
            className="flex flex-col gap-3 pt-4 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              Typing & Caret
            </h3>
            <SegmentedRow<CaretStyle>
              label="Caret Style"
              value={settings.caretStyle}
              options={[
                { id: 'bar', label: 'Bar' },
                { id: 'block', label: 'Block' },
                { id: 'underline', label: 'Underline' },
              ]}
              onChange={(caretStyle) => onUpdateSettings({ caretStyle })}
            />
            <SegmentedRow<CaretPreset>
              label="Caret Spring"
              value={settings.caretPreset}
              options={[
                { id: 'fluid', label: 'Fluid' },
                { id: 'crisp', label: 'Crisp' },
                { id: 'instant', label: 'Instant' },
              ]}
              onChange={(caretPreset) => onUpdateSettings({ caretPreset })}
            />
            <SegmentedRow<FontSizePreset>
              label="Font Size"
              value={settings.fontSize}
              options={[
                { id: 'sm', label: 'SM' },
                { id: 'md', label: 'MD' },
                { id: 'lg', label: 'LG' },
                { id: 'xl', label: 'XL' },
              ]}
              onChange={(fontSize) => onUpdateSettings({ fontSize })}
            />
            <SegmentedRow<ErrorSemantics>
              label="Error Handling"
              value={settings.errorSemantics}
              options={[
                { id: 'fluid', label: 'Fluid' },
                { id: 'strict', label: 'Strict Correction' },
              ]}
              onChange={(errorSemantics) => onUpdateSettings({ errorSemantics })}
            />
            <SegmentedRow<RestartBehavior>
              label="Restart Shortcut"
              value={settings.restartBehavior}
              options={[
                { id: 'tab-enter', label: 'Tab → Enter' },
                { id: 'tab', label: 'Instant Tab' },
              ]}
              onChange={(restartBehavior) => onUpdateSettings({ restartBehavior })}
            />
            <SegmentedRow<LiveStatsVisibility>
              label="Live WPM / Acc"
              value={settings.liveStats}
              options={[
                { id: 'subtle', label: 'Subtle' },
                { id: 'visible', label: 'Visible' },
                { id: 'hidden', label: 'Hidden' },
              ]}
              onChange={(liveStats) => onUpdateSettings({ liveStats })}
            />
          </section>

          {/* Local Data & Backup */}
          <section
            className="flex flex-col gap-3 pt-4 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3
              className="text-[11px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              Local Data & Backup
            </h3>
            <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
              All history and bigram dynamics stay 100% offline in your browser IndexedDB.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="px-3 py-1.5 rounded-lg border text-[12.5px] cursor-pointer"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                }}
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={onImportBackup}
                className="px-3 py-1.5 rounded-lg border text-[12.5px] cursor-pointer"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                }}
              >
                Import JSON
              </button>
              <button
                type="button"
                onClick={onResetStats}
                className="px-3 py-1.5 rounded-lg border text-[12.5px] cursor-pointer"
                style={{ borderColor: 'var(--error-border, var(--error))', color: 'var(--error)' }}
              >
                Reset Stats
              </button>
            </div>
            {statusMessage && (
              <p className="text-[12px]" style={{ color: 'var(--accent)' }} role="status">
                {statusMessage}
              </p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
