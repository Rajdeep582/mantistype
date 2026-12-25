import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { TopChrome } from './components/TopChrome.tsx';
import { UpdateToast } from './components/UpdateToast.tsx';
import { SessionController } from './engine/sessionController.ts';
import {
  applyThemeAttributes,
  loadSettingsSync,
  parseAndValidateBackupJson,
  saveSettingsSync,
} from './storage/settings.ts';
import type {
  AppSettings,
  OverlayMode,
  PracticeMode,
  RollingKeyMatrix,
  SessionPhase,
  SessionResult,
} from './types.ts';
import { createEmptyMatrix } from './workers/analyticsCore.ts';

const CommandPalette = lazy(() => import('./components/CommandPalette.tsx'));
const SettingsSheet = lazy(() => import('./components/SettingsSheet.tsx'));
const CustomTextModal = lazy(() => import('./components/CustomTextModal.tsx'));
const ResultsOverlay = lazy(() => import('./components/ResultsOverlay.tsx'));

interface KeyboardWithLock {
  lock?: (keyCodes?: string[]) => Promise<void>;
  unlock?: () => void;
}

function runViewTransition(cb: () => void): void {
  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    document.startViewTransition(cb);
    return;
  }
  cb();
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadSettingsSync();
    applyThemeAttributes(loaded);
    return loaded;
  });

  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [lastResult, setLastResult] = useState<SessionResult | null>(null);
  const [rollingMatrix, setRollingMatrix] = useState<RollingKeyMatrix>(createEmptyMatrix);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Benign render counter exposed for automated zero-render verification
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;
  const shellRef = useRef<HTMLElement>(null);
  const streamHostRef = useRef<HTMLDivElement>(null);
  const kbHostRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const primaryMetricRef = useRef<HTMLSpanElement>(null);
  const wpmMetricRef = useRef<HTMLSpanElement>(null);
  const accMetricRef = useRef<HTMLSpanElement>(null);
  const blurOverlayRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<SessionController | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Keep DOM attribute updated without causing extra renders
  useEffect(() => {
    if (shellRef.current) {
      shellRef.current.dataset.renderCount = String(renderCountRef.current);
    }
  });

  const updateSettings = useCallback((patch: Partial<AppSettings>, restartIfNeeded = false) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, ...patch };
      saveSettingsSync(next);
      applyThemeAttributes(next);
      controllerRef.current?.updateSettings(next, restartIfNeeded);
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const nav = navigator as Navigator & { keyboard?: KeyboardWithLock };
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        if (typeof nav.keyboard?.lock === 'function') {
          await nav.keyboard.lock(['Tab', 'AltLeft', 'AltRight']).catch(() => {
            /* graceful degrade */
          });
        }
        setIsFullscreen(true);
      } else {
        nav.keyboard?.unlock?.();
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      /* fullscreen blocked by browser/permissions */
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) {
        (navigator as Navigator & { keyboard?: KeyboardWithLock }).keyboard?.unlock?.();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Mount imperative SessionController once
  useEffect(() => {
    if (!streamHostRef.current || !kbHostRef.current || !inputRef.current) return;

    const controller = new SessionController({
      settings: settingsRef.current,
      streamHost: streamHostRef.current,
      kbHost: kbHostRef.current,
      inputEl: inputRef.current,
      domRefs: {
        primary: primaryMetricRef.current,
        wpm: wpmMetricRef.current,
        accuracy: accMetricRef.current,
        shell: shellRef.current,
        blurOverlay: blurOverlayRef.current,
      },
      callbacks: {
        onPhaseChange(event) {
          if (event.phase === 'finished') {
            runViewTransition(() => {
              setPhase('finished');
            });
          } else {
            setPhase(event.phase);
          }
        },
        onResultReady(result, matrix) {
          setLastResult(result);
          setRollingMatrix(matrix);
          setLiveAnnouncement(
            `Session complete. ${Math.round(result.metrics.netWpm)} words per minute, ${result.metrics.accuracy.toFixed(1)} percent accuracy, ${Math.round(result.metrics.consistency)} percent consistency.`,
          );
        },
        onOpenPalette() {
          setSettingsOpen(false);
          setCustomOpen(false);
          setPaletteOpen((open) => !open);
        },
        onOpenCustomModal() {
          setPaletteOpen(false);
          setSettingsOpen(false);
          setCustomOpen(true);
        },
        onCycleOverlay(nextMode: OverlayMode) {
          updateSettings({ overlayMode: nextMode });
        },
        onToggleFullscreen() {
          void toggleFullscreen();
        },
        onChromeReveal() {
          /* handled directly on DOM dataset */
        },
      },
    });

    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, [toggleFullscreen, updateSettings]);

  // Keep modal ownership synced with SessionController
  const anyModalOpen = paletteOpen || settingsOpen || customOpen || phase === 'finished';
  useEffect(() => {
    controllerRef.current?.setModalOpen(anyModalOpen);
  }, [anyModalOpen]);

  const handleRestart = useCallback(() => {
    runViewTransition(() => {
      setLastResult(null);
      setPhase('idle');
      controllerRef.current?.restart();
    });
  }, []);

  const handlePracticeWeakKeys = useCallback((weakKeys: string[], weakBigrams: string[]) => {
    runViewTransition(() => {
      setLastResult(null);
      setPhase('idle');
      setSettings((prev) => {
        const next: AppSettings = { ...prev, mode: 'adaptive' };
        saveSettingsSync(next);
        controllerRef.current?.updateSettings(next, false);
        controllerRef.current?.restart({ weakKeys, weakBigrams });
        return next;
      });
    });
  }, []);

  const handleExportBackup = useCallback(async () => {
    if (!controllerRef.current) return;
    try {
      const data = await controllerRef.current.exportBackupData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `keyflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Exported ${data.sessions.length} session(s).`);
    } catch {
      setStatusMessage('Failed to export backup.');
    }
  }, []);

  const handleImportFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const validated = await parseAndValidateBackupJson(text);
      saveSettingsSync(validated.settings);
      applyThemeAttributes(validated.settings);
      setSettings(validated.settings);
      await controllerRef.current?.importBackupData(validated.sessions, validated.matrix);
      setRollingMatrix(validated.matrix);
      controllerRef.current?.updateSettings(validated.settings, true);
      setStatusMessage(`Imported ${validated.sessions.length} session(s).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Invalid backup file.');
    }
  }, []);

  const handleResetStats = useCallback(async () => {
    await controllerRef.current?.resetAllStats();
    setRollingMatrix(createEmptyMatrix());
    setLastResult(null);
    setStatusMessage('Local stats cleared.');
  }, []);

  const handleCycleOverlay = useCallback(() => {
    const order: OverlayMode[] = ['full', 'keys', 'adaptive', 'hidden'];
    const next = order[(order.indexOf(settings.overlayMode) + 1) % order.length]!;
    updateSettings({ overlayMode: next });
  }, [settings.overlayMode, updateSettings]);

  const handleChangeMode = useCallback(
    (mode: PracticeMode) => {
      setLastResult(null);
      setPhase('idle');
      updateSettings({ mode }, true);
    },
    [updateSettings],
  );

  const showingResults = phase === 'finished' && lastResult !== null;

  return (
    <main
      ref={shellRef}
      className="kf-shell"
      data-typing={phase === 'running' ? 'true' : 'false'}
      data-chrome-revealed={phase === 'running' ? 'false' : 'true'}
      data-render-count={String(renderCountRef.current)}
    >
      {/* Hidden input dedicated to IME composition & native focus */}
      <input
        ref={inputRef}
        type="text"
        className="kf-hidden-input"
        aria-label="Typing input"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        tabIndex={-1}
      />

      {/* Hidden file input for JSON backup restore */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = '';
        }}
      />

      <TopChrome
        settings={settings}
        onChangeMode={handleChangeMode}
        onUpdateSettings={(patch) => updateSettings(patch)}
        onCycleOverlay={handleCycleOverlay}
        onOpenPalette={() => {
          setSettingsOpen(false);
          setCustomOpen(false);
          setPaletteOpen(true);
        }}
        onOpenSettings={() => {
          setPaletteOpen(false);
          setCustomOpen(false);
          setStatusMessage(null);
          setSettingsOpen(true);
        }}
        onOpenCustom={() => {
          setPaletteOpen(false);
          setSettingsOpen(false);
          setCustomOpen(true);
        }}
        onToggleFullscreen={() => void toggleFullscreen()}
      />

      {/* Active Two-Element Stage — always mounted to keep hot path intact */}
      <section className="kf-stage" aria-label="Typing stage">
        <div
          className="flex flex-col items-center justify-center w-full gap-5"
          style={{ display: showingResults ? 'none' : 'flex' }}
        >
          {/* Minimal live metrics updated directly via DOM refs (0 React renders per keystroke!) */}
          <div
            className="kf-live-metrics"
            aria-hidden="true"
            style={{ minHeight: '1.5rem', height: '1.5rem' }}
          >
            <span ref={primaryMetricRef} style={{ color: 'var(--accent)', fontWeight: 500 }} />
            <span
              ref={wpmMetricRef}
              style={{
                color: 'var(--text-muted)',
                opacity: settings.liveStats === 'visible' ? 0.92 : 0.45,
                fontSize: '0.85rem',
              }}
            />
            <span
              ref={accMetricRef}
              style={{
                color: 'var(--text-dim)',
                opacity: settings.liveStats === 'visible' ? 0.9 : 0.4,
                fontSize: '0.85rem',
              }}
            />
          </div>

          {/* Element 1: Calm Floating Text Stream + Spring Caret */}
          <div
            ref={streamHostRef}
            className="kf-stream-shell"
            onMouseDown={() => controllerRef.current?.focusInput()}
          >
            <button
              ref={blurOverlayRef}
              type="button"
              className="kf-blur-overlay"
              data-visible="false"
              onClick={() => controllerRef.current?.focusInput()}
            >
              Click or press any key to resume
            </button>
          </div>

          {/* Zen Finish Affordance (only during Zen running) */}
          {settings.mode === 'zen' && phase === 'running' && (
            <button
              type="button"
              onClick={() => controllerRef.current?.finishZen()}
              className="px-3 py-1 rounded-lg border text-[12px] cursor-pointer kf-chrome"
              style={{
                borderColor: 'var(--border-strong)',
                background: 'var(--surface)',
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              done (esc)
            </button>
          )}
        </div>

        {/* Element 2: Precision Miniature Live Keyboard + Abstract Hand Guide */}
        <div
          ref={kbHostRef}
          className="kf-kb-dock"
          data-hidden={settings.overlayMode === 'hidden' ? 'true' : 'false'}
          style={{ display: showingResults ? 'none' : 'flex' }}
        />

        {/* Post-Session Results (Shown ONLY after completion) */}
        {showingResults && lastResult && (
          <Suspense fallback={null}>
            <ResultsOverlay
              result={lastResult}
              matrix={rollingMatrix}
              geometry={settings.geometry}
              layout={settings.layout}
              onRestart={handleRestart}
              onPracticeWeakKeys={handlePracticeWeakKeys}
            />
          </Suspense>
        )}
      </section>

      {/* Ultra-quiet Footer Hints */}
      <footer className="kf-chrome kf-bottom-bar">
        <div className="flex items-center gap-3">
          <span>
            <span className="kf-kbd">
              {settings.restartBehavior === 'tab' ? 'tab' : 'tab + enter'}
            </span>{' '}
            restart
          </span>
          <span>
            <span className="kf-kbd">alt + k</span> guide
          </span>
          <span>
            <span className="kf-kbd">esc</span> palette
          </span>
        </div>
        <div className="flex items-center gap-3" style={{ fontFamily: 'var(--font-mono)' }}>
          {isFullscreen && <span>hold esc to exit fullscreen</span>}
          {settings.errorSemantics === 'strict' && (
            <span style={{ color: 'var(--accent)' }}>strict</span>
          )}
          <span style={{ color: 'var(--text-dim)' }}>{settings.soundProfile}</span>
        </div>
      </footer>

      {/* Lazy-Loaded Overlays */}
      <Suspense fallback={null}>
        {paletteOpen && (
          <CommandPalette
            settings={settings}
            onClose={() => setPaletteOpen(false)}
            onUpdateSettings={(patch) => updateSettings(patch)}
            onRestart={handleRestart}
            onOpenSettings={() => {
              setPaletteOpen(false);
              setStatusMessage(null);
              setSettingsOpen(true);
            }}
            onOpenCustom={() => {
              setPaletteOpen(false);
              setCustomOpen(true);
            }}
            onToggleFullscreen={() => void toggleFullscreen()}
            onExportBackup={() => void handleExportBackup()}
            onImportBackup={() => fileInputRef.current?.click()}
            onResetStats={() => void handleResetStats()}
          />
        )}
        {settingsOpen && (
          <SettingsSheet
            settings={settings}
            statusMessage={statusMessage}
            onClose={() => setSettingsOpen(false)}
            onUpdateSettings={(patch) => updateSettings(patch)}
            onExportBackup={() => void handleExportBackup()}
            onImportBackup={() => fileInputRef.current?.click()}
            onResetStats={() => void handleResetStats()}
          />
        )}
        {customOpen && (
          <CustomTextModal
            initialText={settings.customText}
            onClose={() => setCustomOpen(false)}
            onApply={(text) => {
              setCustomOpen(false);
              setLastResult(null);
              setPhase('idle');
              updateSettings({ mode: 'custom', customText: text }, true);
            }}
          />
        )}
      </Suspense>

      {/* Screen reader polite announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <UpdateToast />
    </main>
  );
}
