import type { HandSide, KeyboardGeometry, LayoutId, TargetKeyHint } from '../types.ts';
import { getFingerForCode, getHandForCode, getOppositeShift } from './fingerMap.ts';

export interface PhysicalKeyDef {
  code: string;
  row: number;
  x: number; // in keycap units (1u = standard alpha key)
  y: number;
  w: number;
  h: number;
  /** Pan position across physical chassis: -0.55 (left edge) to +0.55 (right edge) */
  pan: number;
  /** Non-character label for special keys */
  label?: string;
  /** Optional SVG custom polygon path for ISO Enter L-shape */
  isoEnter?: boolean;
  /** Tactile homing bump indicator (F & J) */
  bump?: boolean;
}

export interface KeyLegend {
  base: string;
  shift: string;
}

export type LayoutKeyMap = Readonly<Record<string, KeyLegend>>;

const GAP = 0.14;
const ROW_STEP = 1 + GAP;
export const KB_WIDTH_UNITS = 15 + 14 * GAP; // Standard 60% width (15u total key widths + gaps)
export const KB_HEIGHT_UNITS = 5 + 4 * GAP;

function makeRow(
  rowIndex: number,
  specs: Array<{ code: string; w?: number; label?: string; bump?: boolean }>,
): PhysicalKeyDef[] {
  const y = rowIndex * ROW_STEP;
  let cursor = 0;
  const result: PhysicalKeyDef[] = [];
  for (const spec of specs) {
    const w = spec.w ?? 1;
    const center = cursor + w / 2;
    const pan = (center / 15 - 0.5) * 1.1; // -0.55 to +0.55
    result.push({
      code: spec.code,
      row: rowIndex,
      x: cursor,
      y,
      w,
      h: 1,
      pan: Math.max(-0.55, Math.min(0.55, pan)),
      label: spec.label,
      bump: spec.bump,
    });
    cursor += w + GAP;
  }
  return result;
}

/**
 * Exact 60% ANSI physical chassis geometry (clean, calm, laptop-grade silhouette).
 * Total width normalized to match KB_WIDTH_UNITS.
 */
function buildAnsiKeys(): PhysicalKeyDef[] {
  const row0 = makeRow(0, [
    { code: 'Backquote' },
    { code: 'Digit1' },
    { code: 'Digit2' },
    { code: 'Digit3' },
    { code: 'Digit4' },
    { code: 'Digit5' },
    { code: 'Digit6' },
    { code: 'Digit7' },
    { code: 'Digit8' },
    { code: 'Digit9' },
    { code: 'Digit0' },
    { code: 'Minus' },
    { code: 'Equal' },
    { code: 'Backspace', w: 2, label: '⌫' },
  ]);

  const row1 = makeRow(1, [
    { code: 'Tab', w: 1.5, label: 'tab' },
    { code: 'KeyQ' },
    { code: 'KeyW' },
    { code: 'KeyE' },
    { code: 'KeyR' },
    { code: 'KeyT' },
    { code: 'KeyY' },
    { code: 'KeyU' },
    { code: 'KeyI' },
    { code: 'KeyO' },
    { code: 'KeyP' },
    { code: 'BracketLeft' },
    { code: 'BracketRight' },
    { code: 'Backslash', w: 1.5 },
  ]);

  const row2 = makeRow(2, [
    { code: 'CapsLock', w: 1.75, label: 'caps' },
    { code: 'KeyA' },
    { code: 'KeyS' },
    { code: 'KeyD' },
    { code: 'KeyF', bump: true },
    { code: 'KeyG' },
    { code: 'KeyH' },
    { code: 'KeyJ', bump: true },
    { code: 'KeyK' },
    { code: 'KeyL' },
    { code: 'Semicolon' },
    { code: 'Quote' },
    { code: 'Enter', w: 2.25, label: '⏎' },
  ]);

  const row3 = makeRow(3, [
    { code: 'ShiftLeft', w: 2.25, label: '⇧' },
    { code: 'KeyZ' },
    { code: 'KeyX' },
    { code: 'KeyC' },
    { code: 'KeyV' },
    { code: 'KeyB' },
    { code: 'KeyN' },
    { code: 'KeyM' },
    { code: 'Comma' },
    { code: 'Period' },
    { code: 'Slash' },
    { code: 'ShiftRight', w: 2.75, label: '⇧' },
  ]);

  const row4 = makeRow(4, [
    { code: 'ControlLeft', w: 1.25, label: 'ctrl' },
    { code: 'MetaLeft', w: 1.25, label: '◆' },
    { code: 'AltLeft', w: 1.25, label: 'alt' },
    { code: 'Space', w: 6.25, label: '' },
    { code: 'AltRight', w: 1.25, label: 'alt' },
    { code: 'MetaRight', w: 1.25, label: '◆' },
    { code: 'ControlRight', w: 2.5, label: 'ctrl' },
  ]);

  // Adjust final key in each row to align flush right edge cleanly
  const targetRight = getRowRight(row0);
  alignRightEdge(row1, targetRight);
  alignRightEdge(row2, targetRight);
  alignRightEdge(row3, targetRight);
  alignRightEdge(row4, targetRight);

  return [...row0, ...row1, ...row2, ...row3, ...row4];
}

