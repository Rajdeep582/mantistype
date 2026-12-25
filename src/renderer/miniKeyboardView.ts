import { FINGER_COLOR_VAR, getFingerForCode } from '../engine/fingerMap.ts';
import {
  CHASSIS_VIEW_HEIGHT,
  CHASSIS_VIEW_WIDTH,
  formatKeyLegend,
  getPhysicalKeys,
  type LayoutKeyMap,
  type PhysicalKeyDef,
} from '../engine/layout.ts';
import type {
  HandStyle,
  KeyboardGeometry,
  KeyVisualEvent,
  OverlayMode,
  TargetKeyHint,
} from '../types.ts';
import { HandGestureOverlay } from './handGestureOverlay.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const UNIT = 44; // pixels per 1u key in viewBox space
const PAD_X = 12;
const PAD_Y = 12;
const VIEW_W = CHASSIS_VIEW_WIDTH * UNIT + PAD_X * 2;
const VIEW_H = CHASSIS_VIEW_HEIGHT * UNIT + PAD_Y * 2 + 26;

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
  }
  return el;
}

interface KeyDomRef {
  group: SVGGElement;
  cap: SVGElement;
  glow: SVGElement;
  mainLegend: SVGTextElement;
  subLegend: SVGTextElement;
  def: PhysicalKeyDef;
  center: { x: number; y: number };
}

/**
 * Crisp, scalable, flat-modern inline SVG miniature keyboard + integrated HandGestureOverlay.
 * Mutates keycap data attributes and CSS vars directly — zero React re-renders per keystroke.
 */
export class MiniKeyboardView {
  private readonly hostEl: HTMLDivElement;
  private readonly svg: SVGSVGElement;
  private readonly keysLayer: SVGGElement;
  private readonly handOverlay: HandGestureOverlay;

  private keyRefs = new Map<string, KeyDomRef>();
  private errorTimers = new Map<string, number>();
  private currentNextCodes = new Set<string>();
  private geometry: KeyboardGeometry = 'ansi';
  private layoutMap: LayoutKeyMap = {};
  private overlayMode: OverlayMode = 'full';
  private adaptiveRevealTimer: number | null = null;
  private adaptiveShown = false;

  constructor(hostEl: HTMLDivElement, geometry: KeyboardGeometry, layoutMap: LayoutKeyMap) {
    this.hostEl = hostEl;
    this.geometry = geometry;
    this.layoutMap = layoutMap;

    this.svg = svgEl('svg', {
      class: 'kf-kb-svg',
      viewBox: `0 0 ${VIEW_W.toFixed(1)} ${VIEW_H.toFixed(1)}`,
      role: 'img',
      'aria-label': 'Live miniature keyboard and touch-typing finger guide',
    });

    // Precision hardware chassis plate
    const chassis = svgEl('rect', {
      x: 2,
      y: 2,
      width: (VIEW_W - 4).toFixed(1),
      height: (CHASSIS_VIEW_HEIGHT * UNIT + PAD_Y * 2 - 4).toFixed(1),
      rx: 14,
      fill: 'var(--kb-chassis)',
      stroke: 'var(--kb-chassis-border)',
      'stroke-width': 1.25,
    });
    this.svg.appendChild(chassis);

    this.keysLayer = svgEl('g', { class: 'kf-keys-layer' });
    this.svg.appendChild(this.keysLayer);

    this.handOverlay = new HandGestureOverlay(UNIT, PAD_X, PAD_Y);
    this.svg.appendChild(this.handOverlay.group);

    this.hostEl.appendChild(this.svg);
    this.rebuildKeys();
  }

