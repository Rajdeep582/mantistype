import { CARET_PRESETS, Spring2D } from '../engine/caretPhysics.ts';
import type { CaretPreset, CaretStyle, FontSizePreset, WordEntry } from '../types.ts';

interface CachedCharOffset {
  x: number;
  y: number;
  w: number;
  lineTop: number;
}

interface WordDomNode {
  el: HTMLSpanElement;
  charEls: HTMLSpanElement[];
  extraEls: HTMLSpanElement[];
  spaceEl: HTMLSpanElement | null;
}

const FONT_SIZE_CSS: Readonly<Record<FontSizePreset, string>> = {
  sm: 'clamp(1.15rem, 1.45vw, 1.45rem)',
  md: 'clamp(1.375rem, 1.9vw, 1.875rem)',
  lg: 'clamp(1.625rem, 2.3vw, 2.25rem)',
  xl: 'clamp(1.875rem, 2.7vw, 2.625rem)',
};

/**
 * Imperative, zero-React-re-render text stream & GPU spring-physics caret renderer.
 *
 * Performance invariants:
 * - Zero React imports or state updates per keystroke.
 * - `getBoundingClientRect` / `offsetLeft` / `offsetTop` cached ONLY on init, resize,
 *   font-size change, word append, or full reset (never during active keystroke loop).
 * - Animates only GPU-composited `transform: translate3d(...)` and `opacity`.
 */
export class TextStreamView {
  private readonly viewportEl: HTMLDivElement;
  private readonly linesEl: HTMLDivElement;
  private readonly caretEl: HTMLDivElement;
  private readonly streamShellEl: HTMLDivElement;

  private wordNodes: WordDomNode[] = [];
  private charOffsets: CachedCharOffset[][] = [];
  private spaceOffsets: Array<CachedCharOffset | null> = [];
  private lineHeightPx = 48;
  private scrollOffsetY = 0;
  private targetScrollY = 0;
  private scrollSpring = new Spring2D(0, 0, { stiffness: 320, damping: 32, mass: 0.9 });
  private caretSpring = new Spring2D(0, 0, CARET_PRESETS.fluid);

  private caretStyle: CaretStyle = 'bar';
  private caretPreset: CaretPreset = 'fluid';
  private reducedMotion = false;
  private lastTypedAt = 0;
  private caretIdle = true;
  private offsetsDirty = true;
  private currentWordIndex = 0;
  private currentCharIndex = 0;
  private isZen = false;
  private zenEl: HTMLSpanElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastLineTop = 0;