function getRowRight(row: PhysicalKeyDef[]): number {
  const last = row[row.length - 1];
  return last ? last.x + last.w : KB_WIDTH_UNITS;
}

function alignRightEdge(row: PhysicalKeyDef[], targetRight: number): void {
  const last = row[row.length - 1];
  if (!last) return;
  last.w = Math.max(0.8, targetRight - last.x);
}

/**
 * 60% ISO geometry: tall L-shaped Enter, 1.25u Left Shift + IntlBackslash, IntlHash on home row.
 */
function buildIsoKeys(): PhysicalKeyDef[] {
  const row0 = makeRow(0, [
    { code: 'Backquote' },
    { code: 'Digit1' },
    { code: 'Digit2' },
    { code: 'Digit3' },
    { code: 'Digit4' },
    { code: 'Digit5' },
    { code: 'Digit6' },
    { code: 'Digit7' },
    { code: 'Digit8' },
    { code: 'Digit9' },
    { code: 'Digit0' },
    { code: 'Minus' },
    { code: 'Equal' },
    { code: 'Backspace', w: 2, label: '⌫' },
  ]);

  const targetRight = getRowRight(row0);

  const row1 = makeRow(1, [
    { code: 'Tab', w: 1.5, label: 'tab' },
    { code: 'KeyQ' },
    { code: 'KeyW' },
    { code: 'KeyE' },
    { code: 'KeyR' },
    { code: 'KeyT' },
    { code: 'KeyY' },
    { code: 'KeyU' },
    { code: 'KeyI' },
    { code: 'KeyO' },
    { code: 'KeyP' },
    { code: 'BracketLeft' },
    { code: 'BracketRight' },
  ]);

  const enterX = getRowRight(row1) + GAP;
  const enterW = Math.max(1.2, targetRight - enterX);
  const isoEnter: PhysicalKeyDef = {
    code: 'Enter',
    row: 1,
    x: enterX,
    y: ROW_STEP,
    w: enterW,
    h: 2 + GAP,
    pan: 0.52,
    label: '⏎',
    isoEnter: true,
  };

  const row2 = makeRow(2, [
    { code: 'CapsLock', w: 1.75, label: 'caps' },
    { code: 'KeyA' },
    { code: 'KeyS' },
    { code: 'KeyD' },
    { code: 'KeyF', bump: true },
    { code: 'KeyG' },
    { code: 'KeyH' },
    { code: 'KeyJ', bump: true },
    { code: 'KeyK' },
    { code: 'KeyL' },
    { code: 'Semicolon' },
    { code: 'Quote' },
    { code: 'Backslash' },
  ]);
  // Align ISO Backslash/Hash right up to the Enter lower stem
  const lastR2 = row2[row2.length - 1];
  if (lastR2) {
    lastR2.w = Math.max(0.9, targetRight - 1.25 - GAP - lastR2.x);
  }

  const row3 = makeRow(3, [
    { code: 'ShiftLeft', w: 1.25, label: '⇧' },
    { code: 'IntlBackslash', w: 1 },
    { code: 'KeyZ' },
    { code: 'KeyX' },
    { code: 'KeyC' },
    { code: 'KeyV' },
    { code: 'KeyB' },
    { code: 'KeyN' },
    { code: 'KeyM' },
    { code: 'Comma' },
    { code: 'Period' },
    { code: 'Slash' },
    { code: 'ShiftRight', w: 2.75, label: '⇧' },
  ]);
  alignRightEdge(row3, targetRight);

  const row4 = makeRow(4, [
    { code: 'ControlLeft', w: 1.25, label: 'ctrl' },
    { code: 'MetaLeft', w: 1.25, label: '◆' },
    { code: 'AltLeft', w: 1.25, label: 'alt' },
    { code: 'Space', w: 6.25, label: '' },
    { code: 'AltRight', w: 1.25, label: 'alt' },
    { code: 'MetaRight', w: 1.25, label: '◆' },
    { code: 'ControlRight', w: 2.5, label: 'ctrl' },
  ]);
  alignRightEdge(row4, targetRight);

  return [...row0, ...row1, isoEnter, ...row2, ...row3, ...row4];
}

