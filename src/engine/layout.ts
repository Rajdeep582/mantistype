import type { Settings } from "../settings";
export const rows = [
  "Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace",
  "Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash",
  "CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter",
  "ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight",
  "ControlLeft MetaLeft AltLeft Space AltRight Fn ContextMenu ControlRight",
].map((s) => s.split(" "));
const qwerty = "\x601234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./";
const shifted = '~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?';
export const tables = {
  QWERTY: qwerty,
  Auto: qwerty,
  Colemak: "\x601234567890-=qwfpgjluy;[]\\arstdhneio'zxcvbkm,./",
  "Colemak-DH": "\x601234567890-=qwfpbjluy;[]\\arstgmneio'zxcdvkh,./",
  Dvorak: "\x601234567890[]',.pyfgcrl/=\\aoeuidhtns-;qjkxbmwvz",
  AZERTY: "²&é\"'(-è_çà)=azertyuiop^$*qsdfghjklmùwxcvbn,;:!",
  QWERTZ: "^1234567890ß´qwertzuiopü+#asdfghjklöäyxcvbnm,.-",
};
const special = {
  AZERTY: "²1234567890°+AZERTYUIOP¨£µQSDFGHJKLM%WXCVBN?./§",
  QWERTZ: "°!\"§$%&/()=?\x60QWERTZUIOPÜ*'ASDFGHJKLÖÄYXCVBNM;:_",
};
const controls: Record<string, string> = {
  Backspace: "Backspace",
  Tab: "Tab",
  CapsLock: "Caps",
  Enter: "Enter",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  MetaLeft: "Win",
  Fn: "Fn",
  ContextMenu: "Menu",
  Space: "Space",
};
export const home = ["KeyA", "KeyS", "KeyD", "KeyF", "Space", "Space", "KeyJ", "KeyK", "KeyL", "Semicolon"];
const fingers = ["00123366789999", "00123366789999", "0012336678999", "001233667899", "00455999"];
export interface Keycap {
  code: string;
  label: string;
  upper: string;
  x: number;
  y: number;
  width: number;
  finger: number;
}
export interface OSKeyboard {
  getLayoutMap?: () => Promise<Map<string, string>>;
  lock?: (codes?: string[]) => Promise<void>;
  unlock?: () => void;
}
export function keyboardAPI() {
  return (navigator as Navigator & { keyboard?: OSKeyboard }).keyboard;
}
export async function systemMap() {
  try {
    return await keyboardAPI()?.getLayoutMap?.();
  } catch {
    return undefined;
  }
}
export function layout(name: Settings["layout"], iso = false, os?: Map<string, string>) {
  // A recognized OS layout also supplies shifted characters that the layout API omits.
  if (name === "Auto" && os) {
    const match = (Object.keys(tables) as Settings["layout"][]).find(
      (n) => n !== "Auto" && rows[1]!.slice(1, 11).every((code, i) => os.get(code) === tables[n][13 + i]),
    );
    if (match && (match === "AZERTY" || match === "QWERTZ")) name = match;
  }
  const keys: Keycap[] = [];
  const chars = new Map<string, { code: string; shift?: string }>();
  let i = 0;
  const widths: Record<string, number> = {
    Backspace: 2,
    Tab: 1.5,
    Backslash: iso ? 1 : 1.5,
    CapsLock: 1.75,
    Enter: iso ? 1.25 : 2.25,
    ShiftLeft: iso ? 1.25 : 2.25,
    ShiftRight: 2.75,
    Space: 6.25,
  };
  rows.forEach((row, y) => {
    let x = 0;
    row.forEach((code, j) => {
      const finger = Number(fingers[y]![j]);
      const width = widths[code] ?? (y === 4 ? 1.25 : 1);
      let label = code === "AltRight" && (name === "QWERTZ" || name === "AZERTY") ? "AltGr" : controls[code];
      let upper = "";
      if (!label) {
        label = (name === "Auto" && os?.get(code)) || tables[name][i]!;
        upper =
          name === "AZERTY" || name === "QWERTZ"
            ? special[name][i]!
            : (shifted[qwerty.indexOf(label)] ?? label.toUpperCase());
        chars.set(label, { code });
        if (!chars.has(upper)) chars.set(upper, { code, shift: finger < 5 ? "ShiftRight" : "ShiftLeft" });
        i++;
      }
      if (code === "Enter" && iso) x += 1;
      keys.push({
        code,
        label,
        upper,
        x: iso && code === "Backslash" ? 12.75 : x,
        y: iso && code === "Backslash" ? 2 : y,
        width,
        finger,
      });
      x += width;
      if (iso && code === "ShiftLeft") {
        keys.push({ code: "IntlBackslash", x, y, width: 1, label: "<", upper: ">", finger: 0 });
        if (name === "AZERTY" || name === "QWERTZ") {
          chars.set("<", { code: "IntlBackslash" });
          chars.set(">", { code: "IntlBackslash", shift: "ShiftRight" });
        }
        x++;
      }
    });
  });
  if (name === "QWERTZ" || name === "AZERTY") {
    const symbols: Record<string, string> =
      name === "QWERTZ"
        ? {
            "@": "KeyQ",
            "€": "KeyE",
            "{": "Digit7",
            "[": "Digit8",
            "]": "Digit9",
            "}": "Digit0",
            "\\": "Minus",
            "~": "BracketRight",
            "|": "IntlBackslash",
          }
        : {
            "~": "Digit2",
            "#": "Digit3",
            "{": "Digit4",
            "[": "Digit5",
            "|": "Digit6",
            "`": "Digit7",
            "\\": "Digit8",
            "^": "Digit9",
            "@": "Digit0",
            "]": "Minus",
            "}": "Equal",
            "€": "KeyE",
          };
    for (const [c, code] of Object.entries(symbols)) {
      if (!chars.has(c) && (iso || code !== "IntlBackslash")) chars.set(c, { code, shift: "AltRight" });
    }
  }
  chars.set(" ", { code: "Space" });
  chars.set("\n", { code: "Enter" });
  return { keys, chars };
}
