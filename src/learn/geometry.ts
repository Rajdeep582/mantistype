import type { Keyboard } from "../view/keyboard";
import { rows, tables } from "../engine/layout";
const letters = rows.slice(1, 4).flatMap((row) => row.filter((k) => k.startsWith("Key")));
const inScript = ["ौैाीूबहगदजोे्िुपरकतॆंमनवलस", "औऐआईऊभङघधझओएअइउफऱखथऎँणऩऴळश"];
const extra: Record<string, string[]> = {
  Digit3: ["३", "्र"],
  Digit4: ["४", "र्"],
  Digit5: ["५", "ज्ञ"],
  Digit6: ["६", "त्र"],
  Digit7: ["७", "क्ष"],
  Digit8: ["८", "श्र"],
  Minus: ["-", "ः"],
  Equal: ["ृ", "ऋ"],
  Backslash: ["ॉ", "ऑ"],
  BracketLeft: ["ड", "ढ"],
  BracketRight: ["़", "ञ"],
  Semicolon: ["च", "छ"],
  Quote: ["ट", "ठ"],
  Comma: [",", "ष"],
  Period: [".", "।"],
  Slash: ["य", "?"],
};
const legacy: Record<string, string> = {
  अ: "v",
  आ: "vk",
  इ: "b",
  ई: "bZ",
  उ: "m",
  ऋ: "_",
  ए: ",",
  ऐ: ",s",
  ओ: "vks",
  औ: "vkS",
  क: "d",
  ख: "[k",
  ग: "x",
  घ: "?k",
  च: "p",
  छ: "N",
  ज: "t",
  झ: ">k",
  ट: "V",
  ठ: "B",
  ड: "M",
  ढ: "<",
  ण: ".k",
  त: "r",
  थ: "Fk",
  द: "n",
  ध: "/k",
  न: "u",
  प: "i",
  फ: "Q",
  ब: "c",
  भ: "Hk",
  म: "e",
  य: ";",
  र: "j",
  ल: "y",
  व: "o",
  श: "'k",
  ष: '"k',
  स: "l",
  ह: "g",
  "ा": "k",
  "ी": "h",
  "ु": "q",
  "ू": "w",
  "ृ": "\x60",
  "े": "s",
  "ै": "S",
  "ो": "ks",
  "ौ": "kS",
  "ं": "a",
  "ः": "%",
  "।": "A",
  "्": "~",
  "ँ": "¡",
  "़": "+",
  ऊ: "Å",
  ञ: "¥",
  ङ: "³",
};
const halves: Record<string, string> = {
  क: "D",
  न: "U",
  म: "E",
  स: "L",
  त: "R",
  व: "O",
  प: "I",
  ब: "C",
  ल: "Y",
  ज: "T",
  ग: "X",
  ह: "º",
  र: "Z",
  ध: "/",
  य: "¸",
  श: "'",
  थ: "F",
  भ: "H",
};
export function remington(c: string) {
  const reph = c.startsWith("र्") && c.length > 2;
  if (reph) c = c.slice(2);
  let keys = c.includes("ि") ? "f" : "";
  for (let i = 0; i < c.length; i++) {
    const v = c[i]!;
    if (v === "ि") continue;
    if (c.slice(i, i + 3) === "क्ष") {
      keys += "{k";
      i += 2;
    } else if (c.slice(i, i + 3) === "त्र") {
      keys += "=";
      i += 2;
    } else if (c.slice(i, i + 3) === "ज्ञ") {
      keys += "K";
      i += 2;
    } else if (c.slice(i, i + 3) === "श्र") {
      keys += "J";
      i += 2;
    } else if (c.slice(i + 1, i + 3) === "्र" && legacy[v]) {
      keys += legacy[v]!.replace(/k$/, "") + "z";
      i += 2;
    } else if (c[i + 1] === "्" && halves[v]) {
      keys += halves[v];
      i++;
    } else if (legacy[v]) keys += legacy[v];
    else return "";
  }
  return keys + (reph ? "Z" : "");
}
export function indic(code: string, shift: boolean) {
  const i = letters.indexOf(code);
  return i < 0 ? extra[code]?.[+shift] : inScript[+shift]?.[i];
}
export function physicalKey(code: string, shift: boolean) {
  const i = rows
    .flat()
    .filter(
      (v) =>
        letters.includes(v) ||
        /^(Digit|Minus|Equal|Backquote|Bracket|Backslash|Quote|Semicolon|Comma|Period|Slash)/.test(v),
    )
    .indexOf(code);
  return (shift ? '~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?' : tables.QWERTY)[i];
}
export function guideShape(k: Keyboard, shape: string) {
  const resize = (code: string, x: number, width: number) => {
    const key = k.model.keys.find((v) => v.code === code);
    if (!key) return;
    key.x = x;
    key.width = width;
    const cap = k.caps.get(code);
    cap?.parentElement?.setAttribute(
      "transform",
      "translate(" + (x + width / 2) * 60 + " " + (key.y * 60 + 30) + ")",
    );
    const face = cap?.querySelector("rect.face");
    face?.setAttribute("x", String(4 - width * 30));
    face?.setAttribute("width", String(width * 60 - 8));
  };
  if (shape === "Compact") {
    for (const code of ["ContextMenu", "Fn", "MetaLeft"])
      k.caps.get(code)?.parentElement?.setAttribute("visibility", "hidden");
    resize("ControlLeft", 0, 1.75);
    resize("AltLeft", 1.75, 1.75);
    resize("Space", 3.5, 8);
    resize("AltRight", 11.5, 1.75);
    resize("ControlRight", 13.25, 1.75);
    k.rehome();
    return;
  }
  if (!["Full", "TKL", "JIS"].includes(shape)) return;
  const board = k.host;
  const add = (code: string, label: string, x: number, y: number, width = 50, height = 48) => {
    const ns = "http://www.w3.org/2000/svg";
    const g = document.createElementNS(ns, "g"),
      rect = document.createElementNS(ns, "rect"),
      t = document.createElementNS(ns, "text");
    g.setAttribute("class", "cap");
    const wrapper = document.createElementNS(ns, "g");
    wrapper.setAttribute("data-code", code);
    wrapper.setAttribute("transform", "translate(" + x + " " + y + ")");
    rect.setAttribute("x", String(-width / 2));
    rect.setAttribute("y", String(-height / 2));
    rect.setAttribute("width", String(width));
    rect.setAttribute("height", String(height));
    rect.setAttribute("rx", "7");
    rect.setAttribute("class", "face");
    t.setAttribute("y", "5");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("class", "modifier");
    t.textContent = label;
    g.append(rect, t);
    wrapper.append(g);
    board.append(wrapper);
    const finger = code.startsWith("Numpad")
      ? code === "Numpad0"
        ? 5
        : Math.min(9, Math.round((x - 1140) / 60) + 6)
      : x < 450
        ? 0
        : 9;
    k.addGuideKey(g, {
      code,
      label,
      upper: "",
      x: (x - width / 2) / 60,
      y: (y - 30) / 60,
      width: width / 60,
      finger,
    });
  };
  if (shape === "JIS") {
    resize("Backspace", 14, 1);
    resize("ShiftRight", 13.25, 1.75);
    resize("Space", 4.75, 3.25);
    add("IntlYen", "¥", 810, 30);
    add("IntlRo", "ろ", 765, 210);
    add("NonConvert", "無変換", 255, 270);
    add("Convert", "変換", 510, 270);
    add("KanaMode", "かな", 570, 270);
    k.model.chars.set("¥", { code: "IntlYen" });
    k.model.chars.set("ろ", { code: "IntlRo" });
    k.rehome();
    return;
  }
  board.setAttribute("viewBox", "0 -66 " + (shape === "Full" ? 1350 : 1100) + " 366");
  add("Escape", "Esc", 30, -33);
  for (let i = 0; i < 12; i++) add("F" + (i + 1), "F" + (i + 1), 115 + 60 * i + 30 * Math.floor(i / 4), -33);
  [
    "Insert",
    "Home",
    "PageUp",
    "Delete",
    "End",
    "PageDown",
    "ArrowLeft",
    "ArrowDown",
    "ArrowRight",
    "ArrowUp",
  ].forEach(
    (c, i) =>
      void add(
        c,
        ["Ins", "Home", "PgUp", "Del", "End", "PgDn", "←", "↓", "→", "↑"][i]!,
        i === 9 ? 1000 : 940 + (i % 3) * 60,
        i === 9 ? 210 : i > 5 ? 270 : 30 + Math.floor(i / 3) * 60,
      ),
  );
  if (shape === "Full") {
    add("NumLock", "Num", 1140, 30);
    add("NumpadDivide", "/", 1200, 30);
    add("NumpadMultiply", "*", 1260, 30);
    add("NumpadSubtract", "−", 1320, 30);
    [..."789456123"].forEach(
      (c, i) => void add("Numpad" + c, c, 1140 + (i % 3) * 60, 90 + 60 * Math.floor(i / 3)),
    );
    add("NumpadAdd", "+", 1320, 120, 50, 108);
    add("NumpadEnter", "Enter", 1320, 240, 50, 108);
    add("Numpad0", "0", 1170, 270, 110);
    add("NumpadDecimal", ".", 1260, 270);
  }
}