const ANSI_KEYS: readonly PhysicalKeyDef[] = buildAnsiKeys();
const ISO_KEYS: readonly PhysicalKeyDef[] = buildIsoKeys();

export const CHASSIS_VIEW_WIDTH = getRowRight(ANSI_KEYS.slice(0, 14));
export const CHASSIS_VIEW_HEIGHT = KB_HEIGHT_UNITS;

export function getPhysicalKeys(geometry: KeyboardGeometry): readonly PhysicalKeyDef[] {
  return geometry === 'iso' ? ISO_KEYS : ANSI_KEYS;
}

export function getKeyDefByCode(
  code: string,
  geometry: KeyboardGeometry = 'ansi',
): PhysicalKeyDef | undefined {
  const list = getPhysicalKeys(geometry);
  for (let i = 0; i < list.length; i++) {
    const k = list[i];
    if (k && k.code === code) return k;
  }
  return undefined;
}

export function getStereoPanForCode(code: string): number {
  const def = getKeyDefByCode(code, 'ansi');
  return def ? def.pan : 0;
}

/* Built-in Layout Legend Maps */
const QWERTY_BASE: LayoutKeyMap = {
  Backquote: { base: '`', shift: '~' },
  Digit1: { base: '1', shift: '!' },
  Digit2: { base: '2', shift: '@' },
  Digit3: { base: '3', shift: '#' },
  Digit4: { base: '4', shift: '$' },
  Digit5: { base: '5', shift: '%' },
  Digit6: { base: '6', shift: '^' },
  Digit7: { base: '7', shift: '&' },
  Digit8: { base: '8', shift: '*' },
  Digit9: { base: '9', shift: '(' },
  Digit0: { base: '0', shift: ')' },
  Minus: { base: '-', shift: '_' },
  Equal: { base: '=', shift: '+' },
  KeyQ: { base: 'q', shift: 'Q' },
  KeyW: { base: 'w', shift: 'W' },
  KeyE: { base: 'e', shift: 'E' },
  KeyR: { base: 'r', shift: 'R' },
  KeyT: { base: 't', shift: 'T' },
  KeyY: { base: 'y', shift: 'Y' },
  KeyU: { base: 'u', shift: 'U' },
  KeyI: { base: 'i', shift: 'I' },
  KeyO: { base: 'o', shift: 'O' },
  KeyP: { base: 'p', shift: 'P' },
  BracketLeft: { base: '[', shift: '{' },
  BracketRight: { base: ']', shift: '}' },
  Backslash: { base: '\\', shift: '|' },
  IntlBackslash: { base: '\\', shift: '|' },
  KeyA: { base: 'a', shift: 'A' },
  KeyS: { base: 's', shift: 'S' },
  KeyD: { base: 'd', shift: 'D' },
  KeyF: { base: 'f', shift: 'F' },
  KeyG: { base: 'g', shift: 'G' },
  KeyH: { base: 'h', shift: 'H' },
  KeyJ: { base: 'j', shift: 'J' },
  KeyK: { base: 'k', shift: 'K' },
  KeyL: { base: 'l', shift: 'L' },
  Semicolon: { base: ';', shift: ':' },
  Quote: { base: "'", shift: '"' },
  KeyZ: { base: 'z', shift: 'Z' },
  KeyX: { base: 'x', shift: 'X' },
  KeyC: { base: 'c', shift: 'C' },
  KeyV: { base: 'v', shift: 'V' },
  KeyB: { base: 'b', shift: 'B' },
  KeyN: { base: 'n', shift: 'N' },
  KeyM: { base: 'm', shift: 'M' },
  Comma: { base: ',', shift: '<' },
  Period: { base: '.', shift: '>' },
  Slash: { base: '/', shift: '?' },
  Space: { base: ' ', shift: ' ' },
};

