import { glide } from "./motion";
import type { Session } from "../engine/session";
import type { Settings } from "../settings";

// Exact solution of a critically damped spring, independent of frame rate.
export function advance(x: number, v: number, to: number, dt: number, k: number) {
  const delta = x - to,
    c = v + k * delta,
    decay = Math.exp(-k * dt);
  return [to + (delta + c * dt) * decay, (v - k * c * dt) * decay] as const;
}
export class Stream {
  private belt = document.createElement("div");
  private caret = document.createElement("i");
  private ghost = document.createElement("i");
  private paceRow = -1;
  private track = document.createElement("div");
  private measure = document.createElement("span");
  private nodes = new Map<number, HTMLElement>();
  private first = 0;
  private end = 0;
  private pos: { col: number; row: number }[] = [];
  private caretRow = -1;
  private caretColumn = 0;
  private flash?: Animation;
  private wordStart = 0;
  private wordEnd = 0;
  private cell = 0;
  private height = 0;
  private columns = 0;
  private maxCol = 0;
  private width = 0;
  private rowWidths: number[] = [];
  private readonly block: boolean;
  private offset = 0;
  private observer: ResizeObserver;
  private resizeFrame = 0;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private dead = false;
  constructor(
    private host: HTMLElement,
    private s: Session,
    private prefs: Settings,
  ) {
    // Keep indentation relative to a shared origin in code and structured pastes.
    this.block = prefs.mode === "Code" || (prefs.mode === "Custom" && s.target.includes("\n"));
    this.belt.className = "belt";
    this.caret.className = "caret";
    this.measure.className = "measure";
    this.measure.textContent = "0".repeat(50);
    this.track.className = "track";
    this.ghost.className = "pace-marker";
    this.ghost.hidden = true;
    this.track.append(this.belt, this.ghost, this.caret);
    host.replaceChildren(this.track, this.measure);
    this.configure(prefs);
    this.reflow();
    // Row count changes the measured height. Keep writes outside observer delivery.
    this.observer = new ResizeObserver(() => {
      if (!this.resizeFrame)
        this.resizeFrame = requestAnimationFrame(() => {
          this.resizeFrame = 0;
          this.reflow();
        });
    });
    // Viewport events run before paint. Keep the observer for container and font changes.
    window.addEventListener("resize", this.reflow);
    this.observer.observe(host);
    this.observer.observe(this.measure);
    document.fonts.addEventListener("loadingdone", this.reflow);
  }
  configure(p: Settings) {
    const repaint =
      p.feedback !== this.prefs.feedback ||
      p.motion !== this.prefs.motion ||
      p.reduceMotion !== this.prefs.reduceMotion;
    this.prefs = p;
    this.caret.dataset.style = p.caret;
    if (!p.pace && !this.ghostBins.length) this.ghost.hidden = true;
    if (repaint) this.update(this.first, true);
  }
  private ghostBins: number[] = [];
  setGhost(bins: number[]) {
    let n = 0;
    this.ghostBins = bins.length ? [0, ...bins.map((v) => (n += v))] : [];
    if (!bins.length) this.ghost.hidden = true;
  }
  pace(ms: number) {
    const second = Math.floor(ms / 1000);
    const start = this.ghostBins[second];
    const at =
      start !== undefined
        ? Math.max(
            0,
            Math.floor(start + (((this.ghostBins[second + 1] ?? start) - start) * (ms % 1000)) / 1000),
          )
        : this.ghostBins.length
          ? -1
          : Math.floor((ms * this.prefs.pace) / 12000);
    const point = this.pos[at];
    this.ghost.hidden =
      !ms ||
      (!this.prefs.pace && !this.ghostBins.length) ||
      !point ||
      point.row < this.offset ||
      point.row > this.offset + 2;
    if (!this.ghost.hidden && point) {
      this.ghost.style.transitionDuration = this.paceRow === point.row ? "" : "0s";
      this.paceRow = point.row;
      this.ghost.style.transform =
        "translate3d(" + this.left(point.row, point.col) + "px," + point.row * this.height + "px,0)";
    }
  }
  reflow = () => {
    if (this.dead) return;
    const bounds = this.measure.getBoundingClientRect();
    const width = this.host.clientWidth - 4;
    if (!bounds.width || width <= 0) return;
    const cell = bounds.width / 50;
    const columns = Math.max(4, Math.floor(width / cell));
    if (cell === this.cell && bounds.height === this.height && width === this.width) return;
    this.width = width;
    this.cell = cell;
    this.columns = columns;
    this.height = bounds.height;
    this.pos = [];
    this.nodes.clear();
    this.first = this.end = 0;
    this.belt.replaceChildren();
    this.wordStart = this.wordEnd = 0;
    this.maxCol = 0;
    this.rowWidths = [];
    this.append(0);
    this.update(0, true);
  };
  private append(from: number) {
    const text = this.s.target;
    let row = this.pos[from]?.row ?? 0,
      col = this.pos[from]?.col ?? 0;

    for (let i = from; i < text.length; i++) {
      const c = text[i]!;
      if (
        c !== " " &&
        c !== "\n" &&
        i &&
        text[i - 1] === " " &&
        text[i - 2] !== " " &&
        text[i - 2] !== "\n"
      ) {
        let end = i;
        while (end < text.length && !/\s/.test(text[end]!)) end++;
        if (col + end - i >= this.columns && col > 0 && end - i < this.columns) {
          row++;
          col = 0;
        }
      }
      const width = /[\u2e80-\u9fff\uac00-\ud7af\u{1f000}-\u{1faff}]/u.test(c) ? 2 : 1;
      if (col + width > this.columns) {
        row++;
        col = 0;
      }
      this.pos[i] = { row, col };
      if (c !== " ") {
        this.rowWidths[row] = col + width;
        this.maxCol = Math.max(this.maxCol, col + width);
      }
      if (c === "\n") {
        col = 0;
        row++;
      } else col += width;
    }
    this.pos[text.length] = { row, col };
    this.pos.length = text.length + 1;
    this.host.style.setProperty("--passage-rows", String(Math.min(3, row + 1)));
  }
  private left(row: number, col: number) {
    const used = this.block ? this.maxCol : this.rowWidths[row];
    const offset = used ? Math.max(0, (this.width - used * this.cell) / 2) : 0;
    return offset + col * this.cell;
  }
  // Keep the current viewport plus two lines of overscan in each direction.
  // Reuse the existing character nodes on every scroll.
  private window(index: number, scroll: number) {
    let lo = index,
      hi = index;
    while (lo > 0 && this.pos[lo - 1]!.row >= scroll - 2) lo--;
    while (hi < this.s.target.length && this.pos[hi]!.row <= scroll + 4) hi++;
    if (lo === this.first && hi === this.end) return false;
    const create = (j: number) => {
      const { row, col } = this.pos[j]!;
      const c = this.s.target[j]!;
      const el = document.createElement("span");
      el.textContent = c === "\n" ? "↵" : c;
      if (c === "\n") el.className = "return";
      el.style.transform = "translate(" + this.left(row, col) + "px," + row * this.height + "px)";
      return el;
    };
    const head = document.createDocumentFragment(),
      tail = document.createDocumentFragment();
    for (let j = this.first; j < this.end; j++) {
      if (j < lo || j >= hi) {
        this.nodes.get(j)!.remove();
        this.nodes.delete(j);
      }
    }
    for (let j = lo; j < Math.min(this.first, hi); j++) {
      const el = create(j);
      this.nodes.set(j, el);
      head.append(el);
    }
    for (let j = Math.max(this.end, lo); j < hi; j++) {
      const el = create(j);
      this.nodes.set(j, el);
      tail.append(el);
    }
    if (head.childNodes.length) this.belt.prepend(head);
    if (tail.childNodes.length) this.belt.append(tail);
    this.first = lo;
    this.end = hi;
    return true;
  }
  private lastIndex = 0;
  update(from: number, instant = false) {
    if (!this.columns) return;
    const s = this.s,
      i = s.index;
    const dirty = Math.min(from, i);
    const extended = this.pos.length <= s.target.length;
    if (extended) this.append(this.pos.length - 1);
    const p = this.pos[i]!;
    const scroll = Math.max(0, p.row - 1);
    const moved = instant || extended || this.offset !== scroll || this.end <= i;
    const rebuild = moved && this.window(i, scroll);
    const before = this.wordStart,
      after = this.wordEnd;
    if (i >= this.wordEnd || i < this.wordStart || instant) {
      this.wordStart = i;
      this.wordEnd = i;
      while (this.wordStart > 0 && !/\s/.test(s.target[this.wordStart - 1]!)) this.wordStart--;
      while (this.wordEnd < s.target.length && !/\s/.test(s.target[this.wordEnd]!)) this.wordEnd++;
      if (this.wordEnd === i) this.wordEnd++;
    }
    const paint = (lo: number, hi: number) => {
      for (let j = Math.max(lo, this.first); j < hi && j < this.end; j++) {
        const el = this.nodes.get(j)!;
        let state = "";
        if (j < i) {
          const input = s.buffer[j]!;
          if (typeof input === "string")
            state =
              s.target[j] === input
                ? "correct"
                : this.prefs.feedback === "Word" && j >= this.wordStart
                  ? "pending"
                  : "wrong";
          else if (j < input.skippedTo!) state = "skipped";
        } else if (j >= this.wordStart && j < this.wordEnd) state = "current";
        if (el.dataset.state !== state) el.dataset.state = state;
      }
    };
    if (rebuild) paint(this.first, this.end);
    else {
      if (before !== this.wordStart || after !== this.wordEnd) {
        paint(before, after);
        paint(this.wordStart, this.wordEnd);
      }
      paint(dirty, Math.max(i, from, this.lastIndex));
    }
    this.lastIndex = i;
    const snap =
      instant ||
      this.reduced.matches ||
      this.prefs.reduceMotion ||
      this.prefs.motion === "Instant" ||
      Math.abs(scroll - this.offset) > 1;
    if (this.offset !== scroll || instant) {
      this.track.style.transitionDuration = snap ? "0s" : "105ms";
      this.offset = scroll;
      this.track.style.transform = "translate3d(0," + -scroll * this.height + "px,0)";
    }
    // A wrap or skip must not sweep the caret backwards across the passage.
    const jump = this.caretRow !== p.row || Math.abs(p.col - this.caretColumn) > 4;
    // The track owns vertical motion. A second paint in the resize frame may
    // restore the horizontal transition before the new row has been painted.
    // Keep the row outside that transition so it can never interpolate stale Y.
    if (instant || this.caretRow !== p.row) this.caret.style.translate = "0 " + p.row * this.height + "px";
    glide(this.caret, this.left(p.row, p.col), 0, this.prefs.motion, snap || jump);
    this.caretRow = p.row;
    this.caretColumn = p.col;
  }
  error() {
    if (!this.reduced.matches && !this.prefs.reduceMotion && this.prefs.feedback !== "Word") {
      this.flash?.cancel();
      this.flash = this.caret.animate([{ background: "var(--error)" }, { background: "var(--accent)" }], 170);
    }
  }
  destroy() {
    this.dead = true;
    this.observer.disconnect();
    window.removeEventListener("resize", this.reflow);
    cancelAnimationFrame(this.resizeFrame);
    document.fonts.removeEventListener("loadingdone", this.reflow);
    this.flash?.cancel();
  }
}