  private createIsoEnterPath(def: PhysicalKeyDef): string {
    const x1 = PAD_X + def.x * UNIT;
    const y1 = PAD_Y + def.y * UNIT;
    const wTop = def.w * UNIT;
    const hTop = UNIT;
    const hFull = def.h * UNIT;
    const stemW = 1.25 * UNIT;
    const xStem = x1 + wTop - stemW;
    const r = 6;
    return [
      `M ${(x1 + r).toFixed(1)} ${y1.toFixed(1)}`,
      `H ${(x1 + wTop - r).toFixed(1)}`,
      `Q ${(x1 + wTop).toFixed(1)} ${y1.toFixed(1)} ${(x1 + wTop).toFixed(1)} ${(y1 + r).toFixed(1)}`,
      `V ${(y1 + hFull - r).toFixed(1)}`,
      `Q ${(x1 + wTop).toFixed(1)} ${(y1 + hFull).toFixed(1)} ${(x1 + wTop - r).toFixed(1)} ${(y1 + hFull).toFixed(1)}`,
      `H ${(xStem + r).toFixed(1)}`,
      `Q ${xStem.toFixed(1)} ${(y1 + hFull).toFixed(1)} ${xStem.toFixed(1)} ${(y1 + hFull - r).toFixed(1)}`,
      `V ${(y1 + hTop + r).toFixed(1)}`,
      `Q ${xStem.toFixed(1)} ${(y1 + hTop).toFixed(1)} ${(xStem - r).toFixed(1)} ${(y1 + hTop).toFixed(1)}`,
      `H ${(x1 + r).toFixed(1)}`,
      `Q ${x1.toFixed(1)} ${(y1 + hTop).toFixed(1)} ${x1.toFixed(1)} ${(y1 + hTop - r).toFixed(1)}`,
      `V ${(y1 + r).toFixed(1)}`,
      `Q ${x1.toFixed(1)} ${y1.toFixed(1)} ${(x1 + r).toFixed(1)} ${y1.toFixed(1)}`,
      'Z',
    ].join(' ');
  }

  private rebuildKeys(): void {
    this.keysLayer.innerHTML = '';
    this.keyRefs.clear();
    const defs = getPhysicalKeys(this.geometry);
    const centers = new Map<string, { x: number; y: number }>();

    for (const def of defs) {
      const px = PAD_X + def.x * UNIT;
      const py = PAD_Y + def.y * UNIT;
      const pw = def.w * UNIT;
      const ph = def.h * UNIT;
      const center = { x: px + pw / 2, y: py + ph / 2 };
      centers.set(def.code, center);

      const group = svgEl('g', {
        class: 'kf-key-group',
        'data-code': def.code,
      });

      const finger = getFingerForCode(def.code);
      if (finger) {
        const fingerColor = FINGER_COLOR_VAR[finger];
        group.style.setProperty('--key-glow-color', fingerColor);
        group.style.setProperty('--key-next-color', fingerColor);
      }

      let cap: SVGElement;
      let glow: SVGElement;

      if (def.isoEnter) {
        const d = this.createIsoEnterPath(def);
        glow = svgEl('path', { d, class: 'kf-key-glow' });
        cap = svgEl('path', { d, class: 'kf-key-cap' });
      } else {
        glow = svgEl('rect', {
          x: (px - 1).toFixed(1),
          y: (py - 1).toFixed(1),
          width: (pw + 2).toFixed(1),
          height: (ph + 2).toFixed(1),
          rx: 7,
          class: 'kf-key-glow',
        });
        cap = svgEl('rect', {
          x: px.toFixed(1),
          y: py.toFixed(1),
          width: pw.toFixed(1),
          height: ph.toFixed(1),
          rx: 6.5,
          class: 'kf-key-cap',
        });
      }

      group.appendChild(cap);
      group.appendChild(glow);

      // Micro tactile homing bar on F and J
      if (def.bump) {
        const bump = svgEl('rect', {
          x: (center.x - 5.5).toFixed(1),
          y: (py + ph - 10).toFixed(1),
          width: 11,
          height: 2,
          rx: 1,
          class: 'kf-key-bump',
        });
        group.appendChild(bump);
      }

      const legend = formatKeyLegend(def, this.layoutMap);
      const isSpecial = def.label !== undefined && def.label.length > 1;

      const mainLegend = svgEl('text', {
        x: (def.isoEnter ? px + pw - 22 : center.x).toFixed(1),
        y: (def.isoEnter ? py + ph * 0.52 : legend.shift ? center.y + 5 : center.y + 4).toFixed(1),
        'text-anchor': 'middle',
        class: 'kf-key-legend',
      });
      mainLegend.textContent = legend.base;
      if (isSpecial) {
        mainLegend.setAttribute('font-size', '9.5');
      }
      group.appendChild(mainLegend);

      const subLegend = svgEl('text', {
        x: (px + 7).toFixed(1),
        y: (py + 12.5).toFixed(1),
        'text-anchor': 'start',
        class: 'kf-key-legend-sub',
      });
      subLegend.textContent = legend.shift;
      group.appendChild(subLegend);

      this.keysLayer.appendChild(group);
      this.keyRefs.set(def.code, { group, cap, glow, mainLegend, subLegend, def, center });
    }

    this.handOverlay.syncKeyCenters(centers, this.geometry);
  }