function pair(base: string, shift?: string): KeyLegend {
  return { base, shift: shift ?? base.toUpperCase() };
}

const COLEMAK_MAP: LayoutKeyMap = {
  ...QWERTY_BASE,
  KeyE: pair('f'),
  KeyR: pair('p'),
  KeyT: pair('g'),
  KeyY: pair('j'),
  KeyU: pair('l'),
  KeyI: pair('u'),
  KeyO: pair('y'),
  KeyP: { base: ';', shift: ':' },
  KeyS: pair('r'),
  KeyD: pair('s'),
  KeyF: pair('t'),
  KeyG: pair('d'),
  KeyJ: pair('n'),
  KeyK: pair('e'),
  KeyL: pair('i'),
  Semicolon: pair('o'),
  KeyN: pair('k'),
};

const COLEMAK_DH_MAP: LayoutKeyMap = {
  ...COLEMAK_MAP,
  KeyT: pair('b'),
  KeyG: pair('g'),
  KeyZ: pair('x'),
  KeyX: pair('c'),
  KeyC: pair('d'),
  KeyV: pair('v'),
  KeyB: pair('z'),
  KeyM: pair('m'),
  KeyN: pair('h'),
  KeyH: pair('k'),
};

// Fix Colemak-DH canonical matrix accurately (Mod-DH ANSI):
// Row 1: q w f p b | j l u y ;
// Row 2: a r s t g | m n e i o
// Row 3: z x c d v | k h , . /
const COLEMAK_DH_CANONICAL: LayoutKeyMap = {
  ...QWERTY_BASE,
  KeyE: pair('f'),
  KeyR: pair('p'),
  KeyT: pair('b'),
  KeyY: pair('j'),
  KeyU: pair('l'),
  KeyI: pair('u'),
  KeyO: pair('y'),
  KeyP: { base: ';', shift: ':' },
  KeyS: pair('r'),
  KeyD: pair('s'),
  KeyF: pair('t'),
  KeyG: pair('g'),
  KeyH: pair('m'),
  KeyJ: pair('n'),
  KeyK: pair('e'),
  KeyL: pair('i'),
  Semicolon: pair('o'),
  KeyZ: pair('z'),
  KeyX: pair('x'),
  KeyC: pair('c'),
  KeyV: pair('d'),
  KeyB: pair('v'),
  KeyN: pair('k'),
  KeyM: pair('h'),
};

// Avoid unused lint warning while keeping clean canonical reference
void COLEMAK_DH_MAP;

