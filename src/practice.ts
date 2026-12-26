import { Session, split, composing } from "./engine/session";
import { accuracy, rate } from "./engine/metrics";
import { corpus } from "./engine/corpus";
import { systemMap } from "./engine/layout";
import { sound } from "./audio";
import { Keyboard } from "./view/keyboard";
import { Stream } from "./view/stream";
import { plainDrill, type Settings } from "./settings";
// DOM keyboard timestamps reflect when a queued key was pressed. Ignore legacy epoch timestamps.
function eventTime(event: Event) {
  const now = performance.now();
  const time = event.timeStamp;
  return time > 0 && time <= now && now - time < 1000 ? time : now;
}
// The last reported hardware state is still useful after a restart or a mode change.
let capsLocked = false;
export type Finish = (session: Session, elapsed: number) => void;
export class Practice {
  s: Session;
  private abort = new AbortController();
  private keyboard: Keyboard;
  private stream: Stream;
  private os?: Map<string, string>;
  private input: HTMLTextAreaElement;
  private timer = 0;
  private frame = 0;
  private changed = Infinity;
  ime = false;
  private dead = false;
  private error = false;
  private pausedByBlur = false;
  private progress: HTMLElement;
  private wpm: HTMLElement;
  private readonly foldCase: boolean;
  private board: SVGSVGElement;
  private pressedKeys = new Set<string>();
  constructor(
    private host: HTMLElement,
    private prefs: Settings,
    text: string,
    private onFinish: Finish,
  ) {
    const find = <T extends Element>(q: string) => host.querySelector<T>(q)!;
    this.s = new Session(
      text,
      prefs.mode === "Time" ? prefs.duration * 1000 : 0,
      prefs.mode === "Zen",
      prefs.strict,
      prefs.mode === "Time" || prefs.mode === "Zen"
        ? () => corpus(prefs, Math.random() * 2 ** 32)
        : undefined,
    );
    this.input = find("textarea");
    this.s.difficulty = this.s.zen ? "Normal" : prefs.difficulty;
    this.s.lockWord = prefs.lockWord;
    this.progress = find("[data-progress]");
    this.wpm = find("[data-wpm]");
    this.foldCase = plainDrill(prefs);
    this.host.classList.toggle("caps-on", capsLocked);
    this.board = find("svg.keyboard");
    this.stream = new Stream(find(".stream"), this.s, prefs);
    this.keyboard = new Keyboard(this.board, prefs);
    this.keyboard.setLock(capsLocked);
    this.keyboard.target(this.s.next);
    this.input.setAttribute("aria-label", "Type the passage");
    this.input.value = "";
    this.input.setAttribute("aria-describedby", "typing-instructions");
    const opts = { signal: this.abort.signal };
    window.addEventListener("keydown", this.key, opts);
    window.addEventListener("keyup", this.up, opts);
    window.addEventListener("blur", this.blur, opts);
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) this.blur();
      },
      opts,
    );
    window.addEventListener("pointermove", this.show, opts);
    window.addEventListener("pointerdown", this.show, opts);
    this.input.addEventListener(
      "compositionstart",
      () => {
        this.ime = true;
      },
      opts,
    );
    this.input.addEventListener(
      "compositionupdate",
      () => {
        this.ime = true;
      },
      opts,
    );
    this.input.addEventListener(
      "compositionend",
      (e) => {
        this.ime = false;
        if (this.s.pauseTime === null && e.data) this.insert(e.data, "");
        this.input.value = "";
      },
      opts,
    );
    this.input.addEventListener(
      "beforeinput",
      (e) => {
        const event = e as InputEvent;
        if (event.isComposing || this.ime || event.inputType.includes("Composition")) return;
        e.preventDefault();
        if (this.s.pauseTime !== null) this.resume();
        if (event.inputType === "insertText" && event.data) this.insert(event.data, "");
        if (event.inputType === "deleteContentBackward") this.erase(false);
        if (event.inputType === "insertLineBreak") this.insert("\n", "Enter");
      },
      opts,
    );
    this.input.addEventListener(
      "input",
      () => {
        if (!this.ime) this.input.value = "";
      },
      opts,
    );
    this.input.addEventListener("paste", (e) => e.preventDefault(), opts);
    this.tick();
    this.auto();
  }
  private auto() {
    if (this.prefs.layout === "Auto")
      systemMap().then((os) => {
        if (os && !this.dead && this.prefs.layout === "Auto") {
          this.os = os;
          this.redraw();
        }
      });
  }
  private redraw() {
    this.keyboard.clear();
    this.keyboard = new Keyboard(this.board, this.prefs, this.os);
    this.keyboard.setLock(capsLocked);
    this.keyboard.target(this.s.next);
  }
  configure(p: Settings) {
    if (
      ["layout", "iso", "guide", "fingers", "zones"].some(
        (k) => this.prefs[k as keyof Settings] !== p[k as keyof Settings],
      )
    ) {
      this.prefs = p;
      this.redraw();
      this.auto();
    }
    this.prefs = p;
    this.s.strict = p.strict;
    this.s.lockWord = p.lockWord;
    if (!p.lockWord) this.s.blocked = false;
    this.stream.configure(p);
    this.tick();
  }
  private show = () => {
    document.body.classList.remove("typing");
  };
  focus() {
    this.input.focus({ preventScroll: true });
  }
  pause() {
    this.pausedByBlur = false;
    this.s.pause(performance.now());
    this.stopClock();
    this.show();
    this.ime = false;
    this.keyboard.clear();
    this.pressedKeys.clear();
  }
  private blur = () => {
    if (this.s.start !== null && this.s.pauseTime === null && !this.s.finished) {
      this.pause();
      this.pausedByBlur = true;
      this.host.classList.add("paused");
    } else if (this.pressedKeys.size) {
      this.keyboard.clear();
      this.pressedKeys.clear();
    }
  };
  resume(now = performance.now()) {
    this.pausedByBlur = false;
    this.host.classList.remove("paused");
    this.s.resume(now);
    if (this.s.start !== null && !this.s.finished && !this.timer) this.schedule();
  }
  private syncLock(e: KeyboardEvent) {
    const locked = e.getModifierState("CapsLock");
    if (locked !== capsLocked) {
      capsLocked = locked;
      this.host.classList.toggle("caps-on", locked);
      this.keyboard.setLock(locked);
    }
  }
  private key = (e: KeyboardEvent) => {
    if (e.defaultPrevented || this.s.finished || composing(e, this.ime)) return;
    // Never route form input into a passage, including after returning from a blurred tab.
    if (
      e.target !== this.input &&
      e.target instanceof HTMLElement &&
      e.target.closest("dialog, select, input, textarea")
    )
      return;
    if (this.s.pauseTime !== null && !this.pausedByBlur) return;
    if (e.key === "Tab") this.show();
    if (
      e.target !== this.input &&
      e.target instanceof HTMLElement &&
      e.target.closest("input,select,textarea,button,a") &&
      (e.key.length > 1 || e.key === " ")
    )
      return;
    this.syncLock(e);
    const control = (e.ctrlKey || e.metaKey || e.altKey) && !e.getModifierState("AltGraph");
    if (control && e.key !== "Control" && e.key !== "Alt" && e.key !== "Meta" && e.key !== "Backspace")
      return;
    if (e.key === "Tab") {
      if (!e.repeat) this.keyboard.press(e.code);
      this.keyboard.release(e.code);
      return;
    }
    if (e.key === "Escape" || e.key === "Unidentified") return;
    const key = e.key === "Enter" ? "\n" : e.key;
    const printable = key.length === 1 || (key.length === 2 && key.codePointAt(0)! > 65535);
    const del = e.key === "Backspace";
    if (!printable && !del && !this.keyboard.caps.has(e.code)) return;
    const now = eventTime(e);
    if (this.pausedByBlur) {
      if (!printable && !del) return;
      this.resume(now);
    }
    if (printable || del) {
      e.preventDefault();
      if (e.target !== this.input) this.focus();
      if (e.repeat && !del && this.pressedKeys.has(e.code)) return;
      if (del) this.erase(control, now);
      else this.insert(key, e.code, now);
    }
    if (!e.repeat || !this.pressedKeys.has(e.code)) {
      const wrong = printable && this.s.strokes.at(-1)?.wrong === true;
      this.keyboard.press(e.code, wrong);
      this.pressedKeys.add(e.code);
      this.play(e.code, false, wrong);
    }
  };
  private play(code: string, release: boolean, wrong = false) {
    if (this.prefs.muted) return;
    sound.play(this.prefs, code, this.keyboard.column(code), release, wrong);
  }
  private up = (e: KeyboardEvent) => {
    if (e.code === "CapsLock") this.syncLock(e);
    this.s.up(e.code, eventTime(e));
    if (this.pressedKeys.delete(e.code)) {
      this.keyboard.release(e.code);
      this.play(e.code, true);
    }
  };
  private erase(word: boolean, now = performance.now()) {
    if (this.s.limit && this.s.elapsed(now) >= this.s.limit) {
      this.finish(now);
      return;
    }
    const index = this.s.index;
    if (!index) return;
    this.s.erase(word, now);
    this.queue(index, false);
  }
  private insert(text: string, code: string, now = performance.now()) {
    if (this.s.finished || !text) return;
    // Grade the same characters the stream will paint, including IME and mobile input.
    if (this.foldCase) text = text.toLowerCase();
    const index = this.s.index;
    let wrong = false;
    if (text.length === 1) wrong = this.s.type(text, code, now);
    else
      for (const c of split(text)) {
        wrong = this.s.type(c, code, now) || wrong;
        if (this.s.finished) break;
      }
    if (!this.timer && !this.s.finished) this.schedule();
    this.queue(index, wrong);
    if (this.s.finished) this.finish(now);
  }
  private queue(i: number, wrong: boolean) {
    // Advance the guide on input, even when multiple keystrokes share a paint.
    this.keyboard.target(this.s.next);
    this.changed = Math.min(i, this.s.index, this.changed);
    this.error ||= wrong;
    if (!document.body.classList.contains("typing")) document.body.classList.add("typing");
    if (!this.frame) this.frame = requestAnimationFrame(this.paint);
  }
  private paint = (now: number) => {
    this.frame = 0;
    this.stream.update(this.changed, false, now);
    this.keyboard.activity(this.error);
    if (this.error) this.stream.error();
    this.error = false;
    this.changed = Infinity;
    this.tick();
  };
  private stopClock() {
    clearTimeout(this.timer);
    this.timer = 0;
  }
  private schedule() {
    const ms = this.s.elapsed(performance.now());
    // Align the countdown with whole seconds and never run timers while paused.
    const remainder = (this.s.limit ? this.s.limit - ms : 1000 - (ms % 1000)) % 1000;
    this.timer = window.setTimeout(this.onClock, Math.min(200, Math.ceil(remainder) || 200));
  }
  private onClock = () => {
    this.timer = 0;
    this.tick();
    if (!this.s.finished && this.s.pauseTime === null) this.schedule();
  };
  private tick = () => {
    const s = this.s,
      ms = s.elapsed(performance.now());
    const set = (el: HTMLElement, text: string) => {
      if (el.textContent !== text) el.textContent = text;
    };
    if (s.limit) set(this.progress, Math.ceil((s.limit - ms) / 1000) + "s");
    else if (s.zen) set(this.progress, s.completedWords + (s.completedWords === 1 ? " word" : " words"));
    else if (this.prefs.mode === "Words" || this.prefs.mode === "Adaptive" || this.prefs.mode === "Drills")
      set(this.progress, s.wordsCompleted + " / " + this.prefs.count);
    else set(this.progress, Math.floor((s.index / s.target.length) * 100) + "%");
    const unit = this.prefs.speedUnit;
    const speed =
      unit === "Accuracy"
        ? accuracy(s.strokes.length, s.errors)
        : unit === "Raw WPM"
          ? rate(s.strokes.length, Math.max(ms, 1000))
          : s.liveWpm(ms) * (unit === "CPM" ? 5 : 1);
    set(this.wpm, String(Math.round(speed)) + (unit === "Accuracy" ? "%" : ""));
    this.host.classList.toggle("blocked", s.blocked);
    if (this.prefs.pace && !s.zen) this.stream.pace(ms);
    if (s.limit && ms >= s.limit && !s.finished) this.finish();
  };
  private finishing = false;
  finish(now = performance.now()) {
    const s = this.s;
    if (!s.strokes.length || this.finishing) return;
    this.finishing = true;
    s.finished = true;
    this.stopClock();
    this.show();
    this.onFinish(s, s.elapsed(now));
  }
  destroy() {
    this.dead = true;
    this.abort.abort();
    cancelAnimationFrame(this.frame);
    this.stopClock();
    this.keyboard.clear();
    this.stream.destroy();
    this.host.classList.remove("paused");
    this.show();
  }
}
