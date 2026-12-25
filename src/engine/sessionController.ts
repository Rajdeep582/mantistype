import { MechSynth } from '../audio/mechSynth.ts';
import { MiniKeyboardView } from '../renderer/miniKeyboardView.ts';
import { TextStreamView } from '../renderer/textStreamView.ts';
import {
  clearAllStats,
  getAllSessions,
  loadRollingMatrix,
  replaceAllData,
  saveRollingMatrix,
  saveSession,
} from '../storage/db.ts';
import type {
  AppSettings,
  EnginePhaseEvent,
  OverlayMode,
  RollingKeyMatrix,
  SessionResult,
} from '../types.ts';
import type { AnalyticsWorkerResponse } from '../workers/analytics.worker.ts';
import {
  aggregateSessionAnalytics,
  createEmptyMatrix,
  extractAdaptiveTargets,
} from '../workers/analyticsCore.ts';
import { BUILTIN_LAYOUTS, type LayoutKeyMap, readSystemLayoutMap } from './layout.ts';
import { TypingEngine } from './typingEngine.ts';

export interface SessionUiCallbacks {
  onPhaseChange: (event: EnginePhaseEvent) => void;
  onResultReady: (result: SessionResult, matrix: RollingKeyMatrix) => void;
  onOpenPalette: () => void;
  onOpenCustomModal: () => void;
  onCycleOverlay: (nextMode: OverlayMode) => void;
  onToggleFullscreen: () => void;
  onChromeReveal: (revealed: boolean) => void;
  onSettingsChanged?: (settings: AppSettings) => void;
}

export interface LiveMetricDomRefs {
  primary: HTMLElement | null; // timer or words progress
  wpm: HTMLElement | null;
  accuracy: HTMLElement | null;
  shell: HTMLElement | null;
  blurOverlay: HTMLElement | null;
}

/**
 * Pure imperative session orchestrator keeping the ENTIRE typing hot path outside React.
 * React mounts DOM refs once and receives zero re-renders during active typing.
 */
export class SessionController {
  private settings: AppSettings;
  private callbacks: SessionUiCallbacks;
  private engine: TypingEngine;
  private streamView: TextStreamView;
  private kbView: MiniKeyboardView;
  private synth = new MechSynth();
  private domRefs: LiveMetricDomRefs;
  private inputEl: HTMLInputElement;

  private worker: Worker | null = null;
  private workerReqId = 0;
  private pendingWorker = new Map<number, (msg: AnalyticsWorkerResponse) => void>();
  private rollingMatrix: RollingKeyMatrix = createEmptyMatrix();
  private layoutMap: LayoutKeyMap;

  private rafId: number | null = null;
  private lastRafTime = 0;
  private pendingStreamFlush = false;
  private pendingMetricsFlush = false;
  private pendingAppended = false;
  private lastMountedWordCount = 0;
  private tabPressedAt = 0;
  private modalOpen = false;
  private disposed = false;
  private keyDownBound: (e: KeyboardEvent) => void;
  private keyUpBound: (e: KeyboardEvent) => void;
  private compStartBound: () => void;
  private compUpdateBound: () => void;
  private compEndBound: () => void;
  private pointerMoveBound: () => void;
  private blurBound: () => void;
  private focusBound: () => void;
  private chromeHideTimer: number | null = null;
  private lastDisplaySec = -1;
  private lastDisplayWpm = -1;
  private lastDisplayAcc = -1;
  private mountedAt = 0;

