import { describe, expect, it } from 'vitest';
import { getFingerForCode, getOppositeShift } from '../../src/engine/fingerMap.ts';
import {
  BUILTIN_LAYOUTS,
  buildCharLookup,
  getPhysicalKeys,
  resolveTargetKeyHint,
} from '../../src/engine/layout.ts';

describe('keyboard layouts, geometry & finger mapping', () => {
  it('contains ANSI and ISO physical geometries with F/J tactile bumps', () => {
    const ansi = getPhysicalKeys('ansi');
    const iso = getPhysicalKeys('iso');
    expect(ansi.find((k) => k.code === 'KeyF')?.bump).toBe(true);
    expect(ansi.find((k) => k.code === 'KeyJ')?.bump).toBe(true);
    expect(iso.find((k) => k.code === 'Enter')?.isoEnter).toBe(true);
    expect(iso.find((k) => k.code === 'IntlBackslash')).toBeDefined();
    expect(ansi.find((k) => k.code === 'Space')?.w).toBeCloseTo(6.25, 2);
  });

  it('enforces opposite-hand Shift mapping for uppercase letters & symbols', () => {
    const qwertyLookup = buildCharLookup(BUILTIN_LAYOUTS.qwerty);

    // 'A' is left pinky -> ShiftRight (r-pinky)
    const capA = resolveTargetKeyHint('A', qwertyLookup);
    expect(capA.code).toBe('KeyA');
    expect(capA.needsShift).toBe(true);
    expect(capA.shiftCode).toBe('ShiftRight');
    expect(capA.shiftFinger).toBe('r-pinky');

    // 'J' is right index -> ShiftLeft (l-pinky)
    const capJ = resolveTargetKeyHint('J', qwertyLookup);
    expect(capJ.code).toBe('KeyJ');
    expect(capJ.needsShift).toBe(true);
    expect(capJ.shiftCode).toBe('ShiftLeft');
    expect(capJ.shiftFinger).toBe('l-pinky');

    // '!' is Shift+Digit1 (left hand) -> ShiftRight
    const bang = resolveTargetKeyHint('!', qwertyLookup);
    expect(bang.code).toBe('Digit1');
    expect(bang.needsShift).toBe(true);
    expect(bang.shiftCode).toBe('ShiftRight');

    expect(getOppositeShift('KeyF').shiftCode).toBe('ShiftRight');
    expect(getOppositeShift('KeyK').shiftCode).toBe('ShiftLeft');
  });

  it('alternates Spacebar thumb based on preceding hand', () => {
    expect(getFingerForCode('Space', 'left')).toBe('r-thumb');
    expect(getFingerForCode('Space', 'right')).toBe('l-thumb');
  });

  it('translates Colemak, Colemak-DH, Dvorak, AZERTY, and QWERTZ accurately', () => {
    const colemak = buildCharLookup(BUILTIN_LAYOUTS.colemak);
    expect(resolveTargetKeyHint('f', colemak).code).toBe('KeyE');
    expect(resolveTargetKeyHint('n', colemak).code).toBe('KeyJ');

    const colemakDh = buildCharLookup(BUILTIN_LAYOUTS['colemak-dh']);
    expect(resolveTargetKeyHint('m', colemakDh).code).toBe('KeyH');
    expect(resolveTargetKeyHint('b', colemakDh).code).toBe('KeyT');

    const dvorak = buildCharLookup(BUILTIN_LAYOUTS.dvorak);
    expect(resolveTargetKeyHint('e', dvorak).code).toBe('KeyD');
    expect(resolveTargetKeyHint('h', dvorak).code).toBe('KeyJ');

    const azerty = buildCharLookup(BUILTIN_LAYOUTS.azerty);
    expect(resolveTargetKeyHint('a', azerty).code).toBe('KeyQ');
    expect(resolveTargetKeyHint('z', azerty).code).toBe('KeyW');

    const qwertz = buildCharLookup(BUILTIN_LAYOUTS.qwertz);
    expect(resolveTargetKeyHint('z', qwertz).code).toBe('KeyY');
    expect(resolveTargetKeyHint('y', qwertz).code).toBe('KeyZ');
  });
});