const DVORAK_MAP: LayoutKeyMap = {
  ...QWERTY_BASE,
  Minus: { base: '[', shift: '{' },
  Equal: { base: ']', shift: '}' },
  KeyQ: { base: "'", shift: '"' },
  KeyW: { base: ',', shift: '<' },
  KeyE: { base: '.', shift: '>' },
  KeyR: pair('p'),
  KeyT: pair('y'),
  KeyY: pair('f'),
  KeyU: pair('g'),
  KeyI: pair('c'),
  KeyO: pair('r'),
  KeyP: pair('l'),
  BracketLeft: { base: '/', shift: '?' },
  BracketRight: { base: '=', shift: '+' },
  KeyA: pair('a'),
  KeyS: pair('o'),
  KeyD: pair('e'),
  KeyF: pair('u'),
  KeyG: pair('i'),
  KeyH: pair('d'),
  KeyJ: pair('h'),
  KeyK: pair('t'),
  KeyL: pair('n'),
  Semicolon: pair('s'),
  Quote: { base: '-', shift: '_' },
  KeyZ: { base: ';', shift: ':' },
  KeyX: pair('q'),
  KeyC: pair('j'),
  KeyV: pair('k'),
  KeyB: pair('x'),
  KeyN: pair('b'),
  KeyM: pair('m'),
  Comma: pair('w'),
  Period: pair('v'),
  Slash: pair('z'),
};

const AZERTY_MAP: LayoutKeyMap = {
  ...QWERTY_BASE,
  Digit1: { base: '&', shift: '1' },
  Digit2: { base: 'é', shift: '2' },
  Digit3: { base: '"', shift: '3' },
  Digit4: { base: "'", shift: '4' },
  Digit5: { base: '(', shift: '5' },
  Digit6: { base: '-', shift: '6' },
  Digit7: { base: 'è', shift: '7' },
  Digit8: { base: '_', shift: '8' },
  Digit9: { base: 'ç', shift: '9' },
  Digit0: { base: 'à', shift: '0' },
  Minus: { base: ')', shift: '°' },
  Equal: { base: '=', shift: '+' },
  KeyQ: pair('a'),
  KeyW: pair('z'),
  KeyA: pair('q'),
  Semicolon: pair('m'),
  Quote: { base: 'ù', shift: '%' },
  KeyZ: pair('w'),
  KeyM: { base: ',', shift: '?' },
  Comma: { base: ';', shift: '.' },
  Period: { base: ':', shift: '/' },
  Slash: { base: '!', shift: '§' },
  BracketLeft: { base: '^', shift: '¨' },
  BracketRight: { base: '$', shift: '£' },
  Backslash: { base: '*', shift: 'µ' },
};

const QWERTZ_MAP: LayoutKeyMap = {
  ...QWERTY_BASE,
  KeyY: pair('z'),
  KeyZ: pair('y'),
  Minus: { base: 'ß', shift: '?' },
  Equal: { base: '´', shift: '`' },
  BracketLeft: { base: 'ü', shift: 'Ü' },
  BracketRight: { base: '+', shift: '*' },
  Semicolon: { base: 'ö', shift: 'Ö' },
  Quote: { base: 'ä', shift: 'Ä' },
  Backslash: { base: '#', shift: "'" },
  Comma: { base: ',', shift: ';' },
  Period: { base: '.', shift: ':' },
  Slash: { base: '-', shift: '_' },
  IntlBackslash: { base: '<', shift: '>' },
};

export const BUILTIN_LAYOUTS: Readonly<Record<LayoutId, LayoutKeyMap>> = {
  qwerty: QWERTY_BASE,
  colemak: COLEMAK_MAP,
  'colemak-dh': COLEMAK_DH_CANONICAL,
  dvorak: DVORAK_MAP,
  azerty: AZERTY_MAP,
  qwertz: QWERTZ_MAP,
};

export const LAYOUT_LABELS: Readonly<Record<LayoutId, string>> = {
  qwerty: 'QWERTY',
  colemak: 'Colemak',
  'colemak-dh': 'Colemak-DH',
  dvorak: 'Dvorak',
  azerty: 'AZERTY',
  qwertz: 'QWERTZ',
};

interface BrowserKeyboardLayoutMap {
  get(key: string): string | undefined;
  entries(): IterableIterator<[string, string]>;
}

