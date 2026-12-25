import type { FingerId, HandSide } from '../types.ts';

/**
 * Physical key code -> canonical touch-typing finger mapping (ANSI & ISO).
 * Based on physical key position so layout swaps (Colemak/Dvorak/AZERTY/QWERTZ)
 * automatically keep exact anatomical finger assignments.
 */
const CODE_TO_FINGER: Readonly<Record<string, FingerId>> = {
  // Number row
  Backquote: 'l-pinky',
  Digit1: 'l-pinky',
  Digit2: 'l-ring',
  Digit3: 'l-middle',
  Digit4: 'l-index',
  Digit5: 'l-index',
  Digit6: 'r-index',
  Digit7: 'r-index',
  Digit8: 'r-middle',
  Digit9: 'r-ring',
  Digit0: 'r-pinky',
  Minus: 'r-pinky',
  Equal: 'r-pinky',
  Backspace: 'r-pinky',

  // Top alpha row
  Tab: 'l-pinky',
  KeyQ: 'l-pinky',
  KeyW: 'l-ring',
  KeyE: 'l-middle',
  KeyR: 'l-index',
  KeyT: 'l-index',
  KeyY: 'r-index',
  KeyU: 'r-index',
  KeyI: 'r-middle',
  KeyO: 'r-ring',
  KeyP: 'r-pinky',
  BracketLeft: 'r-pinky',
  BracketRight: 'r-pinky',
  Backslash: 'r-pinky',

  // Home row
  CapsLock: 'l-pinky',
  KeyA: 'l-pinky',
  KeyS: 'l-ring',
  KeyD: 'l-middle',
  KeyF: 'l-index',
  KeyG: 'l-index',
  KeyH: 'r-index',
  KeyJ: 'r-index',
  KeyK: 'r-middle',
  KeyL: 'r-ring',
  Semicolon: 'r-pinky',
  Quote: 'r-pinky',
  IntlHash: 'r-pinky',
  Enter: 'r-pinky',

  // Bottom row
  ShiftLeft: 'l-pinky',
  IntlBackslash: 'l-pinky',
  KeyZ: 'l-pinky',
  KeyX: 'l-ring',
  KeyC: 'l-middle',
  KeyV: 'l-index',
  KeyB: 'l-index',
  KeyN: 'r-index',
  KeyM: 'r-index',
  Comma: 'r-middle',
  Period: 'r-ring',
  Slash: 'r-pinky',
  ShiftRight: 'r-pinky',

  // Modifiers & Space
  ControlLeft: 'l-pinky',
  MetaLeft: 'l-thumb',
  AltLeft: 'l-thumb',
  Space: 'r-thumb',
  AltRight: 'r-thumb',
  MetaRight: 'r-thumb',
  ControlRight: 'r-pinky',
};

export const HOME_KEY_BY_FINGER: Readonly<Record<FingerId, string>> = {
  'l-pinky': 'KeyA',
  'l-ring': 'KeyS',
  'l-middle': 'KeyD',
  'l-index': 'KeyF',
  'l-thumb': 'Space',
  'r-thumb': 'Space',
  'r-index': 'KeyJ',
  'r-middle': 'KeyK',
  'r-ring': 'KeyL',
  'r-pinky': 'Semicolon',
};

export const FINGER_COLOR_VAR: Readonly<Record<FingerId, string>> = {
  'l-pinky': 'var(--finger-l-pinky)',
  'l-ring': 'var(--finger-l-ring)',
  'l-middle': 'var(--finger-l-middle)',
  'l-index': 'var(--finger-l-index)',
  'l-thumb': 'var(--finger-thumb)',
  'r-thumb': 'var(--finger-thumb)',
  'r-index': 'var(--finger-r-index)',
  'r-middle': 'var(--finger-r-middle)',
  'r-ring': 'var(--finger-r-ring)',
  'r-pinky': 'var(--finger-r-pinky)',
};

export const ALL_FINGERS: readonly FingerId[] = [
  'l-pinky',
  'l-ring',
  'l-middle',
  'l-index',
  'l-thumb',
  'r-thumb',
  'r-index',
  'r-middle',
  'r-ring',
  'r-pinky',
];

export function getFingerHand(finger: FingerId): HandSide {
  return finger.startsWith('l-') ? 'left' : 'right';
}

export function getFingerForCode(code: string, lastHand: HandSide | null = null): FingerId | null {
  if (code === 'Space') {
    // Alternate opposite thumb for ergonomic flow: left-hand char -> right thumb; right-hand -> left thumb
    return lastHand === 'right' ? 'l-thumb' : 'r-thumb';
  }
  return CODE_TO_FINGER[code] ?? null;
}

export function getHandForCode(code: string, lastHand: HandSide | null = null): HandSide | null {
  const finger = getFingerForCode(code, lastHand);
  return finger ? getFingerHand(finger) : null;
}

/**
 * Opposite-hand Shift rule:
 * - Target key on left hand -> ShiftRight (r-pinky)
 * - Target key on right hand -> ShiftLeft (l-pinky)
 */
export function getOppositeShift(targetCode: string): {
  shiftCode: 'ShiftLeft' | 'ShiftRight';
  shiftFinger: FingerId;
} {
  const hand = getHandForCode(targetCode);
  if (hand === 'left') {
    return { shiftCode: 'ShiftRight', shiftFinger: 'r-pinky' };
  }
  return { shiftCode: 'ShiftLeft', shiftFinger: 'l-pinky' };
}

export function getStereoPanForFinger(finger: FingerId): number {
  switch (finger) {
    case 'l-pinky':
      return -0.5;
    case 'l-ring':
      return -0.35;
    case 'l-middle':
      return -0.22;
    case 'l-index':
      return -0.1;
    case 'l-thumb':
      return -0.05;
    case 'r-thumb':
      return 0.05;
    case 'r-index':
      return 0.1;
    case 'r-middle':
      return 0.22;
    case 'r-ring':
      return 0.35;
    case 'r-pinky':
      return 0.5;
  }
}
