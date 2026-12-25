import { Spring2D } from '../engine/caretPhysics.ts';
import {
  ALL_FINGERS,
  FINGER_COLOR_VAR,
  getFingerHand,
  HOME_KEY_BY_FINGER,
} from '../engine/fingerMap.ts';
import type {
  FingerId,
  HandSide,
  HandStyle,
  KeyboardGeometry,
  OverlayMode,
  TargetKeyHint,
} from '../types.ts';

interface Point {
  x: number;
  y: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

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

interface FingerNode {
  id: FingerId;
  hand: HandSide;
  home: Point;
  spring: Spring2D;
  pill: SVGCircleElement;
  halo: SVGCircleElement;
  arc: SVGPathElement;
  silhouetteBone: SVGPathElement;
  active: boolean;
}

/**
 * Ultra-minimal abstract fingertip & geometric hand silhouette overlay.
 * - Zero bulky cartoon/3D hands.
 * - 10 translucent vector fingertip pills resting natively on home row (ASDF / JKL; + Thumbs on Space).
 * - Smooth spring-interpolated active-finger motion toward target keys (+ opposite Shift pinky simultaneously).
 * - Optional hairline vector reach arc connecting resting home key -> active target key.
 */
export class HandGestureOverlay {
  readonly group: SVGGElement;
  private readonly silhouetteLayer: SVGGElement;
  private readonly arcLayer: SVGGElement;
  private readonly fingertipLayer: SVGGElement;

  private fingers = new Map<FingerId, FingerNode>();
  private keyCenters = new Map<string, Point>();
  private leftPalmOutline: SVGPathElement;
  private rightPalmOutline: SVGPathElement;

  private style: HandStyle = 'fingertips';
  private showReachArc = true;
  private overlayMode: OverlayMode = 'full';
  private adaptiveVisible = false;
  private reducedMotion = false;
  private currentHint: TargetKeyHint | null = null;

  constructor(unitScale: number, padX: number, padY: number) {
    this.group = svgEl('g', { class: 'kf-hand-layer' });
    this.arcLayer = svgEl('g', { class: 'kf-arc-layer' });
    this.silhouetteLayer = svgEl('g', { class: 'kf-silhouette-layer' });
    this.fingertipLayer = svgEl('g', { class: 'kf-fingertip-layer' });

    this.leftPalmOutline = svgEl('path', { class: 'kf-hand-outline' });
    this.rightPalmOutline = svgEl('path', { class: 'kf-hand-outline' });
    this.silhouetteLayer.appendChild(this.leftPalmOutline);
    this.silhouetteLayer.appendChild(this.rightPalmOutline);

    this.group.appendChild(this.arcLayer);
    this.group.appendChild(this.silhouetteLayer);
    this.group.appendChild(this.fingertipLayer);

    this.unitScale = unitScale;
    this.padX = padX;
    this.padY = padY;

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = mq.matches;
    }

    this.initFingers();
  }

  private readonly unitScale: number;
  private readonly padX: number;
  private readonly padY: number;

  private initFingers(): void {
    for (const id of ALL_FINGERS) {
      const hand = getFingerHand(id);
      const color = FINGER_COLOR_VAR[id];

      const halo = svgEl('circle', {
        r: 17,
        fill: color,
        opacity: 0,
        class: 'kf-fingertip',
      });
      const pill = svgEl('circle', {
        r: 3.8,
        fill: color,
        'fill-opacity': 0.55,
        stroke: color,
        'stroke-width': 1.25,
        opacity: 0.78,
        class: 'kf-fingertip',
      });
      const arc = svgEl('path', {
        class: 'kf-reach-arc',
        stroke: color,
        opacity: 0,
      });
      const silhouetteBone = svgEl('path', {
        class: 'kf-hand-outline',
        'stroke-width': 1.6,
        opacity: 0.55,
      });

      this.arcLayer.appendChild(arc);
      this.silhouetteLayer.appendChild(silhouetteBone);
      this.fingertipLayer.appendChild(halo);
      this.fingertipLayer.appendChild(pill);

      this.fingers.set(id, {
        id,
        hand,
        home: { x: 0, y: 0 },
        spring: new Spring2D(0, 0, { stiffness: 360, damping: 28, mass: 0.8 }),
        pill,
        halo,
        arc,
        silhouetteBone,
        active: false,
      });
    }
  }

