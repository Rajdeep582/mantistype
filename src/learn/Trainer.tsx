import { acceptsBase, alignWords } from "./grading";
import { tokens } from "./syntax";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import { ghostKey } from "./progress";
import { fadeExercise, glide } from "../view/motion";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Settings } from "../settings";
import { Session, split, composing } from "../engine/session";
import { analyze, type Result } from "../history/analyze";
import { guideShape, indic, remington, physicalKey } from "./geometry";
import { Keyboard } from "../view/keyboard";
import { home } from "../engine/layout";
import { sound } from "../audio";
import { journal, record, stars, store } from "./progress";
import { fingerName, type Options } from "./options";
import { series, type Task } from "./course";
import { account, privateRequest } from "../account";
import { Insights } from "./Insights";
import { expanded } from "../engine/corpus";
type Outcome = {
  r: Result;
  session: Session;
  passed: boolean;
  wrongShift: number;
  reason: string;
  combo: number;
  score: number;
};
type Props = {
  advance?: Task;
  task: Task;
  s: Settings;
  o: Options;
  exit: () => void;
  next: (t: Task) => void;
};
function examScore(out: Outcome, task: Task, o: Options) {
  const { session: x, r } = out;
  const typed = x.buffer.map((c) => (typeof c === "string" ? c : " ")).join("");
  const { full, half, words } = alignWords(x.target.join(""), typed);
  const entered = x.buffer.reduce((n, c) => n + Number(typeof c === "string"), 0);
  const minutes = Math.max(r.elapsed / 60000, 1 / 60);
  const gross = entered / 5 / minutes,
    net = Math.max(0, gross - (full + half / 2) / minutes),
    error = ((full + half / 2) * 100) / Math.max(1, words);
  return (
    <div>
      <h3>
        Transcription ·{" "}
        {error <= o.tolerance && net >= (task.min ?? 0) && !(task.id === "dest" && entered < 2000)
          ? "Within target"
          : "Keep practicing"}
      </h3>
      <p>
        {gross.toFixed(1)} gross · {net.toFixed(1)} net WPM · {Math.round((entered * 60) / minutes)} KDPH
      </p>
      <p>
        {full} full and {half} half mistakes · {error.toFixed(1)}% / {o.tolerance}% tolerance
      </p>
      <small>
        Practice estimate. Case or punctuation differences count as half a word. Official rules vary.
      </small>
    </div>
  );
}
export default function Trainer({ task, s, o, exit, next, advance }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [out, finish] = useState<Outcome>();
  const [showFingers, setFingers] = useState(true);
  const dedicatedPad =
    (task.pad && o.geometry !== "Full") || (task.physical && !["TKL", "Full"].includes(o.geometry));
  const [guideVisible, showGuide] = useState(s.guide !== "Hidden");
  const [quiet, mute] = useState(s.muted);
  const muted = useRef(s.muted);
  const [attempt, retry] = useState(0);
  const tier = task.unit === 0 ? 0 : (task.unit ?? 1) < 4 ? 20 : (task.unit ?? 1) < 7 ? 35 : 50;
  const canAdvance = advance && out?.passed && out.r.accuracy >= 90;
  useLayoutEffect(() => {
    if (!canAdvance || !advance) return;
    const enter = (e: KeyboardEvent) => {
      if (
        e.key === "Enter" &&
        !e.repeat &&
        !e.defaultPrevented &&
        (e.target === document.body || e.target === document.documentElement)
      ) {
        e.preventDefault();
        next(advance);
      }
    };
    window.addEventListener("keydown", enter);
    return () => window.removeEventListener("keydown", enter);
  }, [canAdvance, next, advance]);
  useEffect(() => {
    if (out || !host.current) return;
    const owner = account()?.id;
    if (!muted.current) sound.prepare(s.sound);
    const audio = { ...s, muted: false };
    const el = host.current,
      find = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
    const input = find<HTMLTextAreaElement>("textarea"),
      target = find(".lesson-text"),
      guide = find(".coach"),
      board = find<SVGSVGElement>("svg"),
      meter = find("output"),
      entry = find(".entry"),
      bar = find<HTMLProgressElement>("progress");
    const padKeys = el.querySelectorAll<HTMLElement>("[data-key]");
    const caret = document.createElement("i");
    caret.className = "caret lesson-caret";
    caret.dataset.style = s.caret;
    caret.setAttribute("aria-hidden", "true");
    target.append(caret);
    let lastRow = -1,
      lastIndex = -1;
    let fade: Animation | undefined;
    const timed =
      !!task.seconds &&
      (!o.noTimer ||
        task.game ||
        task.room ||
        task.challenge ||
        task.id === "placement" ||
        task.round !== undefined);
    const limit = timed ? task.seconds! * 1000 * (task.exam || task.assigned ? 1 + o.extra / 100 : 1) : 0;
    const anchor = matchMedia("(pointer: coarse)").matches ? undefined : task.anchor;
    const x = new Session(task.text, limit, false, !!anchor || !!task.physical || !!task.game);
    const styles = o.syntax && task.code ? tokens(task.title, x.target.join("")) : [];
    let offset = 0;
    const syntax = styles.length
      ? x.target.map((c) => {
          const style = styles[offset];
          offset += c.length;
          return style;
        })
      : [];
    const keyboard = new Keyboard(board, {
      ...s,
      mode: task.code ? "Code" : "Custom",
      guide: task.blind ? "Hidden" : s.guide === "Hidden" ? "Keys only" : s.guide,
      zones: s.zones,
    });
    guideShape(keyboard, o.geometry);
    if (task.pad && o.geometry === "Full") {
      for (const code of keyboard.caps.keys()) {
        if (code.startsWith("Numpad")) {
          const label = keyboard.caps.get(code)?.textContent;
          if (label)
            keyboard.model.chars.set(label === "Enter" ? "\n" : label === "−" ? "-" : label, { code });
        }
      }
    }
    if (task.physical)
      for (const [code, glyph] of Object.entries(navigation)) {
        if (keyboard.caps.has(code)) keyboard.model.chars.set(glyph, { code });
      }
    const held = new Set<string>(),
      controller = new AbortController(),
      opts = { signal: controller.signal };
    const caps = new Map(keyboard.model.keys.map((k) => [k.code, k]));
    if (["Split", "Ortholinear"].includes(o.geometry)) {
      for (const k of keyboard.model.keys) {
        if (o.geometry === "Split" && (k.code === "Space" || k.x >= (k.y === 0 ? 6 : 6.25))) k.x += 1.5;
        if (o.geometry === "Ortholinear" && k.y !== 4) {
          const right = Math.round(k.x + k.width);
          k.x = Math.round(k.x);
          k.width = right - k.x;
          const face = keyboard.caps.get(k.code)?.querySelector("rect.face");
          face?.setAttribute("x", String(-k.width * 30 + 4));
          face?.setAttribute("width", String(k.width * 60 - 8));
        }
        keyboard.caps
          .get(k.code)
          ?.parentElement?.setAttribute(
            "transform",
            "translate(" + (k.x + k.width / 2) * 60 + "," + (k.y * 60 + 30) + ")",
          );
      }
      if (o.geometry === "Split") board.setAttribute("viewBox", "0 0 990 300");
    }
    if (["Split", "Ortholinear"].includes(o.geometry)) keyboard.rehome(o.geometry === "Split" ? 90 : 0);
    if (anchor) keyboard.caps.get(anchor)?.classList.add("anchor");
    const mask = task.dictate || !!task.flash || o.view === "Memory";
    x.difficulty = task.difficulty ?? "Normal";
    const ghost = task.ghost ?? journal().ghosts[ghostKey(s, task.id)]?.bins;
    let total = 0;
    const pace = ghost ? [0, ...ghost.map((v) => (total += v))] : [];
    const marker = document.createElement("i");
    marker.className = "lesson-ghost";
    marker.hidden = true;
    if (ghost) target.append(marker);
    let composingText = "";
    let done = false,
      ime = false,
      wrongShift = 0,
      lastBeat = -1,
      lastHit = -1,
      combo = 0,
      best = 0,
      score = 0,
      peek = false,
      frame = 0,
      away = false,
      restUntil = 0,
      restAt = o.rest * 60000,
      wordAt = 0,
      letters = 0,
      fallStart = 0,
      lives = 3,
      lastVoice = "",
      nextPing = 0;
    let started = Infinity,
      lastSpeech = -Infinity,
      shiftAdvice = 0;
    const beat = (60000 / Math.max(1, (o.tempo || 60) * 5)) * (o.half ? 2 : 1);
    const speak = (text: string) => {
      if (!window.speechSynthesis) return;
      if (text !== task.text && (task.dictate || performance.now() - lastSpeech < 650)) return;
      lastSpeech = performance.now();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replaceAll("→", " ").replaceAll("·", " "));
      u.lang = /[\u0900-\u097f]/u.test(text)
        ? "hi-IN"
        : /French/i.test(task.title)
          ? "fr-FR"
          : /Spanish/i.test(task.title)
            ? "es-ES"
            : /German/i.test(task.title)
              ? "de-DE"
              : /Portuguese/i.test(task.title)
                ? "pt-BR"
                : /Italian/i.test(task.title)
                  ? "it-IT"
                  : "en-US";
      u.rate = 0.85;
      speechSynthesis.speak(u);
    };
    const shown = () =>
      peek || !mask || (!task.dictate && !task.flash && performance.now() - started < o.flash * 1000);
    function end(reason = "") {
      if (done) return;
      if (!x.strokes.length) {
        exit();
        return;
      }
      done = true;
      if (s.cues && !muted.current) sound.cue(audio, reason || x.failed ? "failed" : "finish");
      x.finished = true;
      const elapsed = Math.max(1, x.elapsed(performance.now()));
      const r = analyze({
        strokes: x.strokes,
        correct: x.correct,
        elapsed,
        backspaces: x.backspaces,
        mode: task.private ? "Custom" : "Drills",
        detail: task.title,
      });
      if (x.failed) reason = "Challenge failed.";
      const passed =
        !reason &&
        wrongShift <= 1 &&
        r.wpm >= o.gate &&
        (task.round === undefined || task.round % 2 === 0 || r.accuracy >= 98);
      if (passed) task.finish?.();
      if (!reason && s.saveHistory && account()?.id === owner && !task.private) {
        const j = record(r, s, owner, task.id, tier, passed);
        if (task.id === "placement" && passed && r.accuracy >= 95) {
          const keys = r.stats.filter(
            (v) =>
              v.name.length === 1 &&
              v.hits >= 2 &&
              v.errors / v.hits <= 0.05 &&
              v.latency > 0 &&
              (12000 * v.intervals) / v.latency >= 20,
          );
          j.bookmarks[
            s.layout + ".placement" + (task.placementHand === "Both" ? "" : (task.placementHand ?? ""))
          ] =
            keys.length >= 20 && r.wpm >= 50
              ? 6
              : keys.length >= 14 && r.wpm >= 35
                ? 4
                : keys.length >= 8
                  ? 2
                  : 1;
          store(j);
        }
      }
      if (task.challenge && owner && passed)
        void privateRequest("daily", {
          challenge: task.challenge,
          elapsed: r.elapsed,
          buckets: r.buckets,
        }).catch(() => {});
      if (task.room && !reason)
        void privateRequest("rooms/" + task.room, {
          action: "finish",
          position: x.correct,
          accuracy: r.accuracy,
        }).catch(() => {});
      const report: Outcome = {
        session: x,
        r,
        passed,
        wrongShift,
        reason:
          reason ||
          (wrongShift > 1
            ? "Try again using the opposite Shift key."
            : !passed
              ? "Practice target missed."
              : ""),
        combo: best,
        score,
      };
      fade = fadeExercise(el);
      if (fade)
        void fade.finished.then(
          () => {
            if (!controller.signal.aborted) finish(report);
          },
          () => {},
        );
      else finish(report);
    }
    const cells = new Map<number, HTMLSpanElement>();
    let startIndex = 0,
      stopIndex = 0;
    const draw = () => {
      frame = 0;
      if (done) return;
      const index = x.index,
        ms = x.elapsed(performance.now());
      const key = keyboard.model.chars.get(x.next ?? ""),
        cap = caps.get(key?.code ?? "");
      keyboard.target(x.next);
      const hint =
        task.physical && x.next
          ? keyName(x.next).trim()
          : task.pad && x.next
            ? x.next === " "
              ? "Space"
              : "Keypad · " + x.next
            : o.script === "Remington" && x.next && remington(x.next)
              ? "Type " + remington(x.next)
              : composingText
                ? "Composing " + composingText
                : cap
                  ? fingerName(cap.finger) +
                    " → " +
                    (x.next === " " ? "Space" : x.next === "\n" ? "Enter" : x.next) +
                    (key?.shift ? " · " + key.shift : "")
                  : "";
      const show = shown();
      guide.textContent =
        performance.now() < shiftAdvice
          ? "Use the opposite Shift key"
          : anchor && !held.has(anchor)
            ? "Hold " + (caps.get(anchor)?.label.toUpperCase() ?? anchor.slice(3))
            : !show || task.blind || task.exam
              ? ""
              : hint;
      if (o.voice && hint && hint !== lastVoice && show && !task.exam && !task.blind) {
        lastVoice = hint;
        speak(hint);
      }
      const arc = board.querySelector(".home-arc");
      arc?.remove();
      if (o.arcs && task.unit !== undefined && cap && !task.blind && show) {
        const rest = caps.get(home[cap.finger]!);
        if (rest && rest !== cap && cap.code !== "Space") {
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          const a = (rest.x + 0.5) * 60,
            b = (cap.x + 0.5) * 60;
          path.setAttribute(
            "d",
            "M" + a + " 150 Q" + (a + b) / 2 + " " + (cap.y * 60 - 22) + " " + b + " " + (cap.y * 60 + 30),
          );
          path.setAttribute("class", "home-arc");
          board.append(path);
        }
      }
      board.style.visibility = show && !task.exam ? "visible" : "hidden";
      for (const n of padKeys) n.classList.toggle("lit", show && n.dataset.key === x.next);
      const tape = o.view === "Tape";
      const paragraph = o.view === "Paragraph";
      const from = paragraph
        ? Math.max(0, Math.floor(index / 400) * 400 - 800)
        : tape
          ? Math.max(0, Math.floor(index / 80) * 80 - 80)
          : Math.max(0, Math.floor(index / 60) * 60 - 120);
      const until = Math.min(x.target.length, index + (paragraph ? 1800 : tape ? 80 : 300));
      for (let i = startIndex; i < Math.min(stopIndex, from); i++) {
        cells.get(i)?.remove();
        cells.delete(i);
      }
      for (let i = Math.max(startIndex, until); i < stopIndex; i++) {
        cells.get(i)?.remove();
        cells.delete(i);
      }
      // Only look-ahead, memory and window changes need a full repaint.
      const simple = !mask && !o.view.startsWith("Look") && startIndex === from && lastIndex >= from;
      const dirtyStart = simple ? Math.min(index, lastIndex) : from;
      const dirtyEnd = simple ? Math.max(index, lastIndex) + 1 : until;
      let upcoming = 0;
      const head = document.createDocumentFragment(),
        tail = document.createDocumentFragment();
      for (let i = dirtyStart; i < until; i++) {
        if (i === dirtyEnd && i < stopIndex) {
          i = stopIndex;
          if (i >= until) break;
        }
        const c = x.target[i]!;
        let cell = cells.get(i);
        if (!cell) {
          cell = document.createElement("span");
          cells.set(i, cell);
          (i < startIndex ? head : tail).append(cell);
        }
        const glyph = !show && i >= index && c.trim() ? "•" : c === "\n" ? (tape ? "↵" : "↵\n") : c;
        const visible = task.physical && show ? keyName(glyph) : glyph;
        if (cell.textContent !== visible) cell.textContent = visible;
        let state = "";
        if (i === index) state = tape ? "" : "here";
        else if (i < index && !task.exam) state = x.buffer[i] === c || o.blind ? "right" : "wrong";
        else if (o.view.startsWith("Look"))
          state = upcoming === Number(o.view.slice(-1)) ? "ahead" : !upcoming ? "dimmed" : "";
        else if (syntax[i]) state = "syntax " + syntax[i];
        if (cell.className !== state) cell.className = state;
        if (i >= index && c === " ") upcoming++;
      }
      if (head.childNodes.length) target.prepend(head);
      if (tail.childNodes.length) target.append(tail);
      const previousStart = startIndex;
      startIndex = from;
      stopIndex = until;
      const cursor = cells.get(index);
      if (cursor) {
        const left = cursor.offsetLeft,
          top = cursor.offsetTop;
        const snap = lastRow !== top || Math.abs(index - lastIndex) > 4 || s.reduceMotion;
        const motion = snap || (tape && from !== previousStart) ? "Instant" : s.motion;
        if (tape) {
          // The tape moves beneath a fixed caret, even as its text window is recycled.
          target.style.left = o.tape + "%";
          glide(target, -left, 0, motion, snap);
        } else {
          const scroll = Math.max(0, top - target.clientHeight * 0.4);
          if (Math.abs(target.scrollTop - scroll) > 1) target.scrollTop = scroll;
        }
        glide(caret, left, top, motion, snap);
        lastRow = top;
        lastIndex = index;
      }
      if (task.exam) {
        entry.textContent = x.buffer
          .slice(-400)
          .map((v) => (typeof v === "string" ? v : " "))
          .join("");
        entry.scrollTop = entry.scrollHeight;
      }
      if (task.game)
        find(".game-word").textContent =
          x.target
            .slice(index, index + 60)
            .join("")
            .split(" ")
            .slice(0, task.game === "Cascade" ? 3 : 1)
            .join(" ")
            .replace(/^ /, "␣ ") || "␣";
      bar.value = x.limit ? ms / x.limit : index / x.target.length;
    };
    const paint = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const resume = (now: number) => {
      if (!away || restUntil || document.hidden) return;
      away = false;
      x.resume(now);
      if (meter.textContent?.startsWith("Paused"))
        meter.textContent = meter.textContent.split(" · ").slice(1).join(" · ");
    };
    function type(value: string, code: string, now = performance.now()) {
      if (done || restUntil) return;
      if (anchor && !held.has(anchor)) {
        guide.textContent = "Hold " + (caps.get(anchor)?.label.toUpperCase() ?? anchor) + " while typing";
        return;
      }
      if (task.physical && !navigation[code]) return;
      if (task.pad && o.padOnly && !code.startsWith("Numpad") && code !== "Space") return;
      resume(now);
      if (away) return;
      for (let c of split(value)) {
        const expected = x.next ?? "",
          mod = keyboard.model.chars.get(expected)?.shift;
        if (expected.length > 1 && /[\u0900-\u097F]/u.test(expected)) {
          const part = (composingText + c).normalize("NFC");
          if (part !== expected && expected.startsWith(part)) {
            composingText = part;
            paint();
            continue;
          }
          c = part;
          composingText = "";
        }
        if (o.lazy && acceptsBase(c, expected)) c = expected;
        const n = x.strokes.length;
        const wrong = x.type(c, code, now);
        if (!n && x.strokes.length) el.classList.add("started");
        if (x.strokes.length === n) {
          if (x.finished) end();
          continue;
        }
        if (task.shift && code && mod?.startsWith("Shift") && !held.has(mod)) {
          wrongShift++;
          shiftAdvice = performance.now() + 1100;
        }
        keyboard.press(code, wrong && !o.blind);
        if (!muted.current) sound.play(audio, code, keyboard.column(code), false, wrong && !o.blind);
        const ms = x.elapsed(now);
        if (wrong) combo = 0;
        else if (task.game) {
          const pulse = Math.round(ms / beat);
          const hit = task.game !== "Pulse" || (pulse !== lastHit && Math.abs(ms / beat - pulse) < 0.32);
          if (hit) lastHit = pulse;
          combo = hit ? combo + 1 : 0;
          best = Math.max(best, combo);
          score += hit ? Math.min(8, 1 + Math.floor(combo / 5)) : 0;
        }
        if ((!task.game || !wrong) && (c === " " || c === "\n")) {
          if (o.burst && letters && ms > wordAt && (letters * 12000) / (ms - wordAt) < o.burst) {
            end("Word burst below target.");
            break;
          }
          letters = 0;
          wordAt = ms;
          fallStart = ms;
        } else if (!wrong) letters++;
        if (x.finished) {
          end();
          break;
        }
      }
      paint();
    }
    function erase(word = false) {
      if (composingText) {
        composingText = "";
        paint();
        return;
      }
      if (task.game || o.confidence === "Max" || (task.exam && o.confidence === "On")) return;
      if (o.confidence === "On" && /\s/.test(x.target[x.index - 1] ?? "")) return;
      if (restUntil || done) return;
      resume(performance.now());
      x.erase(word, performance.now());
      paint();
    }
    input.addEventListener(
      "keydown",
      (e) => {
        if (composing(e, ime) || done) return;
        if (e.key === "Escape") {
          e.preventDefault();
          if (!x.strokes.length || confirm("Leave this attempt without saving?")) exit();
          return;
        }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          if (!x.strokes.length || confirm("Finish early without saving progress?")) end("Ended early");
          return;
        }
        if (e.key === "Backspace") {
          e.preventDefault();
          erase(e.ctrlKey || e.metaKey || e.altKey);
          return;
        }
        if (e.getModifierState("AltGraph") === false && (e.metaKey || e.altKey || e.ctrlKey)) return;
        held.add(e.code);
        if (keyboard.caps.has(e.code)) keyboard.press(e.code);
        if (e.code === anchor) {
          e.preventDefault();
          paint();
          return;
        }
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (task.code && e.key === "Tab" && !e.shiftKey && o.indent !== "Manual" && x.next === " ") {
          e.preventDefault();
          type(x.target[x.index + 1] === " " ? "  " : " ", "Tab");
          return;
        }
        const physical = caps.get(e.code);
        const dev = /[\u0900-\u097F]/u.test(x.next ?? "");
        if (o.script === "Remington" && dev) {
          const keys = remington(x.next!);
          const actual = physicalKey(e.code, e.shiftKey);
          if (keys && actual) {
            e.preventDefault();
            const value = composingText + actual;
            if (keys.startsWith(value) && value !== keys) {
              composingText = value;
              paint();
              return;
            }
            composingText = "";
            type(keys === value ? x.next! : actual, e.code);
            return;
          }
        }
        const hindi = o.script === "InScript" && dev ? indic(e.code, e.shiftKey) : undefined;
        const c =
          hindi ??
          (task.physical
            ? navigation[e.code]
            : e.key === "Enter"
              ? "\n"
              : o.emulate && e.getModifierState("AltGraph")
                ? ([...keyboard.model.chars].find(
                    ([, v]) => v.code === e.code && v.shift === "AltRight",
                  )?.[0] ?? e.key)
                : o.emulate && physical?.upper
                  ? e.shiftKey !== (e.getModifierState("CapsLock") && /^\p{L}$/u.test(physical.label))
                    ? physical.upper
                    : physical.label
                  : e.key.length === 1
                    ? e.key
                    : "");
        if (!c) return;
        e.preventDefault();
        type(c, e.code);
        if (c === "\n" && task.code && o.indent === "Auto")
          for (let n = 0; n < 64 && !x.finished && x.next === " " && !restUntil && !done; n++) type(" ", "");
      },
      opts,
    );
    const suspend = () => {
      held.clear();
      keyboard.clear();
      if (!done && !away && x.start !== null && !task.room && !task.challenge && !task.exam) {
        const now = performance.now();
        if (x.limit && x.elapsed(now) >= x.limit) return end();
        away = true;
        x.pause(now);
        window.speechSynthesis?.cancel();
        meter.textContent = "Paused · " + meter.textContent;
      }
      paint();
    };
    window.addEventListener("blur", suspend, opts);
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) suspend();
      },
      opts,
    );
    window.addEventListener(
      "keyup",
      (e) => {
        held.delete(e.code);
        keyboard.release(e.code);
        x.up(e.code, performance.now());
        if (anchor) paint();
      },
      opts,
    );
    input.addEventListener(
      "compositionstart",
      () => {
        ime = true;
      },
      opts,
    );
    input.addEventListener(
      "compositionend",
      (e) => {
        ime = false;
        input.value = "";
        if (e.data) type(e.data, "");
      },
      opts,
    );
    input.addEventListener(
      "beforeinput",
      (event) => {
        const e = event as InputEvent;
        if (ime || e.isComposing) return;
        e.preventDefault();
        if (e.inputType === "insertText" && e.data) type(e.data, "");
        if (e.inputType === "deleteContentBackward") erase();
        if (e.inputType === "deleteWordBackward") erase(true);
        if (e.inputType === "insertLineBreak") type("\n", "Enter");
      },
      opts,
    );
    input.addEventListener("paste", (e) => e.preventDefault(), opts);
    target.addEventListener("click", () => input.focus(), opts);
    find(".finish").addEventListener(
      "click",
      () => {
        if (x.limit && x.elapsed(performance.now()) >= x.limit) end();
        else if (!x.strokes.length || confirm("Finish early without saving progress?")) end("Ended early");
      },
      opts,
    );
    find(".peek").addEventListener(
      "click",
      () => {
        peek = !peek;
        paint();
        input.focus();
      },
      opts,
    );
    find(".listen").addEventListener(
      "click",
      () => {
        speak(task.text);
        input.focus();
      },
      opts,
    );
    if (task.dictate) speak(task.text);
    const tick = () => {
      if (done) return;
      const now = performance.now(),
        ms = x.elapsed(now);
      if (x.limit && ms >= x.limit) {
        end();
        return;
      }
      if (restUntil) {
        meter.textContent = "Look away and relax your hands · " + Math.ceil((restUntil - now) / 1000) + "s";
        if (now >= restUntil) {
          restUntil = 0;
          if (!away) x.resume(now);
          else meter.textContent = "Paused · Type to resume";
          restAt += o.rest * 60000;
        }
        return;
      }
      if (away) return;
      if (o.rest && ms >= restAt && !task.room && !task.exam && !task.challenge) {
        x.pause(now);
        restUntil = now + 20000;
        return;
      }
      if (task.room && !document.hidden && now > nextPing) {
        nextPing = now + 2000;
        void privateRequest<{ line: string }>("rooms/" + task.room, {
          action: "progress",
          position: x.correct,
        })
          .then((v) => {
            find(".opponents").textContent = v.line;
          })
          .catch(() => {});
      }
      const second = Math.floor(ms / 1000);
      const pacer = ghost
        ? Math.floor(pace[Math.min(second, pace.length - 1)]! + ((ms % 1000) / 1000) * (ghost[second] ?? 0))
        : undefined;
      if (pacer !== undefined) {
        const cell = cells.get(pacer);
        marker.hidden = !cell || !shown() || task.exam === true;
        if (cell && !marker.hidden)
          marker.style.transform = "translate(" + cell.offsetLeft + "px," + cell.offsetTop + "px)";
      }
      const reading =
        (x.limit ? Math.ceil((x.limit - ms) / 1000) + "s · " : "") +
        Math.round(x.liveWpm(ms)) +
        " WPM" +
        (pacer !== undefined
          ? " · Ghost " + (x.correct - pacer >= 0 ? "+" : "") + (x.correct - pacer) + " keys"
          : "") +
        (task.game
          ? " · " +
            score +
            " pts · ×" +
            combo +
            (task.game === "Cascade"
              ? " · " + lives + " lives"
              : task.game === "Pulse"
                ? " · " + (o.tempo || 60) + " WPM"
                : "")
          : "");
      if (meter.textContent !== reading) meter.textContent = reading;
      if (o.gate && ms >= 5000 && x.liveWpm(ms) < o.gate) {
        end("Below minimum speed.");
        return;
      }
      if (task.game === "Cascade" && x.start !== null) {
        const drop = (ms - fallStart) / Math.max(1300, 6000 - ms / 14);
        find(".game-word").style.transform = "translateY(" + Math.min(1, drop) * 95 + "px)";
        if (drop >= 1) {
          combo = 0;
          fallStart = ms;
          if (--lives === 0) end("Out of lives.");
        }
      }
      if ((o.tempo || task.game === "Pulse") && x.start !== null) {
        const n = Math.floor(ms / beat);
        find(".pulse").style.opacity = String(1 - (ms % beat) / beat);
        // Schedule slightly ahead on the audio clock. Never catch up with a burst after a suspended tab.
        if (!muted.current && x.pauseTime === null && !document.hidden) {
          const next = Math.max(n, lastBeat + 1);
          if (next * beat - ms <= 90) {
            sound.cue(audio, "beat", (next * beat - ms) / 1000);
            lastBeat = next;
          }
        }
      }
    };
    tick();
    const timer = setInterval(tick, o.tempo || task.game === "Pulse" ? 30 : 50);
    let hide = 0;
    input.addEventListener(
      "focus",
      () => {
        if (started !== Infinity) return;
        started = performance.now();
        if (mask) hide = window.setTimeout(paint, o.flash * 1000 + 10);
      },
      opts,
    );
    draw();
    input.focus({ preventScroll: true });
    window.addEventListener("resize", paint, opts);
    document.fonts.addEventListener("loadingdone", paint, opts);
    return () => {
      clearInterval(timer);
      clearTimeout(hide);
      cancelAnimationFrame(frame);
      controller.abort();
      fade?.cancel();
      el.classList.remove("started");
      target.replaceChildren();
      keyboard.clear();
      window.speechSynthesis?.cancel();
    };
  }, [attempt, out]);
  if (out)
    return (
      <section className="lesson-summary">
        <div className="lesson-return">
          <button onClick={exit}>Back to Learn</button>
        </div>
        <small>{task.title}</small>
        <h2>{out.reason || "Practice complete"}</h2>
        <div className="big-count">
          {Math.round(out.r.wpm)} <small>WPM</small> · {out.r.accuracy.toFixed(1)}% <small>accuracy</small>
        </div>
        <p>
          {out.passed ? "★".repeat(stars(out.r, tier)) : ""} {out.r.errors}{" "}
          {out.r.errors === 1 ? "error" : "errors"} · {Math.round(out.r.consistency)}% consistency ·{" "}
          {(out.r.elapsed / 1000).toFixed(1)} seconds{" "}
          {out.wrongShift > 0 && " · " + out.wrongShift + " Shift slips"}
          {task.pad && " · " + Math.round(out.r.wpm * 300) + " KPH"}
          {task.game && " · " + out.score + " pts · best combo " + out.combo}
        </p>
        {task.exam && examScore(out, task, o)}
        {canAdvance && advance && (
          <button
            className="primary"
            ref={(node) => {
              node?.focus({ preventScroll: true });
            }}
            onClick={() => next(advance)}
          >
            Next lesson · Enter →
          </button>
        )}
        <Insights r={out.r} s={s} strokes={out.session.strokes} />
        <div className="line">
          <button
            className="primary"
            onClick={() => {
              retry(attempt + 1);
              finish(undefined);
            }}
          >
            Retry
          </button>
          {task.round !== undefined && task.round < 7 && (
            <button
              onClick={() => {
                const round = task.round! + 1;
                next({
                  ...task,
                  id: "interval" + round,
                  round,
                  title: round % 2 ? "Accuracy anchor · 98%" : "Speed burst",
                  text: series(expanded, 250),
                  seconds: round % 2 ? 45 : 15,
                });
              }}
            >
              Next interval
            </button>
          )}
          {task.exam && <button onClick={() => window.print()}>Print practice record</button>}
        </div>
      </section>
    );
  return (
    <div className="trainer" ref={host} style={{ "--lesson-zoom": o.zoom / 100 } as CSSProperties}>
      <div className="line trainer-head">
        <button
          onClick={() => {
            if (
              !host.current?.querySelector("progress")?.value ||
              confirm("Leave this attempt without saving?")
            )
              exit();
          }}
        >
          ← Learn
        </button>
        <h3>{task.title}</h3>
        <i className="pulse" />
        <output />
      </div>
      <progress max={1} value={0} />
      <p className="trainer-hint">
        {task.hint} {task.game && "Each key must match. Corrections are off."} {task.flash}{" "}
        {task.id !== "work3" && task.round !== undefined && "Interval " + (task.round + 1) + " / 8"}
      </p>
      <p className="opponents" />
      {task.game && (
        <div className={"game " + task.game}>
          <b className="game-word" />
        </div>
      )}
      <div className="lesson-frame">
        <section
          className={
            "lesson-text " +
            (!task.code && !task.exam && o.view !== "Tape" && o.view !== "Paragraph" ? "centered " : "") +
            (o.view === "Tape" ? "tape" : o.view === "Paragraph" ? "paragraph" : "")
          }
          aria-label="Exercise"
        />
      </div>
      {task.exam && <div className="entry" />}
      <textarea
        className="lesson-input"
        aria-label="Type here"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      <div className="coach" />
      <div className={task.blind || task.exam || dedicatedPad || !guideVisible ? "board off" : "board"}>
        <svg className={showFingers ? "keyboard" : "keyboard no-fingers"} aria-hidden="true" />
      </div>
      {dedicatedPad && (
        <div className={task.pad ? "pad" : "navpad"}>
          {(task.pad
            ? ["Num", "/", "*", "-", "7", "8", "9", "+", "4", "5", "6", "1", "2", "3", "\n", "0", ".", " "]
            : Object.values(navigation).filter((c) => task.text.includes(c))
          ).map((c) => (
            <kbd key={c} data-key={c}>
              {task.physical ? keyName(c).trim() : c === " " ? "Space" : c === "\n" ? "Enter" : c}
            </kbd>
          ))}
        </div>
      )}
      <div className="line trainer-controls">
        <button className="peek" hidden={!task.dictate && !task.flash && o.view !== "Memory"}>
          Peek
        </button>
        <button className="listen" hidden={!task.dictate}>
          Listen
        </button>
        {!task.blind && !task.exam && !dedicatedPad && (
          <button
            aria-pressed={guideVisible}
            onClick={() => {
              showGuide(!guideVisible);
              host.current?.querySelector("textarea")?.focus({ preventScroll: true });
            }}
          >
            Keyboard
          </button>
        )}
        {guideVisible &&
          !task.blind &&
          !task.exam &&
          !dedicatedPad &&
          s.guide !== "Keys only" &&
          s.guide !== "Hidden" && (
            <button
              aria-pressed={showFingers}
              onClick={() => {
                setFingers(!showFingers);
                host.current?.querySelector("textarea")?.focus({ preventScroll: true });
              }}
            >
              Fingers
            </button>
          )}
        <button
          aria-pressed={!quiet}
          onClick={() => {
            muted.current = !quiet;
            mute(!quiet);
            host.current?.querySelector("textarea")?.focus({ preventScroll: true });
          }}
        >
          Sound {quiet ? "off" : "on"}
        </button>
        <button className="finish">Finish early</button>
        <small>Esc to leave · Tap the passage to focus</small>
      </div>
    </div>
  );
}
export const navigation: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Home: "⇤",
  End: "⇥",
  PageUp: "⇞",
  PageDown: "⇟",
  F2: "②",
  F4: "④",
  F7: "⑦",
  F8: "⑧",
  F9: "⑨",
  F10: "⑩",
};

function keyName(c: string) {
  return (
    (Object.entries(navigation)
      .find(([, glyph]) => glyph === c)?.[0]
      .replace("Arrow", "") ?? c) + " "
  );
}
