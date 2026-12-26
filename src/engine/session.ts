import { rate, type Stroke } from "./metrics";
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function split(text: string) {
  const normalized = text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  return /^[\x20-\x7e\n]*$/.test(normalized)
    ? normalized.split("")
    : Array.from(segmenter.segment(normalized), (x) => x.segment);
}
export class Session {
  target: string[];
  // All cells skipped by one Space share its stroke, so Backspace can undo the jump.
  buffer: (string | Stroke)[] = [];
  strokes: Stroke[] = [];
  held = new Map<string, Stroke>();
  // A timestamp for each correct character still in the passage, in active time.
  private retained: Stroke[] = [];
  get correct() {
    return this.retained.length;
  }
  liveWpm(ms: number) {
    const windowMs = 5000;
    let first = 0,
      end = this.retained.length;
    while (first < end) {
      const mid = (first + end) >>> 1;
      if (this.retained[mid]!.down <= ms - windowMs) first = mid + 1;
      else end = mid;
    }
    return rate(this.correct - first, Math.max(1000, Math.min(windowMs, ms)));
  }
  errors = 0;
  backspaces = 0;
  wordsCompleted = 0;
  private interrupted = false;
  private readonly bufferAhead: number;
  start: number | null = null;
  pauseTime: number | null = null;
  finished = false;
  constructor(
    text: string,
    public limit = 0,
    public zen = false,
    public strict = false,
    private nextBatch?: () => string,
  ) {
    this.target = split(text);
    // Keep enough passage ahead for the widest viewport while generating in batches.
    this.bufferAhead = Math.max(1, Math.floor(this.target.length / 2));
  }
  get index() {
    return this.buffer.length;
  }
  get next() {
    return this.target[this.index];
  }
  elapsed(now: number) {
    return this.start === null
      ? 0
      : Math.min(this.limit || Infinity, Math.max(0, (this.pauseTime ?? now) - this.start));
  }
  pause(now: number) {
    this.pauseTime ??= now;
    this.held.clear();
    this.interrupted = true;
  }
  resume(now: number) {
    if (this.start !== null && this.pauseTime !== null) this.start += now - this.pauseTime;
    this.pauseTime = null;
  }
  up(code: string, now: number) {
    const held = this.held.get(code);
    if (held && now >= (this.start ?? 0) + held.down) {
      held.up = this.elapsed(now);
      this.held.delete(code);
    }
  }
  private refill() {
    if (this.nextBatch && this.index >= this.target.length - this.bufferAhead) {
      this.target.push(" ", ...split(this.nextBatch()));
    }
  }
  private skipWord(stroke: Stroke) {
    while (this.next && !/\s/.test(this.next)) this.buffer.push(stroke);
    stroke.skippedTo = this.index;
    // A timed passage can end right on the skipped word. Generate its separator first.
    this.refill();
    while (this.next && /\s/.test(this.next)) {
      if (this.next === " ") this.wordsCompleted++;
      this.buffer.push(stroke);
    }
    this.interrupted = true;
  }
  type(actual: string, code: string, now: number) {
    if (this.finished || this.pauseTime !== null) return false;
    this.start ??= now;
    const down = this.elapsed(now);
    const expected = this.next;
    if (expected === undefined || (this.limit && down >= this.limit)) {
      this.finished = true;
      return false;
    }
    const wrong = expected !== actual;
    const stroke = { expected, wrong, down, position: this.index, interrupted: this.interrupted };
    this.interrupted = false;
    this.strokes.push(stroke);
    if (code) this.held.set(code, stroke);
    if (wrong) this.errors++;
    if (!wrong || !(this.strict || this.zen)) {
      if (wrong && actual === " " && !/\s/.test(expected)) {
        this.skipWord(stroke);
      } else {
        if (!wrong) this.retained.push(stroke);
        if (expected === " ") this.wordsCompleted++;
        this.buffer.push(actual);
        this.refill();
      }
      if (!this.next) this.finished = true;
    }
    return wrong;
  }
  get completedWords() {
    return this.wordsCompleted + Number(this.index > 0 && this.next === " ");
  }
  erase(word: boolean, now?: number) {
    if (!this.index || this.finished || this.pauseTime !== null) return;
    this.backspaces++;
    this.interrupted = true;
    const remove = () => {
      if (this.buffer.pop() === this.target[this.index]) {
        const removed = this.retained.pop()!;
        removed.erasedAt = now === undefined ? this.strokes.at(-1)!.down : this.elapsed(now);
      }
      if (this.target[this.index] === " ") this.wordsCompleted--;
    };
    if (!word) {
      const last = this.buffer[this.index - 1]!;
      if (typeof last === "string") remove();
      else while (this.index > last.position) remove();
      return;
    }
    // Word positions follow the displayed text, even after a missed or extra space.
    while (this.index && /\s/.test(this.target[this.index - 1]!)) remove();
    while (this.index && !/\s/.test(this.target[this.index - 1]!)) remove();
  }
}
export function composing(e: KeyboardEvent, inComposition: boolean) {
  return inComposition || e.isComposing || e.keyCode === 229 || e.key === "Dead" || e.key === "Process";
}