  constructor(params: {
    settings: AppSettings;
    streamHost: HTMLDivElement;
    kbHost: HTMLDivElement;
    inputEl: HTMLInputElement;
    domRefs: LiveMetricDomRefs;
    callbacks: SessionUiCallbacks;
  }) {
    this.settings = params.settings;
    this.callbacks = params.callbacks;
    this.domRefs = params.domRefs;
    this.inputEl = params.inputEl;
    this.layoutMap = BUILTIN_LAYOUTS[params.settings.layout];

    this.engine = new TypingEngine({
      layout: params.settings.layout,
      layoutMap: this.layoutMap,
      errorSemantics: params.settings.errorSemantics,
      corpus: this.buildCorpusRequest(),
    });

    this.streamView = new TextStreamView(params.streamHost);
    this.kbView = new MiniKeyboardView(params.kbHost, params.settings.geometry, this.layoutMap);

    this.synth.setProfile(params.settings.soundProfile);
    this.synth.setVolume(params.settings.soundVolume);
    this.synth.setErrorThud(params.settings.soundErrorThud);

    this.streamView.setAppearance({
      caretStyle: params.settings.caretStyle,
      caretPreset: params.settings.caretPreset,
      fontSize: params.settings.fontSize,
    });
    this.kbView.setOverlayConfig({
      overlayMode: params.settings.overlayMode,
      handStyle: params.settings.handStyle,
      showReachArc: params.settings.showReachArc,
    });

    this.initWorker();
    void this.hydrateMatrix();
    if (params.settings.useSystemLayoutMap) {
      void this.syncSystemLayoutMap();
    }

    this.engine.subscribePhaseChange(this.onEnginePhase);

    this.keyDownBound = (e) => this.handleKeyDown(e);
    this.keyUpBound = (e) => this.handleKeyUp(e);
    this.compStartBound = () => this.engine.getImeGuard().onCompositionStart();
    this.compUpdateBound = () => this.engine.getImeGuard().onCompositionUpdate();
    this.compEndBound = () => this.engine.getImeGuard().onCompositionEnd();
    this.pointerMoveBound = () => this.revealChromeTemporarily();
    this.blurBound = () => this.handleWindowBlur();
    this.focusBound = () => this.handleWindowFocus();

    window.addEventListener('keydown', this.keyDownBound, { passive: false });
    window.addEventListener('keyup', this.keyUpBound, { passive: true });
    window.addEventListener('pointermove', this.pointerMoveBound, { passive: true });
    window.addEventListener('blur', this.blurBound);
    window.addEventListener('focus', this.focusBound);
    this.inputEl.addEventListener('compositionstart', this.compStartBound);
    this.inputEl.addEventListener('compositionupdate', this.compUpdateBound);
    this.inputEl.addEventListener('compositionend', this.compEndBound);

    this.mountedAt = performance.now();
    this.remountTextStream();
    this.flushLiveMetrics(true);
    this.focusInput();

    // Re-measure offsets cleanly once self-hosted variable fonts finish loading
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.streamView.recomputeOffsets();
        const cur = this.engine.getCursor();
        this.streamView.syncActiveState(
          this.engine.getWords(),
          cur.wordIndex,
          cur.charIndex,
          this.engine.getZenText(),
          false,
        );
      });
    }
  }

  private initWorker(): void {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('../workers/analytics.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<AnalyticsWorkerResponse>) => {
        const resolver = this.pendingWorker.get(ev.data.requestId);
        if (resolver) {
          this.pendingWorker.delete(ev.data.requestId);
          resolver(ev.data);
        }
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
      };
    } catch {
      this.worker = null;
    }
  }

  private async hydrateMatrix(): Promise<void> {
    this.rollingMatrix = await loadRollingMatrix();
    if (this.settings.mode === 'adaptive' && this.engine.getPhase() === 'idle') {
      this.restart();
    }
  }

  private async syncSystemLayoutMap(): Promise<void> {
    const sysMap = await readSystemLayoutMap(this.settings.layout);
    if (!sysMap || this.disposed) return;
    this.layoutMap = sysMap;
    this.engine.setLayout(this.settings.layout, sysMap);
    this.kbView.setLayout(this.settings.geometry, sysMap);
    this.kbView.setTargetHint(this.engine.getTargetHint(), true);
  }

  private buildCorpusRequest() {
    const targets = extractAdaptiveTargets(this.rollingMatrix);
    return {
      mode: this.settings.mode,
      wordCount: this.settings.wordCount,
      timeDuration: this.settings.timeDuration,
      quoteLength: this.settings.quoteLength,
      codeLanguage: this.settings.codeLanguage,
      includePunctuation: this.settings.includePunctuation,
      includeNumbers: this.settings.includeNumbers,
      customText: this.settings.customText,
      adaptiveTargets: targets,
    };
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (!open) {
      this.focusInput();
      if (this.domRefs.blurOverlay) {
        this.domRefs.blurOverlay.dataset.visible = 'false';
      }
    } else if (this.engine.getPhase() === 'running') {
      this.engine.pause();
    }
  }

  updateSettings(next: AppSettings, restartIfNeeded = false): void {
    const prev = this.settings;
    this.settings = next;

    this.synth.setProfile(next.soundProfile);
    this.synth.setVolume(next.soundVolume);
    this.synth.setErrorThud(next.soundErrorThud);

    this.streamView.setAppearance({
      caretStyle: next.caretStyle,
      caretPreset: next.caretPreset,
      fontSize: next.fontSize,
    });
    this.kbView.setOverlayConfig({
      overlayMode: next.overlayMode,
      handStyle: next.handStyle,
      showReachArc: next.showReachArc,
    });

    this.engine.setErrorSemantics(next.errorSemantics);

    if (
      prev.layout !== next.layout ||
      prev.geometry !== next.geometry ||
      prev.useSystemLayoutMap !== next.useSystemLayoutMap
    ) {
      this.layoutMap = BUILTIN_LAYOUTS[next.layout];
      this.engine.setLayout(next.layout, this.layoutMap);
      this.kbView.setLayout(next.geometry, this.layoutMap);
      this.kbView.setTargetHint(this.engine.getTargetHint(), true);
      if (next.useSystemLayoutMap) {
        void this.syncSystemLayoutMap();
      }
    }

    const corpusChanged =
      prev.mode !== next.mode ||
      prev.timeDuration !== next.timeDuration ||
      prev.wordCount !== next.wordCount ||
      prev.quoteLength !== next.quoteLength ||
      prev.codeLanguage !== next.codeLanguage ||
      prev.includePunctuation !== next.includePunctuation ||
      prev.includeNumbers !== next.includeNumbers ||
      prev.customText !== next.customText;

    if (restartIfNeeded || corpusChanged) {
      this.restart();
    } else {
      this.flushLiveMetrics(true);
    }
  }

  focusInput(): void {
    if (this.modalOpen || this.disposed) return;
    try {
      this.inputEl.focus({ preventScroll: true });
    } catch {
      this.inputEl.focus();
    }
    if (this.domRefs.blurOverlay) {
      this.domRefs.blurOverlay.dataset.visible = 'false';
    }
  }

  restart(overrideAdaptiveTargets?: { weakKeys: string[]; weakBigrams: string[] }): void {
    this.tabPressedAt = 0;
    const req = this.buildCorpusRequest();
    if (overrideAdaptiveTargets) {
      req.adaptiveTargets = overrideAdaptiveTargets;
    }
    this.engine.reset(req);
    this.kbView.applyVisualEvent({ type: 'reset', code: '', at: performance.now() });
    this.remountTextStream();
    this.flushLiveMetrics(true);
    if (this.domRefs.shell) {
      this.domRefs.shell.dataset.typing = 'false';
      this.domRefs.shell.dataset.chromeRevealed = 'true';
    }
    if (this.domRefs.blurOverlay) {
      this.domRefs.blurOverlay.dataset.visible = 'false';
    }
    this.focusInput();
  }

  finishZen(): void {
    if (this.engine.getMode() === 'zen' && this.engine.getPhase() === 'running') {
      this.engine.finish();
    }
  }

  getEngine(): TypingEngine {
    return this.engine;
  }

  getRollingMatrix(): RollingKeyMatrix {
    return this.rollingMatrix;
  }

  async getHistory(): Promise<SessionResult[]> {
    return getAllSessions(200);
  }

  async exportBackupData(): Promise<{
    app: 'keyflow';
    schemaVersion: 1;
    exportedAt: number;
    settings: AppSettings;
    sessions: SessionResult[];
    matrix: RollingKeyMatrix;
  }> {
    const sessions = await getAllSessions(500);
    return {
      app: 'keyflow',
      schemaVersion: 1,
      exportedAt: Date.now(),
      settings: this.settings,
      sessions,
      matrix: this.rollingMatrix,
    };
  }

  async importBackupData(sessions: SessionResult[], matrix: RollingKeyMatrix): Promise<void> {
    this.rollingMatrix = matrix;
    await replaceAllData(sessions, matrix);
  }

  async resetAllStats(): Promise<void> {
    this.rollingMatrix = createEmptyMatrix();
    await clearAllStats();
  }

  private remountTextStream(): void {
    const words = this.engine.getWords();
    this.lastMountedWordCount = words.length;
    this.streamView.mountWords(words, this.settings.mode === 'zen', this.engine.getZenText());
    this.kbView.setTargetHint(this.engine.getTargetHint(), true);
  }

  private readonly onEnginePhase = (event: EnginePhaseEvent) => {
    if (this.domRefs.shell) {
      this.domRefs.shell.dataset.typing = event.phase === 'running' ? 'true' : 'false';
      if (event.phase === 'running') {
        this.domRefs.shell.dataset.chromeRevealed = 'false';
      } else {
        this.domRefs.shell.dataset.chromeRevealed = 'true';
      }
    }

    if (event.phase === 'running') {
      this.ensureRafLoop();
    }

    if (event.phase === 'finished' && event.result) {
      this.handleSessionCompleted(event.result);
    }

    this.callbacks.onPhaseChange(event);
  };

  private handleSessionCompleted(rawResult: SessionResult): void {
    const applyAggregated = (out: {
      updatedMatrix: RollingKeyMatrix;
      weakKeys: SessionResult['weakKeys'];
      slowBigrams: SessionResult['slowBigrams'];
      isPersonalBest: boolean;
    }) => {
      if (this.disposed) return;
      this.rollingMatrix = out.updatedMatrix;
      const enriched: SessionResult = {
        ...rawResult,
        weakKeys: out.weakKeys,
        slowBigrams: out.slowBigrams,
        isPersonalBest: out.isPersonalBest,
      };
      void saveSession(enriched);
      void saveRollingMatrix(out.updatedMatrix);
      this.callbacks.onResultReady(enriched, out.updatedMatrix);
    };

    if (this.worker) {
      const requestId = ++this.workerReqId;
      this.pendingWorker.set(requestId, (msg) => {
        if (msg.type === 'aggregated') {
          applyAggregated(msg);
        }
      });
      this.worker.postMessage({
        type: 'aggregate',
        requestId,
        result: rawResult,
        matrix: this.rollingMatrix,
      });
    } else {
      applyAggregated(aggregateSessionAnalytics(rawResult, this.rollingMatrix));
    }
  }

  private handleWindowBlur(): void {
    if (this.modalOpen) return;
    if (this.engine.getPhase() === 'running') {
      this.engine.pause();
      if (this.domRefs.blurOverlay) {
        this.domRefs.blurOverlay.dataset.visible = 'true';
      }
    }
  }

  private handleWindowFocus(): void {
    if (this.modalOpen) return;
    if (this.engine.getPhase() === 'paused') {
      this.focusInput();
    }
  }

  private revealChromeTemporarily(): void {
    if (this.engine.getPhase() !== 'running') return;
    if (this.domRefs.shell) {
      this.domRefs.shell.dataset.chromeRevealed = 'true';
    }
    if (this.chromeHideTimer !== null) window.clearTimeout(this.chromeHideTimer);
    this.chromeHideTimer = window.setTimeout(() => {
      if (this.engine.getPhase() === 'running' && this.domRefs.shell) {
        this.domRefs.shell.dataset.chromeRevealed = 'false';
      }
    }, 1600);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Allow IME events through untouched
    if (this.engine.getImeGuard().shouldIgnoreKeyDown(e)) return;

    // Global command palette shortcut (Ctrl/Cmd + K)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.callbacks.onOpenPalette();
      return;
    }

    // Alt+K toggles keyboard & hand overlay mode instantly
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const order: OverlayMode[] = ['full', 'keys', 'adaptive', 'hidden'];
      const next = order[(order.indexOf(this.settings.overlayMode) + 1) % order.length]!;
      this.callbacks.onCycleOverlay(next);
      return;
    }

    // Escape opens palette or finishes Zen mode cleanly
    if (e.key === 'Escape' && !this.modalOpen) {
      e.preventDefault();
      if (this.engine.getMode() === 'zen' && this.engine.getPhase() === 'running') {
        this.finishZen();
      } else {
        this.callbacks.onOpenPalette();
      }
      return;
    }

    // When modal/palette/settings/results is open, let modal own keyboard completely
    if (this.modalOpen) return;

    // Zero-mouse restart: Tab (instant) or Tab then Enter
    if (e.key === 'Tab') {
      e.preventDefault();
      if (this.settings.restartBehavior === 'tab') {
        this.restart();
      } else {
        this.tabPressedAt = performance.now();
      }
      return;
    }

    if (
      e.key === 'Enter' &&
      this.tabPressedAt > 0 &&
      performance.now() - this.tabPressedAt < 1800
    ) {
      e.preventDefault();
      this.restart();
      return;
    }
    this.tabPressedAt = 0;

    if (this.engine.getPhase() === 'finished') {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.restart();
      }
      return;
    }

    // Prevent browser scrolling on Space / Backspace when typing
    if (e.key === ' ' || e.key === 'Backspace') {
      e.preventDefault();
    }

    // If paused on blur, clear overlay seamlessly on first key press
    if (this.engine.getPhase() === 'paused' && this.domRefs.blurOverlay) {
      this.domRefs.blurOverlay.dataset.visible = 'false';
    }

    // Keep typing chrome faded cleanly while actively typing
    if (this.domRefs.shell && this.engine.getPhase() === 'running') {
      this.domRefs.shell.dataset.chromeRevealed = 'false';
    }

    const res = this.engine.handleKeyDown({
      key: e.key,
      code: e.code,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      repeat: e.repeat,
      isComposing: e.isComposing,
      keyCode: e.keyCode,
      now: performance.now(),
    });

    // Trigger visual lighting on keyboard immediately via CSS attributes
    for (const ve of res.visualEvents) {
      this.kbView.applyVisualEvent(ve);
    }

    if (res.audioEvent) {
      this.synth.triggerKey(res.audioEvent.code, res.audioEvent.kind, res.audioEvent.correct);
    }

    if (res.handled) {
      const hadError = res.visualEvents.some((v) => v.type === 'error');
      this.kbView.notifyTypingActivity(hadError);
      this.kbView.setTargetHint(this.engine.getTargetHint(), false);

      if (res.appendedWords) this.pendingAppended = true;
      if (res.domDirty || res.caretDirty) this.pendingStreamFlush = true;
      if (res.metricsDirty) this.pendingMetricsFlush = true;

      this.ensureRafLoop();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const { visualEvent, releaseAudio } = this.engine.handleKeyUp({
      key: e.key,
      code: e.code,
      now: performance.now(),
    });
    this.kbView.applyVisualEvent(visualEvent);
    if (releaseAudio && !this.modalOpen) {
      this.synth.triggerKey(e.code, 'release', true);
    }
  }

  private ensureRafLoop(): void {
    if (this.rafId !== null || this.disposed) return;
    this.lastRafTime = performance.now();
    this.rafId = window.requestAnimationFrame(this.onRaf);
  }

  private readonly onRaf = (now: number) => {
    this.rafId = null;
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastRafTime) / 1000));
    this.lastRafTime = now;

    if (this.pendingAppended) {
      const words = this.engine.getWords();
      this.streamView.appendWords(words, this.lastMountedWordCount);
      this.lastMountedWordCount = words.length;
      this.pendingAppended = false;
    }

    if (this.pendingStreamFlush) {
      const cur = this.engine.getCursor();
      this.streamView.syncActiveState(
        this.engine.getWords(),
        cur.wordIndex,
        cur.charIndex,
        this.engine.getZenText(),
        true,
      );
      this.pendingStreamFlush = false;
    }

    const tickInfo = this.engine.tick(now);
    if (
      this.pendingMetricsFlush ||
      tickInfo.secondAdvanced ||
      this.engine.getPhase() === 'running'
    ) {
      this.flushLiveMetrics(this.pendingMetricsFlush);
      this.pendingMetricsFlush = false;
    }

    const streamAnimating = this.streamView.stepFrame(dt, now);
    const kbAnimating = this.kbView.stepFrame(dt);
    const stillRunning = this.engine.getPhase() === 'running';

    if (streamAnimating || kbAnimating || stillRunning || this.pendingStreamFlush) {
      this.rafId = window.requestAnimationFrame(this.onRaf);
    }
  };

  private flushLiveMetrics(force = false): void {
    const { primary, wpm, accuracy } = this.domRefs;
    const vis = this.settings.liveStats;
    if (primary) {
      if (this.settings.mode === 'time') {
        const rem = Math.ceil(this.engine.getRemainingSeconds() ?? this.settings.timeDuration);
        if (force || rem !== this.lastDisplaySec) {
          this.lastDisplaySec = rem;
          primary.textContent = `${rem}`;
        }
      } else if (this.settings.mode === 'zen') {
        const wc = this.engine.getZenText().trim()
          ? this.engine.getZenText().trim().split(/\s+/).length
          : 0;
        if (force || wc !== this.lastDisplaySec) {
          this.lastDisplaySec = wc;
          primary.textContent = `${wc} words`;
        }
      } else {
        const total = this.engine.getWords().length;
        const idx = Math.min(
          total,
          this.engine.getCursor().wordIndex + (this.engine.getPhase() === 'finished' ? 1 : 0),
        );
        if (force || idx !== this.lastDisplaySec) {
          this.lastDisplaySec = idx;
          primary.textContent = `${idx} / ${total}`;
        }
      }
    }

    if (vis === 'hidden') {
      if (wpm) wpm.textContent = '';
      if (accuracy) accuracy.textContent = '';
      return;
    }

    const live = this.engine.getLiveMetrics();
    const roundedWpm = Math.round(live.netWpm);
    const roundedAcc = Math.round(live.accuracy);
    if (wpm && (force || roundedWpm !== this.lastDisplayWpm)) {
      this.lastDisplayWpm = roundedWpm;
      wpm.textContent = this.engine.getPhase() === 'idle' ? '' : `${roundedWpm} wpm`;
    }
    if (accuracy && (force || roundedAcc !== this.lastDisplayAcc)) {
      this.lastDisplayAcc = roundedAcc;
      accuracy.textContent = this.engine.getPhase() === 'idle' ? '' : `${roundedAcc}%`;
    }
  }

  getBootAgeMs(): number {
    return performance.now() - this.mountedAt;
  }

  destroy(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.chromeHideTimer !== null) {
      window.clearTimeout(this.chromeHideTimer);
      this.chromeHideTimer = null;
    }
    window.removeEventListener('keydown', this.keyDownBound);
    window.removeEventListener('keyup', this.keyUpBound);
    window.removeEventListener('pointermove', this.pointerMoveBound);
    window.removeEventListener('blur', this.blurBound);
    window.removeEventListener('focus', this.focusBound);
    this.inputEl.removeEventListener('compositionstart', this.compStartBound);
    this.inputEl.removeEventListener('compositionupdate', this.compUpdateBound);
    this.inputEl.removeEventListener('compositionend', this.compEndBound);
    this.worker?.terminate();
    this.worker = null;
    this.pendingWorker.clear();
    this.streamView.destroy();
    this.kbView.destroy();
    this.synth.destroy();
  }
}