  setLayout(geometry: KeyboardGeometry, layoutMap: LayoutKeyMap): void {
    this.layoutMap = layoutMap;
    if (geometry !== this.geometry) {
      this.geometry = geometry;
      this.rebuildKeys();
      return;
    }
    for (const ref of this.keyRefs.values()) {
      const legend = formatKeyLegend(ref.def, layoutMap);
      ref.mainLegend.textContent = legend.base;
      ref.subLegend.textContent = legend.shift;
      ref.mainLegend.setAttribute(
        'y',
        (ref.def.isoEnter
          ? PAD_Y + ref.def.y * UNIT + ref.def.h * UNIT * 0.52
          : legend.shift
            ? ref.center.y + 5
            : ref.center.y + 4
        ).toFixed(1),
      );
    }
  }

  setOverlayConfig(params: {
    overlayMode: OverlayMode;
    handStyle: HandStyle;
    showReachArc: boolean;
  }): void {
    this.overlayMode = params.overlayMode;
    this.handOverlay.setConfig(params);

    if (params.overlayMode === 'hidden') {
      this.hostEl.dataset.hidden = 'true';
    } else if (params.overlayMode === 'adaptive') {
      this.hostEl.dataset.hidden = this.adaptiveShown ? 'false' : 'true';
    } else {
      this.hostEl.dataset.hidden = 'false';
      this.clearAdaptiveTimer();
    }
  }

  notifyTypingActivity(hadError: boolean): void {
    if (this.overlayMode !== 'adaptive') return;
    this.clearAdaptiveTimer();
    if (hadError) {
      this.showAdaptiveBriefly(1800);
      return;
    }
    // Hesitation auto-reveal after 950ms pause
    this.adaptiveShown = false;
    this.hostEl.dataset.hidden = 'true';
    this.handOverlay.setAdaptiveVisible(false);
    this.adaptiveRevealTimer = window.setTimeout(() => {
      this.adaptiveShown = true;
      this.hostEl.dataset.hidden = 'false';
      this.handOverlay.setAdaptiveVisible(true);
    }, 950);
  }

  private showAdaptiveBriefly(ms: number): void {
    this.adaptiveShown = true;
    this.hostEl.dataset.hidden = 'false';
    this.handOverlay.setAdaptiveVisible(true);
    this.adaptiveRevealTimer = window.setTimeout(() => {
      this.adaptiveShown = false;
      this.hostEl.dataset.hidden = 'true';
      this.handOverlay.setAdaptiveVisible(false);
    }, ms);
  }

  private clearAdaptiveTimer(): void {
    if (this.adaptiveRevealTimer !== null) {
      window.clearTimeout(this.adaptiveRevealTimer);
      this.adaptiveRevealTimer = null;
    }
  }

  setTargetHint(hint: TargetKeyHint | null, instant = false): void {
    for (const prev of this.currentNextCodes) {
      const ref = this.keyRefs.get(prev);
      if (ref) ref.group.dataset.next = 'false';
    }
    this.currentNextCodes.clear();

    if (hint?.code) {
      const ref = this.keyRefs.get(hint.code);
      if (ref) {
        ref.group.dataset.next = 'true';
        this.currentNextCodes.add(hint.code);
      }
    }
    if (hint?.needsShift && hint.shiftCode) {
      const sRef = this.keyRefs.get(hint.shiftCode);
      if (sRef) {
        sRef.group.dataset.next = 'true';
        this.currentNextCodes.add(hint.shiftCode);
      }
    }

    this.handOverlay.setTargetHint(hint, instant);
  }

  applyVisualEvent(event: KeyVisualEvent): void {
    if (event.type === 'reset') {
      for (const ref of this.keyRefs.values()) {
        ref.group.dataset.pressed = 'false';
        ref.group.dataset.error = 'false';
      }
      return;
    }

    const ref = this.keyRefs.get(event.code);
    if (!ref) return;

    if (event.type === 'down') {
      ref.group.dataset.pressed = 'true';
      ref.group.dataset.error = 'false';
    } else if (event.type === 'up') {
      ref.group.dataset.pressed = 'false';
    } else if (event.type === 'error') {
      ref.group.dataset.pressed = 'true';
      ref.group.dataset.error = 'true';
      const existing = this.errorTimers.get(event.code);
      if (existing !== undefined) window.clearTimeout(existing);
      const t = window.setTimeout(() => {
        ref.group.dataset.error = 'false';
        this.errorTimers.delete(event.code);
      }, 280);
      this.errorTimers.set(event.code, t);
    }
  }

  stepFrame(dtSeconds: number): boolean {
    return this.handOverlay.stepFrame(dtSeconds);
  }

  destroy(): void {
    this.clearAdaptiveTimer();
    for (const timer of this.errorTimers.values()) {
      window.clearTimeout(timer);
    }
    this.errorTimers.clear();
    this.svg.remove();
  }
}
