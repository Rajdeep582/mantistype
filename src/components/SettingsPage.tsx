import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  RotateCcw,
  ArrowRight,
  Palette,
  Type,
  Timer,
  MousePointer2,
  GraduationCap,
  Gauge,
  Keyboard,
  Volume2,
  Eye,
  Shield,
  Command,
} from "lucide-react";
import type { Actions } from "./actions";
import {
  choices,
  names,
  toggles,
  hints,
  unit,
  available,
  type Bool,
  type Option,
  type Amount,
} from "./preferences";
import { defaults, limits, modes, themes, type Settings } from "../settings";
import { keyHint, shortcuts, type Shortcut } from "../shortcuts";
import "./settings.css";

const dots = ["#bba1ff", "#f0ece4", "#93979c", "#b7e083", "#90c5ed", "#ffc574"];

function Caption({ name }: { name: Option | Bool | Amount }) {
  return (
    <span className="caption">
      {name in toggles ? toggles[name as Bool] : names[name as Option]}
      {hints[name] && <small>{hints[name]}</small>}
    </span>
  );
}
function NumberField({ name, a }: { name: Amount; a: Actions }) {
  const [min, max] = limits[name];
  const [draft, setDraft] = useState(String(a.s[name]));
  const valid =
    draft !== "" && Number.isInteger(Number(draft)) && Number(draft) >= min && Number(draft) <= max;
  function commit() {
    if (!valid) setDraft(String(a.s[name]));
    else if (Number(draft) !== a.s[name]) a.change({ [name]: Number(draft) }, false);
  }
  return (
    <label>
      <Caption name={name} />
      <span className="goal-field">
        <input
          type="number"
          min={min}
          max={max}
          step={1}
          aria-invalid={!valid}
          value={draft}
          aria-label={names[name]}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
        {unit(name)}
      </span>
    </label>
  );
}
export function controls(a: Actions) {
  const { s, change } = a;
  function toggle(key: Bool) {
    return (
      <label key={key}>
        <Caption name={key} />
        <input
          aria-label={toggles[key]}
          type="checkbox"
          checked={s[key]}
          disabled={!available(key, s)}
          onChange={() => change({ [key]: !s[key] }, false)}
        />
      </label>
    );
  }
  function pick(key: Option) {
    return (
      <label key={key}>
        <Caption name={key} />
        <select
          aria-label={names[key]}
          value={s[key]}
          disabled={!available(key, s)}
          onChange={(e) =>
            change({ [key]: e.currentTarget.value, ...(key === "sound" ? { muted: false } : {}) }, false)
          }
        >
          {choices[key].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function scale(key: "size" | "textWidth" | "keyboardSize" | "spacing") {
    const values = choices[key],
      value = s[key] + unit(key);
    const progress = (100 * (s[key] - values[0])) / (values.at(-1)! - values[0]);
    return (
      <label className="scale-control">
        <Caption name={key} />
        <span>
          <input
            aria-label={names[key]}
            type="range"
            min={values[0]}
            max={values.at(-1)}
            step={values[1] - values[0]}
            value={s[key]}
            aria-valuetext={value}
            style={{ backgroundSize: progress + "% 100%" }}
            onChange={(e) => change({ [key]: e.currentTarget.valueAsNumber }, false)}
          />
          <b>{value}</b>
        </span>
      </label>
    );
  }
  const colors = (
    <>
      <div className="type-sample" aria-label="Typing preview" role="img">
        <span>find </span>
        <span data-shape={s.caret}>your</span> flow
      </div>
      <fieldset className="theme-grid" aria-label="Theme">
        {themes.map((theme, i) => (
          <button key={theme} aria-pressed={theme === s.theme} onClick={() => change({ theme }, false)}>
            <span style={{ background: dots[i] }}>{theme === s.theme && <Check size={12} />}</span>
            {theme}
          </button>
        ))}
      </fieldset>
      {pick("accent")}
    </>
  );
  return { pick, scale, toggle, colors };
}

export function Appearance({ a }: { a: Actions }) {
  const { colors, pick, scale } = controls(a);
  return (
    <>
      {colors}
      {pick("font")}
      {scale("size")}
      <button className="all-settings secondary" onClick={() => a.open("Settings")}>
        All settings <ArrowRight size={16} />
      </button>
    </>
  );
}
function Reference({ a }: { a: Actions }) {
  const rows = [
    ["Esc", "Open commands or close the current page"],
    ["Ctrl / ⌘ + K", "Toggle command palette"],
    ["Tab + Enter", "Start a new test"],
    ["Tab", "Instant restart when enabled"],
    ["Enter", "Next test after a report, or line break in a passage"],
    ["Space", "Skip an unfinished word in normal practice"],
    ["Backspace", "Undo one character or skip"],
    ["Ctrl / ⌘ / Alt + Backspace", "Erase a word"],
    ["Ctrl / ⌘ + Enter", "Start custom text or finish Zen"],
    ["↑ ↓ / Enter", "Select and run a command"],
  ];
  return (
    <>
      <p>
        Search by action, option or value. Try “Master”, “time 45”, “words 75”, “pace 80” or “Mint”. Arrow
        keys select a match. Enter applies it.
      </p>
      <button className="secondary" onClick={() => a.open("Commands")}>
        <Command size={15} />
        Open command palette
      </button>
      <dl className="key-list">
        {(Object.keys(shortcuts) as Shortcut[]).map((key) => (
          <div key={key}>
            <dt>{shortcuts[key]}</dt>
            <dd>
              <kbd>{keyHint(key)}</kbd>
            </dd>
          </div>
        ))}
        {rows.map(([key, name]) => (
          <div key={key}>
            <dt>{name}</dt>
            <dd>
              <kbd>{key}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <p>
        Use the palette for any mode, time, word count, code language, quote length, drill or appearance
        choice. Toggle individual settings, set targets, adjust volume, open your profile, practice mistakes,
        or manage backups when signed in. Some shortcuts depend on your browser or keyboard layout.
      </p>
    </>
  );
}
export const sections = [
  ["Appearance", Palette],
  ["Typography", Type],
  ["Test configuration", Timer],
  ["Difficulty & practice", GraduationCap],
  ["Caret & feedback", MousePointer2],
  ["Speed & statistics", Gauge],
  ["Keyboard", Keyboard],
  ["Sound", Volume2],
  ["Accessibility", Eye],
  ["Data & privacy", Shield],
  ["Shortcuts", Command],
] as const;
export default function SettingsPage({ a, children }: { a: Actions; children: ReactNode }) {
  const { s, change } = a;
  const { toggle, pick, scale, colors } = controls(a);
  const [active, select] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = root.current!.closest("dialog")!;
    const blocks = Array.from(root.current!.querySelectorAll("section"));
    const track = () => {
      const top = panel.clientWidth <= 740 ? 140 : 100;
      let current = 0;
      for (const [index, block] of blocks.entries())
        if (block.getBoundingClientRect().top <= top) current = index;
      select(panel.scrollHeight - panel.scrollTop <= panel.clientHeight + 2 ? blocks.length - 1 : current);
    };
    panel.addEventListener("scroll", track, { passive: true });
    const frame = requestAnimationFrame(() => {
      const index = sections.findIndex(([name]) => name === history.state?.section);
      if (index > 0) jump(index);
      else track();
    });
    window.addEventListener("resize", track);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", track);
      panel.removeEventListener("scroll", track);
    };
  }, []);
  function jump(i: number) {
    const section = root.current!.querySelectorAll("section")[i]!;
    section.scrollIntoView({ block: "start" });
    section.focus({ preventScroll: true });
    select(i);
  }
  function restore() {
    const {
      theme,
      font,
      size,
      textWidth,
      keyboardSize,
      contrast,
      stats,
      motion,
      caret,
      spacing,
      lineHeight,
      accent,
      blink,
      focusWord,
      blindKeys,
    } = defaults;
    change(
      {
        theme,
        font,
        size,
        textWidth,
        keyboardSize,
        contrast,
        stats,
        motion,
        caret,
        spacing,
        lineHeight,
        accent,
        blink,
        focusWord,
        blindKeys,
      },
      false,
    );
  }
  const amount = (name: Amount) => <NumberField a={a} name={name} key={name + s[name]} />;
  const pages = [
    <>
      <div className="appearance-head">
        <h3>Themes & colors</h3>
        <button onClick={restore} title="Restore appearance without changing tests or history">
          <RotateCcw size={13} />
          Restore defaults
        </button>
      </div>
      {colors}
    </>,
    <>
      {pick("font")}
      {scale("size")}
      {scale("spacing")}
      {pick("lineHeight")}
      {scale("textWidth")}
    </>,
    <>
      <p>
        Changing the active test’s content or difficulty starts a fresh passage. Visual settings keep your
        place.
      </p>
      <label>
        Practice mode
        <select
          aria-label="Practice mode"
          value={s.mode}
          onChange={(e) => change({ mode: e.currentTarget.value as Settings["mode"] }, false)}
        >
          {modes.map((mode) => (
            <option key={mode}>{mode}</option>
          ))}
        </select>
      </label>
      {amount("duration")}
      {amount("count")}
      {pick("length")}
      {pick("language")}
      {pick("drill")}
      <h3>Generated words</h3>
      <p>For Time, Words, Adaptive and Zen.</p>
      {pick("dictionary")}
      {toggle("punctuation")}
      {toggle("numbers")}
      {toggle("symbols")}
      {pick("capitals")}
    </>,
    <>
      {s.mode === "Zen" ? (
        <p>Zen always requires the correct key. Switch modes to use a challenge.</p>
      ) : (
        <>
          {pick("difficulty")}
          {s.difficulty === "Normal" && (
            <>
              {toggle("strict")}
              {toggle("lockWord")}
            </>
          )}
        </>
      )}
      {toggle("instantTab")}
      <p>
        For targeted practice, choose Drills from More modes. After a test, retry the passage or practice
        missed words separately.
      </p>
    </>,
    <>
      {pick("caret")}
      {pick("motion")}
      {toggle("blink")}
      {pick("feedback")}
      {toggle("focusWord")}
    </>,
    <>
      {pick("stats")}
      {pick("speedUnit")}
      <h3>Training targets</h3>
      <p>
        Set a target to compare it with your report. Zero turns it off. Zen hides the pace marker and speed.
      </p>
      {amount("pace")}
      {amount("accuracyGoal")}
      {amount("consistencyGoal")}
    </>,
    <>
      {scale("keyboardSize")}
      {pick("layout")}
      {toggle("iso")}
      {pick("guide")}
      {pick("fingers")}
      {toggle("zones")}
      {toggle("blindKeys")}
    </>,
    <>
      {toggle("muted")}
      {pick("sound")}
      <label className="volume-control">
        Volume
        <span>
          <input
            aria-label="Volume"
            type="range"
            min="0"
            max="1"
            step=".01"
            aria-valuetext={Math.round(s.volume * 100) + "%"}
            value={s.volume}
            onChange={(e) => change({ volume: e.currentTarget.valueAsNumber, muted: false }, false)}
          />
          <b>{Math.round(s.volume * 100)}%</b>
        </span>
      </label>
      {toggle("errorSound")}
    </>,
    <>
      {toggle("contrast")}
      {toggle("reduceMotion")}
    </>,
    children,
    <Reference a={a} />,
  ];
  return (
    <div className="settings-layout" ref={root}>
      <nav aria-label="Settings sections">
        {sections.map(([name, Icon], i) => (
          <button key={name} aria-current={i === active ? "location" : undefined} onClick={() => jump(i)}>
            <Icon size={16} />
            {name}
          </button>
        ))}
      </nav>
      <select
        className="section-picker"
        aria-label="Jump to section"
        value={active}
        onChange={(e) => jump(Number(e.currentTarget.value))}
      >
        {sections.map(([name], i) => (
          <option key={name} value={i}>
            {name}
          </option>
        ))}
      </select>
      <div className="settings-content">
        {sections.map(([name], i) => (
          <section key={name} tabIndex={-1} aria-label={name}>
            {i !== 0 && <h2>{name === "Shortcuts" ? "Keyboard shortcuts and commands" : name}</h2>}
            {pages[i]}
          </section>
        ))}
      </div>
    </div>
  );
}
