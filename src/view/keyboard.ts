import { home, layout, type Keycap } from "../engine/layout";
import { plainDrill, type Settings } from "../settings";
const ns = "http://www.w3.org/2000/svg";
function svg<T extends keyof SVGElementTagNameMap>(
  tag: T,
  parent: SVGElement,
  attrs: Record<string, string | number>,
) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  parent.append(node);
  return node;
}
const icons: Record<string, string> = {
  Backspace: "M-12 0 -5 -8 H10 Q12 -8 12 -6 V6 Q12 8 10 8 H-5Z M0 -3 6 3 M0 3 6 -3",
  Tab: "M-10 -5H9L5 -9 M9 -5 5 -1 M10 5H-9L-5 1 M-9 5 -5 9",
  CapsLock: "M-9 1 0 -8 9 1 H5 V5H-5V1ZM-5 9H5",
  Enter: "M10 -7 V3 H-10 M-4 -3 -10 3 -4 9",
  Win: "M-8 -6 8 -8 V8 L-8 6Z M-1 -7V7 M-8 0 H8",
  Menu: "M-7 -5H7 M-7 0 H7 M-7 5H7",
  Space: "M-14 -2 V2 H14 V-2",
};
const center = (key: Keycap) => [(key.x + key.width / 2) * 60, key.y * 60 + 30] as const;
const zones = [
  "#e69f00",
  "#56b4e9",
  "#009e73",
  "#cc79a7",
  "#f0e442",
  "#f0e442",
  "#cc79a7",
  "#009e73",
  "#56b4e9",
  "#e69f00",
];
export class Keyboard {
  model: ReturnType<typeof layout>;
  caps = new Map<string, SVGGElement>();
  private map = new Map<string, Keycap>();
  private joints: SVGPolylineElement[] = [];
  private fingers: SVGGElement[] = [];
  private contours: SVGPathElement[] = [];
  private targetCode?: string;
  private shiftCode?: string;
  private capsLock = false;
  private char?: string;
  private timer = 0;
  constructor(
    public host: SVGSVGElement,
    private p: Settings,
    os?: Map<string, string>,
    heat = false,
  ) {
    const model = layout(p.layout, p.iso, os);
    this.model = model;
    host.replaceChildren();
    host.setAttribute("viewBox", "0 0 900 300");
    host.classList.toggle("heat", heat);
    for (const key of model.keys) {
      const { code, label, width, upper } = key;
      const [x, y] = center(key);
      const g = svg("g", host, { "data-code": code, transform: "translate(" + x + " " + y + ")" });
      this.map.set(code, key);
      const cap = svg("g", g, { class: "cap" });
      this.caps.set(code, cap);
      if (p.zones && !heat && p.guide !== "Hidden") {
        cap.style.setProperty("--zone", zones[key.finger]!);
        cap.classList.add("zone");
      }
      const shape = { x: -width * 30 + 4, y: -26, width: width * 60 - 8, height: 52, rx: 7.5 };
      if (p.iso && code === "Enter") {
        const d =
          "M-41 -86 H26 Q34 -86 34 -78 V17 Q34 25 26 25 H-26 Q-34 25 -34 17 V-27 Q-34 -34 -41 -34 Q-49 -34 -49 -42 V-78 Q-49 -86 -41 -86Z";
        svg("path", cap, { d, class: "face" });
      } else svg("rect", cap, { ...shape, class: "face" });
      if (code === "CapsLock" && !heat)
        svg("circle", cap, { class: "led", cx: -width * 30 + 15, cy: 0, r: 2.6 });
      if (icons[label]) {
        svg("path", cap, { d: icons[label]!, class: "glyph" });
      } else if (upper && upper !== label && upper !== label.toUpperCase()) {
        svg("text", cap, { class: "symbol", y: -6 }).textContent = upper;
        svg("text", cap, { class: "symbol", y: 14 }).textContent = label;
      } else
        svg("text", cap, { y: 6, class: label.length > 1 ? "modifier" : "letter" }).textContent =
          label.length > 1 ? label : label.toUpperCase();
      if (code === "KeyF" || code === "KeyJ")
        svg("rect", cap, { class: "ridge", x: -6, y: 15, width: 12, height: 2.5, rx: 1.25 });
    }
    if (heat || p.guide === "Keys only" || p.guide === "Hidden") return;
    if (p.fingers === "Hands") {
      // Fit the wrists inside the same bounds as the other guidance styles.
      for (const x of [210, 690])
        svg("path", host, {
          d: "M" + (x - 100) + " 258 q0 -46 90 -40 q92 0 120 48 l-28 32 h-158Z",
          class: "palm",
        });
      for (let i = 0; i < 10; i++)
        this.joints.push(
          svg("polyline", host, {
            class: "joint",
            fill: "none",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": i === 4 || i === 5 ? 32 : 26,
          }),
        );
    }
    if (p.fingers === "Silhouettes") {
      for (let i = 0; i < 10; i++) this.contours.push(svg("path", host, { class: "outline" }));
    }
    for (let i = 0; i < 10; i++) {
      const g = svg("g", host, { class: "finger", "data-finger": i });
      if (p.zones) {
        g.style.setProperty("--finger", zones[i]!);
        g.classList.add("zoned");
      }
      svg("rect", g, { x: -9.5, y: 12, width: 19, height: 8, rx: 4 });
      this.fingers.push(g);
      this.move(i);
    }
  }
  addGuideKey(cap: SVGGElement, key: Keycap) {
    this.map.set(key.code, key);
    this.model.keys.push(key);
    this.caps.set(key.code, cap);
  }
  private separation = 0;
  rehome(separation = 0) {
    this.separation = separation;
    this.host.querySelectorAll(".palm")[1]?.setAttribute("transform", "translate(" + separation + " 0)");
    for (let i = 0; i < this.fingers.length; i++) this.move(i);
  }
  column(code: string) {
    const k = this.map.get(code);
    return k ? k.x + k.width / 2 : 7.5;
  }
  setLock(locked: boolean) {
    if (locked === this.capsLock) return;
    this.capsLock = locked;
    this.caps.get("CapsLock")?.classList.toggle("locked", locked);
    this.target(this.char);
  }
  target(char: string | undefined) {
    this.char = char;
    if (this.p.guide === "Hidden") return;
    const next = char ? this.model.chars.get(char) : undefined;
    const code = next?.code;
    let shift = next?.shift;
    if (
      this.capsLock &&
      !plainDrill(this.p) &&
      char &&
      code &&
      shift !== "AltRight" &&
      char.toLowerCase() !== char.toUpperCase()
    ) {
      shift = shift ? undefined : this.map.get(code)!.finger < 5 ? "ShiftRight" : "ShiftLeft";
    }
    if (this.targetCode === code && this.shiftCode === shift) return;
    const prev = this.targetCode,
      prevShift = this.shiftCode;
    this.targetCode = code;
    this.shiftCode = shift;
    this.retarget(prev, code, shift);
    this.retarget(prevShift, shift, code);
  }
  private retarget(oldCode?: string, code?: string, other?: string) {
    if (oldCode === code) return;
    const prev = oldCode ? this.map.get(oldCode) : undefined;
    const next = code ? this.map.get(code) : undefined;
    if (prev) this.caps.get(prev.code)?.classList.remove("target");
    if (next) this.caps.get(next.code)?.classList.add("target");
    if (!this.fingers.length) return;
    // A pinky can move straight from Shift to the next letter.
    if (prev && prev.finger !== next?.finger && (!other || prev.finger !== this.map.get(other)?.finger))
      this.move(prev.finger);
    if (next) this.move(next.finger, next);
  }
  private move(i: number, destination?: Keycap) {
    const g = this.fingers[i]!;
    const key = destination ?? this.map.get(home[i]!)!;
    const [cx, y] = center(key);
    const x = cx + (key.code === "Space" ? (i === 4 ? -76 - this.separation : 76) : 0);
    g.style.transform = "translate(" + x + "px," + y + "px)";
    g.classList.toggle("active", !!destination);
    g.dataset.at = key.code;
    const joint = this.joints[i];
    if (joint) {
      const base = i < 5 ? 215 : 685 + this.separation;
      const root = base + (i < 5 ? i - 1.5 : i - 7.5) * 40;
      joint.setAttribute(
        "points",
        root + ",280 " + (root + x) / 2 + "," + ((y + 270) / 2 - 18) + " " + x + "," + (y + 17),
      );
      joint.classList.toggle("reach", !!destination);
    }
    if (this.p.fingers === "Silhouettes") {
      const [restX] = center(this.map.get(home[i]!)!);
      const a = restX + (i === 4 ? -76 - this.separation : i === 5 ? 76 : 0);
      const palm = i < 5 ? 300 : 580 + this.separation;
      this.contours[i]!.setAttribute(
        "d",
        "M" +
          (a - 16) +
          " 299 Q" +
          (x - 20) +
          " " +
          (y + 76) +
          " " +
          (x - 16) +
          " " +
          (y + 16) +
          " a16 16 0 0 1 32 0 Q" +
          (x + 12) +
          " " +
          (y + 96) +
          " " +
          (palm + 20) +
          " 299",
      );
    }
  }
  press(code: string, wrong = false) {
    if (this.p.guide === "Hidden") return;
    const g = this.caps.get(code);
    if (!g) return;
    g.classList.add("down");
    g.classList.toggle("miss", wrong);
  }
  release(code: string) {
    this.caps.get(code)?.classList.remove("down", "miss");
  }
  activity(error = false) {
    if (this.p.guide !== "Adaptive") return;
    this.host.classList.toggle("conceal", !error);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.host.classList.remove("conceal"), 1250);
  }
  clear() {
    clearTimeout(this.timer);
    for (const cap of this.caps.values()) cap.classList.remove("down", "miss");
    this.host.classList.remove("conceal");
  }
}
