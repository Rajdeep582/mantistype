import type { CaretPreset } from '../types.ts';

export interface SpringParams {
  stiffness: number;
  damping: number;
  mass: number;
}

export const CARET_PRESETS: Readonly<Record<CaretPreset, SpringParams>> = {
  crisp: { stiffness: 920, damping: 54, mass: 0.72 },
  fluid: { stiffness: 460, damping: 34, mass: 0.85 },
  instant: { stiffness: 10000, damping: 200, mass: 1 },
};

/**
 * Frame-rate independent 2D damped spring-damper solver.
 * Drives GPU-composited transform: translate3d(x, y, 0) for caret and fingertip guide.
 */
export class Spring2D {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  targetX: number;
  targetY: number;
  private params: SpringParams;
  private settled = true;

  constructor(initialX = 0, initialY = 0, params: SpringParams = CARET_PRESETS.fluid) {
    this.x = initialX;
    this.y = initialY;
    this.targetX = initialX;
    this.targetY = initialY;
    this.params = params;
  }

  setParams(params: SpringParams): void {
    this.params = params;
  }

  snap(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.vx = 0;
    this.vy = 0;
    this.settled = true;
  }

  setTarget(x: number, y: number, instant = false): void {
    this.targetX = x;
    this.targetY = y;
    if (instant || this.params.stiffness >= 5000) {
      this.snap(x, y);
      return;
    }
    this.settled = false;
  }

  get isSettled(): boolean {
    return this.settled;
  }

  /**
   * Advances simulation by dtSeconds using fixed sub-steps for stability at any refresh rate.
   * Returns true if position changed and requires a DOM transform flush.
   */
  step(dtSeconds: number): boolean {
    if (this.settled) return false;
    const clampedDt = Math.min(Math.max(dtSeconds, 0), 0.05);
    if (clampedDt <= 0) return false;

    const { stiffness, damping, mass } = this.params;
    const maxSubStep = 1 / 240;
    let remaining = clampedDt;

    while (remaining > 0) {
      const h = Math.min(remaining, maxSubStep);
      const ax = (-stiffness * (this.x - this.targetX) - damping * this.vx) / mass;
      const ay = (-stiffness * (this.y - this.targetY) - damping * this.vy) / mass;
      this.vx += ax * h;
      this.vy += ay * h;
      this.x += this.vx * h;
      this.y += this.vy * h;
      remaining -= h;
    }

    const dx = Math.abs(this.targetX - this.x);
    const dy = Math.abs(this.targetY - this.y);
    const speed = Math.hypot(this.vx, this.vy);

    if (dx < 0.08 && dy < 0.08 && speed < 0.8) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.vx = 0;
      this.vy = 0;
      this.settled = true;
    }

    return true;
  }
}