interface NavigatorWithKeyboard extends Navigator {
  keyboard?: {
    getLayoutMap?: () => Promise<BrowserKeyboardLayoutMap>;
  };
}

/**
 * Progressive enhancement via navigator.keyboard.getLayoutMap().
 * Falls back silently if unsupported or blocked by iframe/permissions.
 */
export async function readSystemLayoutMap(
  baseLayout: LayoutId = 'qwerty',
): Promise<LayoutKeyMap | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as NavigatorWithKeyboard;
  if (!nav.keyboard || typeof nav.keyboard.getLayoutMap !== 'function') {
    return null;
  }
  try {
    const map = await nav.keyboard.getLayoutMap();
    const merged: Record<string, KeyLegend> = { ...BUILTIN_LAYOUTS[baseLayout] };
    for (const [code, value] of map.entries()) {
      if (value && value.length === 1) {
        const existing = merged[code];
        merged[code] = {
          base: value.toLowerCase(),
          shift:
            existing && existing.base === value.toLowerCase()
              ? existing.shift
              : value.toUpperCase(),
        };
      }
    }
    return merged;
  } catch {
    return null;
  }
}

export interface ReverseLookupEntry {
  code: string;
  needsShift: boolean;
}

/**
 * Builds reverse char -> physical key lookup table for fast O(1) anticipatory lighting.
 */
export function buildCharLookup(layoutMap: LayoutKeyMap): Map<string, ReverseLookupEntry> {
  const table = new Map<string, ReverseLookupEntry>();
  for (const [code, legend] of Object.entries(layoutMap)) {
    // Prefer standard keys over Intl duplicates when both produce the same char
    if (legend.base && !table.has(legend.base)) {
      table.set(legend.base, { code, needsShift: false });
    }
    if (legend.shift && legend.shift !== legend.base && !table.has(legend.shift)) {
      table.set(legend.shift, { code, needsShift: true });
    }
  }
  table.set(' ', { code: 'Space', needsShift: false });
  table.set('\n', { code: 'Enter', needsShift: false });
  table.set('\t', { code: 'Tab', needsShift: false });
  return table;
}

/**
 * Translates a physical key press (or logical char) to the layout-expected character
 * when software layout remapping is used, while allowing real OS layout input directly.
 */
export function resolveTargetKeyHint(
  char: string,
  lookup: Map<string, ReverseLookupEntry>,
  lastHand: HandSide | null = null,
): TargetKeyHint {
  if (!char) {
    return {
      code: null,
      char: '',
      needsShift: false,
      shiftCode: null,
      shiftFinger: null,
      finger: null,
      hand: null,
    };
  }

  const entry = lookup.get(char);
  if (!entry) {
    return {
      code: null,
      char,
      needsShift: false,
      shiftCode: null,
      shiftFinger: null,
      finger: null,
      hand: null,
    };
  }

  const finger = getFingerForCode(entry.code, lastHand);
  const hand = getHandForCode(entry.code, lastHand);
  const shiftInfo = entry.needsShift ? getOppositeShift(entry.code) : null;

  return {
    code: entry.code,
    char,
    needsShift: entry.needsShift,
    shiftCode: shiftInfo?.shiftCode ?? null,
    shiftFinger: shiftInfo?.shiftFinger ?? null,
    finger,
    hand,
  };
}

/**
 * Formats a compact uppercase display legend for keycaps.
 */
export function formatKeyLegend(def: PhysicalKeyDef, layoutMap: LayoutKeyMap): KeyLegend {
  if (def.label !== undefined) {
    return { base: def.label, shift: '' };
  }
  const legend = layoutMap[def.code];
  if (!legend) return { base: '', shift: '' };
  const isLetter =
    legend.base.length === 1 &&
    legend.base !== legend.shift &&
    legend.shift === legend.base.toUpperCase();
  return isLetter
    ? { base: legend.base.toUpperCase(), shift: '' }
    : { base: legend.base, shift: legend.shift === legend.base ? '' : legend.shift };
}