  constructor(container: HTMLDivElement) {
    this.streamShellEl = container;

    this.viewportEl = document.createElement('div');
    this.viewportEl.className = 'kf-stream-viewport';

    this.linesEl = document.createElement('div');
    this.linesEl.className = 'kf-stream-lines';

    this.caretEl = document.createElement('div');
    this.caretEl.className = 'kf-caret';
    this.caretEl.dataset.style = this.caretStyle;
    this.caretEl.dataset.idle = 'true';

    this.viewportEl.appendChild(this.linesEl);
    this.linesEl.appendChild(this.caretEl);
    this.streamShellEl.appendChild(this.viewportEl);

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = mq.matches;
      mq.addEventListener?.('change', this.onMotionPrefChange);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.offsetsDirty = true;
        this.recomputeOffsets();
        this.updateCaretTarget(this.currentWordIndex, this.currentCharIndex, true);
      });
      this.resizeObserver.observe(this.viewportEl);
    }
  }

  private readonly onMotionPrefChange = (e: MediaQueryListEvent) => {
    this.reducedMotion = e.matches;
  };

  setAppearance(params: {
    caretStyle: CaretStyle;
    caretPreset: CaretPreset;
    fontSize: FontSizePreset;
  }): void {
    const fontChanged =
      this.streamShellEl.style.getPropertyValue('--typing-font-size') !==
      FONT_SIZE_CSS[params.fontSize];

    this.caretStyle = params.caretStyle;
    this.caretPreset = params.caretPreset;
    this.caretEl.dataset.style = params.caretStyle;
    this.caretSpring.setParams(CARET_PRESETS[params.caretPreset]);

    if (fontChanged) {
      this.streamShellEl.style.setProperty('--typing-font-size', FONT_SIZE_CSS[params.fontSize]);
      this.offsetsDirty = true;
      this.recomputeOffsets();
      this.updateCaretTarget(this.currentWordIndex, this.currentCharIndex, true);
    }
  }

  mountWords(words: readonly WordEntry[], isZen: boolean, zenText = ''): void {
    this.isZen = isZen;
    this.currentWordIndex = 0;
    this.currentCharIndex = 0;
    this.scrollOffsetY = 0;
    this.targetScrollY = 0;
    this.scrollSpring.snap(0, 0);
    this.linesEl.style.transform = 'translate3d(0px, 0px, 0px)';

    // Clear all children except caret
    this.linesEl.innerHTML = '';
    this.linesEl.appendChild(this.caretEl);
    this.wordNodes = [];
    this.charOffsets = [];
    this.spaceOffsets = [];
    this.zenEl = null;

    if (isZen) {
      const span = document.createElement('span');
      span.className = 'kf-zen-cursor';
      span.textContent = zenText || '';
      this.zenEl = span;
      this.linesEl.appendChild(span);
      this.offsetsDirty = false;
      this.measureZenCaret(true);
      return;
    }

    const frag = document.createDocumentFragment();
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!;
      const node = this.createWordNode(word);
      this.wordNodes.push(node);
      frag.appendChild(node.el);
      if (node.spaceEl) {
        frag.appendChild(node.spaceEl);
      }
    }
    this.linesEl.appendChild(frag);
    this.offsetsDirty = true;
    this.recomputeOffsets();
    this.updateCaretTarget(0, 0, true);
    this.setIdle(true);
  }

  appendWords(words: readonly WordEntry[], startIndex: number): void {
    if (this.isZen || startIndex >= words.length) return;
    // Update previous last word space if it now has a trailing space
    if (startIndex > 0) {
      const prevNode = this.wordNodes[startIndex - 1];
      const prevWord = words[startIndex - 1];
      if (prevNode && prevWord?.hasTrailingSpace && !prevNode.spaceEl) {
        const spaceEl = document.createElement('span');
        spaceEl.className = 'kf-char';
        spaceEl.dataset.state = 'space';
        spaceEl.textContent = ' ';
        prevNode.spaceEl = spaceEl;
        prevNode.el.after(spaceEl);
      }
    }

    const frag = document.createDocumentFragment();
    for (let i = startIndex; i < words.length; i++) {
      const word = words[i]!;
      const node = this.createWordNode(word);
      this.wordNodes.push(node);
      frag.appendChild(node.el);
      if (node.spaceEl) frag.appendChild(node.spaceEl);
    }
    this.linesEl.appendChild(frag);
    this.offsetsDirty = true;
    this.recomputeOffsets();
  }

  private createWordNode(word: WordEntry): WordDomNode {
    const el = document.createElement('span');
    el.className = 'kf-word';

    const charEls: HTMLSpanElement[] = [];
    for (let c = 0; c < word.chars.length; c++) {
      const span = document.createElement('span');
      span.className = 'kf-char';
      const ch = word.chars[c]!;
      span.textContent = ch.expected;
      span.dataset.state = ch.state;
      charEls.push(span);
      el.appendChild(span);
    }

    let spaceEl: HTMLSpanElement | null = null;
    if (word.hasTrailingSpace) {
      spaceEl = document.createElement('span');
      spaceEl.className = 'kf-char';
      spaceEl.dataset.state = 'space';
      spaceEl.textContent = ' ';
    }

    return { el, charEls, extraEls: [], spaceEl };
  }

  /**
   * Computes & caches character layout offsets in one batched read pass.
   * Called strictly on init, resize, font change, or word append — never per keystroke.
   */
  recomputeOffsets(): void {
    if (this.isZen) return;
    if (this.wordNodes.length === 0) {
      this.offsetsDirty = false;
      return;
    }

    const style = window.getComputedStyle(this.linesEl);
    const lh = Number.parseFloat(style.lineHeight);
    this.lineHeightPx = Number.isFinite(lh) && lh > 0 ? lh : 48;

    const offsets: CachedCharOffset[][] = [];
    const spaces: Array<CachedCharOffset | null> = [];

    for (let w = 0; w < this.wordNodes.length; w++) {
      const node = this.wordNodes[w]!;
      const wordOffsets: CachedCharOffset[] = [];
      for (let c = 0; c < node.charEls.length; c++) {
        const ch = node.charEls[c]!;
        wordOffsets.push({
          x: ch.offsetLeft,
          y: ch.offsetTop,
          w: ch.offsetWidth,
          lineTop: ch.offsetTop,
        });
      }
      offsets.push(wordOffsets);

      if (node.spaceEl) {
        spaces.push({
          x: node.spaceEl.offsetLeft,
          y: node.spaceEl.offsetTop,
          w: node.spaceEl.offsetWidth,
          lineTop: node.spaceEl.offsetTop,
        });
      } else {
        spaces.push(null);
      }
    }

    this.charOffsets = offsets;
    this.spaceOffsets = spaces;
    this.offsetsDirty = false;
  }

  /**
   * Updates only mutated word nodes (previous word + active word) for O(1) DOM cost.
   */
  syncActiveState(
    words: readonly WordEntry[],
    wordIndex: number,
    charIndex: number,
    zenText: string,
    markActiveTyping: boolean,
  ): void {
    if (markActiveTyping) {
      this.lastTypedAt = performance.now();
      this.setIdle(false);
    }

    if (this.isZen) {
      if (this.zenEl) {
        this.zenEl.textContent = zenText;
      }
      this.measureZenCaret(false);
      return;
    }

    // Update neighbor words around old and new cursor to catch backspace/word transitions
    const lo = Math.max(0, Math.min(this.currentWordIndex, wordIndex) - 1);
    const hi = Math.min(words.length - 1, Math.max(this.currentWordIndex, wordIndex) + 1);
    let extrasLayoutChanged = false;

    for (let w = lo; w <= hi; w++) {
      const word = words[w];
      const node = this.wordNodes[w];
      if (!word || !node) continue;

      for (let c = 0; c < word.chars.length; c++) {
        const st = word.chars[c]!.state;
        const el = node.charEls[c];
        if (el && el.dataset.state !== st) {
          el.dataset.state = st;
        }
      }

      // Sync extra typed chars inside word
      if (node.extraEls.length !== word.extras.length) {
        extrasLayoutChanged = true;
        while (node.extraEls.length > word.extras.length) {
          const popped = node.extraEls.pop();
          popped?.remove();
        }
        while (node.extraEls.length < word.extras.length) {
          const idx = node.extraEls.length;
          const ex = document.createElement('span');
          ex.className = 'kf-char';
          ex.dataset.state = 'extra';
          ex.textContent = word.extras[idx] ?? '';
          node.el.appendChild(ex);
          node.extraEls.push(ex);
        }
      } else {
        for (let e = 0; e < word.extras.length; e++) {
          const el = node.extraEls[e];
          const text = word.extras[e] ?? '';
          if (el && el.textContent !== text) el.textContent = text;
        }
      }

      if (node.spaceEl) {
        const errFlag = word.submitted && word.spaceCorrect === false ? '1' : '0';
        if (node.spaceEl.dataset.err !== errFlag) {
          node.spaceEl.dataset.err = errFlag;
        }
      }
    }

    if (extrasLayoutChanged) {
      this.recomputeOffsets();
    }

    this.currentWordIndex = wordIndex;
    this.currentCharIndex = charIndex;
    this.updateCaretTarget(wordIndex, charIndex, false);
  }

  private updateCaretTarget(wordIndex: number, charIndex: number, instant: boolean): void {
    if (this.isZen) {
      this.measureZenCaret(instant);
      return;
    }
    if (this.offsetsDirty) {
      this.recomputeOffsets();
    }

    const wordOffsets = this.charOffsets[wordIndex];
    const node = this.wordNodes[wordIndex];
    if (!wordOffsets || !node) return;

    let x = 0;
    let y = 0;
    let lineTop = 0;
    const charH = this.lineHeightPx;

    if (charIndex < wordOffsets.length) {
      const off = wordOffsets[charIndex]!;
      x = off.x;
      y = off.y;
      lineTop = off.lineTop;
    } else if (node.extraEls.length > 0 && charIndex > wordOffsets.length) {
      const exIdx = Math.min(node.extraEls.length - 1, charIndex - wordOffsets.length - 1);
      const exEl = node.extraEls[exIdx]!;
      x = exEl.offsetLeft + exEl.offsetWidth;
      y = exEl.offsetTop;
      lineTop = exEl.offsetTop;
    } else if (node.extraEls.length > 0 && charIndex === wordOffsets.length) {
      const exEl = node.extraEls[0]!;
      x = exEl.offsetLeft;
      y = exEl.offsetTop;
      lineTop = exEl.offsetTop;
    } else {
      const sp = this.spaceOffsets[wordIndex];
      if (sp) {
        x = sp.x;
        y = sp.y;
        lineTop = sp.lineTop;
      } else {
        const last = wordOffsets[wordOffsets.length - 1];
        if (last) {
          x = last.x + last.w;
          y = last.y;
          lineTop = last.lineTop;
        }
      }
    }

    // Center bar/block vertically inside line box, or align underline at baseline
    const fontSizeApprox = charH / 1.72;
    let caretOffsetY = y + (charH - fontSizeApprox * 1.18) * 0.45;
    if (this.caretStyle === 'underline') {
      caretOffsetY = y + charH * 0.8;
    }

    // Line-wrap detection -> smooth 3-line vertical scroll keeping active line on row 1 (middle)
    this.lastLineTop = lineTop;
    const desiredScroll = Math.max(0, this.lastLineTop - this.lineHeightPx);
    if (Math.abs(desiredScroll - this.targetScrollY) > 1) {
      this.targetScrollY = desiredScroll;
      this.scrollSpring.setTarget(0, desiredScroll, instant || this.reducedMotion);
    }

    const snap = instant || this.reducedMotion || this.caretPreset === 'instant';
    this.caretSpring.setTarget(x - 2, caretOffsetY, snap);
    if (snap) {
      this.flushCaretTransform();
      this.flushScrollTransform();
    }
  }

  private measureZenCaret(instant: boolean): void {
    const zenEl = this.zenEl;
    if (!zenEl) return;
    const style = window.getComputedStyle(this.linesEl);
    const lh = Number.parseFloat(style.lineHeight);
    this.lineHeightPx = Number.isFinite(lh) && lh > 0 ? lh : 48;

    const range = document.createRange();
    const linesRect = this.linesEl.getBoundingClientRect();
    if (zenEl.firstChild && zenEl.textContent && zenEl.textContent.length > 0) {
      range.setStart(zenEl.firstChild, zenEl.textContent.length);
      range.setEnd(zenEl.firstChild, zenEl.textContent.length);
      const rects = range.getClientRects();
      const last = rects[rects.length - 1];
      if (last) {
        const x = last.right - linesRect.left;
        const y = last.top - linesRect.top;
        const desiredScroll = Math.max(0, y - this.lineHeightPx);
        this.targetScrollY = desiredScroll;
        this.scrollSpring.setTarget(0, desiredScroll, instant || this.reducedMotion);
        const caretY = this.caretStyle === 'underline' ? y + last.height * 0.92 : y + 3;
        this.caretSpring.setTarget(x, caretY, instant || this.reducedMotion);
        if (instant || this.reducedMotion) {
          this.flushCaretTransform();
          this.flushScrollTransform();
        }
        return;
      }
    }
    this.caretSpring.setTarget(2, 6, true);
    this.flushCaretTransform();
  }

  private setIdle(idle: boolean): void {
    if (this.caretIdle === idle) return;
    this.caretIdle = idle;
    this.caretEl.dataset.idle = idle ? 'true' : 'false';
  }

  private flushCaretTransform(): void {
    this.caretEl.style.transform = `translate3d(${this.caretSpring.x.toFixed(2)}px, ${this.caretSpring.y.toFixed(2)}px, 0)`;
  }

  private flushScrollTransform(): void {
    this.scrollOffsetY = this.scrollSpring.y;
    this.linesEl.style.transform = `translate3d(0, ${(-this.scrollOffsetY).toFixed(2)}px, 0)`;
  }

  /**
   * Advances spring animations on each coalesced rAF frame.
   * Returns true if still animating so scheduler keeps ticking smoothly until settled.
   */
  stepFrame(dtSeconds: number, now: number): boolean {
    let active = false;
    if (this.caretSpring.step(dtSeconds)) {
      this.flushCaretTransform();
      active = !this.caretSpring.isSettled;
    }
    if (this.scrollSpring.step(dtSeconds)) {
      this.flushScrollTransform();
      active = active || !this.scrollSpring.isSettled;
    }

    if (!this.caretIdle && now - this.lastTypedAt > 480) {
      this.setIdle(true);
    }

    return active;
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      window
        .matchMedia('(prefers-reduced-motion: reduce)')
        .removeEventListener('change', this.onMotionPrefChange);
    }
  }
}
