import { describe, expect, it } from 'vitest';
import { SWITCH_PROFILES } from '../../src/audio/profiles.ts';
import { getStereoPanForCode } from '../../src/engine/layout.ts';

describe('procedural Web Audio switch profile safety', () => {
  const profiles = Object.values(SWITCH_PROFILES);

  it('defines all 5 sculpted mechanical profiles with safe bounded parameters', () => {
    expect(profiles.map((p) => p.id)).toEqual([
      'thock',
      'tactile',
      'clicky',
      'silent-cream',
      'typewriter',
    ]);

    for (const p of profiles) {
      const nums = [
        p.noiseFreqHz,
        p.noiseQ,
        p.noiseGain,
        p.noiseDecaySec,
        p.bodyStartHz,
        p.bodyEndHz,
        p.bodyGain,
        p.bodyDecaySec,
        p.pingFreqHz,
        p.pingGain,
        p.pingDecaySec,
        p.spacePitchMult,
        p.modPitchMult,
        p.releaseGain,
        p.releaseFreqHz,
        p.pitchJitter,
        p.gainJitter,
      ];
      for (const n of nums) {
        expect(Number.isFinite(n), `${p.id} non-finite`).toBe(true);
        expect(n, `${p.id} negative`).toBeGreaterThanOrEqual(0);
      }

      // Bounded frequencies and gains (no clipping / invalid exponentialRampToValueAtTime(0))
      expect(p.noiseFreqHz).toBeGreaterThan(20);
      expect(p.noiseFreqHz).toBeLessThan(20000);
      expect(p.bodyStartHz).toBeGreaterThanOrEqual(p.bodyEndHz);
      expect(p.bodyEndHz).toBeGreaterThan(20);
      expect(p.noiseGain).toBeLessThanOrEqual(1);
      expect(p.bodyGain).toBeLessThanOrEqual(1);
      expect(p.pingGain).toBeLessThanOrEqual(0.5);
      expect(p.releaseGain).toBeLessThanOrEqual(0.5);
      expect(p.pitchJitter).toBeLessThanOrEqual(0.2);
      expect(p.gainJitter).toBeLessThanOrEqual(0.25);
    }
  });

  it('pans left-edge keys negatively and right-edge keys positively within [-0.55, 0.55]', () => {
    const q = getStereoPanForCode('KeyQ');
    const g = getStereoPanForCode('KeyG');
    const p = getStereoPanForCode('KeyP');
    const space = getStereoPanForCode('Space');

    expect(q).toBeLessThan(0);
    expect(p).toBeGreaterThan(0);
    expect(Math.abs(g)).toBeLessThan(Math.abs(q));
    expect(Math.abs(space)).toBeLessThan(0.2);
    for (const code of [
      'Backquote',
      'KeyQ',
      'KeyA',
      'KeyZ',
      'Space',
      'KeyP',
      'Enter',
      'Backspace',
    ]) {
      const pan = getStereoPanForCode(code);
      expect(pan).toBeGreaterThanOrEqual(-0.55);
      expect(pan).toBeLessThanOrEqual(0.55);
    }
  });
});