  syncKeyCenters(centers: Map<string, Point>, _geometry: KeyboardGeometry): void {
    this.keyCenters = centers;
    for (const [id, node] of this.fingers) {
      const homeCode = HOME_KEY_BY_FINGER[id];
      const pt = centers.get(homeCode);
      if (pt) {
        if (id === 'l-thumb') {
          node.home = { x: pt.x - 1.15 * this.unitScale, y: pt.y + 11.5 };
        } else if (id === 'r-thumb') {
          node.home = { x: pt.x + 1.15 * this.unitScale, y: pt.y + 11.5 };
        } else {
          // Sit cleanly below home-row legend letters (and below F/J homing bars)
          node.home = { x: pt.x, y: pt.y + 16.5 };
        }
        node.spring.snap(node.home.x, node.home.y);
      }
    }
    this.updatePalmContours();
    this.applyVisibility();
    this.flushPositions(true);
    if (this.currentHint) {
      this.setTargetHint(this.currentHint, true);
    }
  }

  private getWristAnchor(hand: HandSide): Point {
    const f = this.fingers.get(hand === 'left' ? 'l-middle' : 'r-middle');
    const base = f?.home ?? { x: this.padX + 200, y: this.padY + 120 };
    return {
      x: base.x + (hand === 'left' ? 24 : -24),
      y: base.y + this.unitScale * 3.15,
    };
  }

  private updatePalmContours(): void {
    const buildPalmArc = (hand: HandSide): string => {
      const pinky = this.fingers.get(hand === 'left' ? 'l-pinky' : 'r-pinky')?.home;
      const index = this.fingers.get(hand === 'left' ? 'l-index' : 'r-index')?.home;
      const thumb = this.fingers.get(hand === 'left' ? 'l-thumb' : 'r-thumb')?.home;
      if (!pinky || !index || !thumb) return '';
      const wrist = this.getWristAnchor(hand);
      const sideSign = hand === 'left' ? -1 : 1;
      const leftEdgeX = pinky.x + sideSign * 14;
      const rightEdgeX = index.x - sideSign * 14;
      const palmTopY = wrist.y - this.unitScale * 1.4;
      const palmBottomY = wrist.y - 6;
      return `M ${leftEdgeX.toFixed(1)} ${palmTopY.toFixed(1)} Q ${(wrist.x + sideSign * 18).toFixed(1)} ${palmBottomY.toFixed(1)} ${wrist.x.toFixed(1)} ${palmBottomY.toFixed(1)} Q ${((wrist.x + thumb.x) * 0.5).toFixed(1)} ${palmBottomY.toFixed(1)} ${rightEdgeX.toFixed(1)} ${palmTopY.toFixed(1)}`;
    };

    this.leftPalmOutline.setAttribute('d', buildPalmArc('left'));
    this.rightPalmOutline.setAttribute('d', buildPalmArc('right'));
  }

  setConfig(params: {
    overlayMode: OverlayMode;
    handStyle: HandStyle;
    showReachArc: boolean;
  }): void {
    this.overlayMode = params.overlayMode;
    this.style = params.handStyle;
    this.showReachArc = params.showReachArc;
    this.applyVisibility();
    if (this.currentHint) {
      this.setTargetHint(this.currentHint, false);
    }
  }

  setAdaptiveVisible(visible: boolean): void {
    if (this.adaptiveVisible === visible) return;
    this.adaptiveVisible = visible;
    this.applyVisibility();
  }

  private applyVisibility(): void {
    const showHands =
      this.overlayMode === 'full' || (this.overlayMode === 'adaptive' && this.adaptiveVisible);
    this.group.style.opacity = showHands ? '1' : '0';
    this.silhouetteLayer.style.opacity = showHands && this.style === 'silhouettes' ? '1' : '0';
    this.fingertipLayer.style.opacity =
      showHands && this.style === 'fingertips' ? '1' : showHands ? '0.68' : '0';
    this.arcLayer.style.opacity = showHands && this.showReachArc ? '1' : '0';
  }

