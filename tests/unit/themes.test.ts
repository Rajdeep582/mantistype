import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

describe('design tokens WCAG AA contrast audit', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
  const themes = ['obsidian', 'paper', 'graphite', 'matcha', 'nordic-mist', 'amber-terminal'];

  for (const theme of themes) {
    it(`theme "${theme}" meets WCAG AA >= 4.5:1 for primary, muted, dim, accent, and error text`, () => {
      const regex = new RegExp(`html\\[data-theme=['"]${theme}['"]\\]\\s*\\{([^}]+)\\}`);
      const match = css.match(regex);
      expect(match, `Missing theme block for ${theme}`).not.toBeNull();
      const body = match![1]!;

      const getVar = (name: string): string => {
        const m = body.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
        expect(m, `Missing ${name} in ${theme}`).not.toBeNull();
        return m![1]!;
      };

      const bg = getVar('--bg');
      const text = getVar('--text');
      const textDim = getVar('--text-dim');
      const textMuted = getVar('--text-muted');
      const accent = getVar('--accent');
      const accentInk = getVar('--accent-ink');
      const error = getVar('--error');

      expect(contrastRatio(bg, text), `${theme} text`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(bg, textMuted), `${theme} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(bg, textDim), `${theme} dim`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(bg, accent), `${theme} accent`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, accentInk), `${theme} accent-ink`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(bg, error), `${theme} error`).toBeGreaterThanOrEqual(4.5);
    });
  }
});