  setTargetHint(hint: TargetKeyHint | null, instant = false): void {
    this.currentHint = hint;

    const activeTargets = new Map<FingerId, Point>();
    if (hint?.code && hint.finger) {
      const targetPt = this.keyCenters.get(hint.code);
      if (targetPt) {
        activeTargets.set(hint.finger, targetPt);
      }
    }
    if (hint?.needsShift && hint.shiftCode && hint.shiftFinger) {
      const shiftPt = this.keyCenters.get(hint.shiftCode);
      if (shiftPt) {
        activeTargets.set(hint.shiftFinger, shiftPt);
      }
    }

    let leftActive = false;
    let rightActive = false;

    for (const [id, node] of this.fingers) {
      const target = activeTargets.get(id);
      if (target) {
        node.active = true;
        if (node.hand === 'left') leftActive = true;
        else rightActive = true;
        node.spring.setTarget(target.x, target.y, instant || this.reducedMotion);
        // Active target fingertip expands into a crisp hollow ring so key legend stays sharp
        node.pill.setAttribute('r', '13.5');
        node.pill.setAttribute('fill-opacity', '0.12');
        node.pill.setAttribute('stroke-width', '1.6');
        node.pill.setAttribute('opacity', '0.95');
        node.halo.setAttribute('opacity', '0.18');
        node.silhouetteBone.dataset.active = 'true';
        node.silhouetteBone.setAttribute('opacity', '1');
        this.updateReachArc(node, target);
      } else {
        node.active = false;
        node.spring.setTarget(node.home.x, node.home.y, instant || this.reducedMotion);
        // Resting fingertip shrinks cleanly below home legend so letters never collide
        node.pill.setAttribute('r', '3.8');
        node.pill.setAttribute('fill-opacity', '0.52');
        node.pill.setAttribute('stroke-width', '1.25');
        node.pill.setAttribute('opacity', '0.72');
        node.halo.setAttribute('opacity', '0');
        node.silhouetteBone.dataset.active = 'false';
        node.silhouetteBone.setAttribute('opacity', '0.45');
        node.arc.setAttribute('opacity', '0');
      }
    }

    this.leftPalmOutline.dataset.active = leftActive ? 'true' : 'false';
    this.rightPalmOutline.dataset.active = rightActive ? 'true' : 'false';

    if (instant || this.reducedMotion) {
      this.flushPositions(true);
    }
  }

  private updateReachArc(node: FingerNode, target: Point): void {
    const dx = target.x - node.home.x;
    const dy = target.y - node.home.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10 || !this.showReachArc) {
      node.arc.setAttribute('opacity', '0');
      return;
    }
    const midX = (node.home.x + target.x) * 0.5;
    const midY = (node.home.y + target.y) * 0.5 - Math.min(24, dist * 0.28);
    node.arc.setAttribute(
      'd',
      `M ${node.home.x.toFixed(1)} ${node.home.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${target.x.toFixed(1)} ${target.y.toFixed(1)}`,
    );
    node.arc.setAttribute('opacity', '0.85');
  }

  private flushPositions(force = false): void {
    for (const node of this.fingers.values()) {
      const tx = node.spring.x.toFixed(2);
      const ty = node.spring.y.toFixed(2);
      if (force || !node.spring.isSettled) {
        const tf = `translate(${tx}px, ${ty}px)`;
        node.pill.style.transform = tf;
        node.halo.style.transform = tf;

        // Minimalist geometric finger contour line from palm knuckle region -> current tip
        const wrist = this.getWristAnchor(node.hand);
        const startX = wrist.x + (node.home.x - wrist.x) * 0.58;
        const startY = wrist.y + (node.home.y - wrist.y) * 0.48;
        node.silhouetteBone.setAttribute(
          'd',
          `M ${startX.toFixed(1)} ${startY.toFixed(1)} L ${tx} ${ty}`,
        );
      }
    }
  }

  stepFrame(dtSeconds: number): boolean {
    let anyMoving = false;
    for (const node of this.fingers.values()) {
      if (node.spring.step(dtSeconds)) {
        const tx = node.spring.x.toFixed(2);
        const ty = node.spring.y.toFixed(2);
        const tf = `translate(${tx}px, ${ty}px)`;
        node.pill.style.transform = tf;
        node.halo.style.transform = tf;

        const wrist = this.getWristAnchor(node.hand);
        const startX = wrist.x + (node.home.x - wrist.x) * 0.58;
        const startY = wrist.y + (node.home.y - wrist.y) * 0.48;
        node.silhouetteBone.setAttribute(
          'd',
          `M ${startX.toFixed(1)} ${startY.toFixed(1)} L ${tx} ${ty}`,
        );

        if (!node.spring.isSettled) anyMoving = true;
      }
    }
    return anyMoving;
  }
}
