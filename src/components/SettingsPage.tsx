import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ArrowLeft,
  ChevronDown,
  Search,
  X,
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
import Extras from "./Extras";

const dots = ["#bba1ff", "#f0ece4", "#93979c", "#b7e083", "#90c5ed", "#ffc574"];

function Caption({ name, detailed = true }: { name: Option | Bool | Amount; detailed?: boolean }) {
  return (
    <span className="caption">
      {name in toggles ? toggles[name as Bool] : names[name as Option]}
      {detailed && hints[name] && <small>{hints[name]}</small>}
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
export function controls(a: Actions, detailed = false) {
  const { s, change } = a;
  function toggle(key: Bool) {
    return (
      <label key={key}>
        <Caption name={key} detailed={detailed} />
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
        <Caption name={key} detailed={detailed} />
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
      <label key={key} className="scale-control">
        <Caption name={key} detailed={detailed} />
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
  const preview = (
    <div className="type-sample" aria-label="Typing preview" role="img">
      <span>find </span>
      <span data-shape={s.caret}>your</span> flow
    </div>
  );
  const palette = (
    <fieldset className="theme-grid" aria-label="Theme">
      {themes.map((theme, i) => (
        <button key={theme} aria-pressed={theme === s.theme} onClick={() => change({ theme }, false)}>
          {detailed ? (
            <i aria-hidden="true" data-theme={theme}>
              <i />
              <i />
              <i />
            </i>
          ) : (
            <span style={{ background: dots[i] }}>{theme === s.theme && <Check size={12} />}</span>
          )}
          {theme}
          {detailed && theme === s.theme && <Check size={15} aria-hidden="true" />}
        </button>
      ))}
    </fieldset>
  );
  return { pick, scale, toggle, preview, palette };
}

export function Appearance({ a }: { a: Actions }) {
  const { preview, palette, pick, scale } = controls(a);
  return (
    <>
      {preview}
      {palette}
      {pick("accent")}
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
    ["Space", "Skip the rest of a word you’ve started in normal practice"],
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
type Field = Option | Bool | Amount | "mode" | "volume" | "privacy" | "commands" | "extras";
export const sections = [
  ["Appearance", Palette, ["theme", "accent"]],
  ["Typography", Type, ["font", "size", "spacing", "lineHeight", "textWidth"]],
  [
    "Test configuration",
    Timer,
    [
      "mode",
      "duration",
      "count",
      "length",
      "language",
      "drill",
      "dictionary",
      "punctuation",
      "numbers",
      "symbols",
      "capitals",
    ],
  ],
  ["Difficulty & practice", GraduationCap, ["difficulty", "strict", "lockWord", "instantTab"]],
  ["Caret & feedback", MousePointer2, ["caret", "motion", "blink", "feedback", "focusWord"]],
  ["Speed & statistics", Gauge, ["stats", "speedUnit", "pace", "accuracyGoal", "consistencyGoal"]],
  ["Keyboard", Keyboard, ["keyboardSize", "layout", "iso", "guide", "fingers", "zones", "blindKeys"]],
  ["Sound", Volume2, ["muted", "sound", "volume", "errorSound"]],
  ["Accessibility", Eye, ["contrast", "reduceMotion"]],
  ["Studio preferences", Palette, ["extras"]],
  ["Data & privacy", Shield, ["privacy"]],
  ["Shortcuts", Command, ["commands"]],
] as const satisfies readonly (readonly [string, typeof Palette, readonly Field[]])[];

function searchTerms(key: Field) {
  switch (key) {
    case "extras":
      return "theme custom contrast palette presets shortcuts remap ambient sounds color mix ligatures reading fonts lesson font caret glow trail word highlight reverse text ghost pace leading run personal best weak words time zen local sample switch audio countdown finish cues saved setups personal keyboard layout json import export rain pink brown vinyl";
    case "mode":
      return "Practice mode " + modes.join(" ");
    case "volume":
      return "Volume audio";
    case "privacy":
      return "Save new results history account sign in register backup reset export import";
    case "commands":
      return "Keyboard shortcuts and commands palette " + Object.values(shortcuts).join(" ");
  }
  const name = key in toggles ? toggles[key as Bool] : names[key as Option | Amount];
  const values = key in choices ? choices[key as Option].join(" ") : "";
  return [name, hints[key], values, key === "theme" ? "restore defaults colors" : ""].join(" ");
}

export default function SettingsPage({ a, children }: { a: Actions; children: ReactNode }) {
  const { s, change } = a;
  const { toggle, pick, scale, palette, preview } = controls(a, true);
  const [active, select] = useState(0);
  const [query, search] = useState("");
  const [closed, collapse] = useState<number[]>([]);
  const root = useRef<HTMLElement>(null);
  const pending = useRef<number | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const words = query.toLowerCase().trim().split(/\s+/);
  const filtering = Boolean(query.trim());
  const groups = sections
    .map(([title, Icon, keys], index) => {
      const fields = (keys as readonly Field[]).filter((key) => {
        if (!filtering) return true;
        const text = (title + " " + searchTerms(key)).toLowerCase();
        return words.every((word) => text.includes(word));
      });
      return { title, Icon, fields, index };
    })
    .filter((group) => group.fields.length);

  function jump(index: number) {
    const target = document.getElementById("preferences-" + index);
    if (!target) return;
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
    select(index);
  }
  useLayoutEffect(() => {
    const navigate = (e: Event) => {
      const index = sections.findIndex(([name]) => name === (e as CustomEvent).detail);
      if (index < 0) return;
      search("");
      pending.current = index;
      collapse((prev) => prev.filter((v) => v !== index));
    };
    window.addEventListener("settings-jump", navigate);
    const title = document.title;
    document.title = "Settings · mantistype";
    window.scrollTo(0, 0);
    root.current?.focus({ preventScroll: true });
    const index = sections.findIndex(([name]) => name === history.state?.section);
    if (index > 0) jump(index);
    return () => {
      window.removeEventListener("settings-jump", navigate);
      document.title = title;
    };
  }, []);
  useLayoutEffect(() => {
    if (pending.current !== null) {
      jump(pending.current);
      pending.current = null;
    }
    const blocks = Array.from(root.current!.querySelectorAll<HTMLElement>("section[data-index]"));
    const toolbar = root.current!.querySelector(".settings-tools")!;
    const mast = root.current!.querySelector(".settings-masthead")!;
    const track = () => {
      const edge = Math.max(mast.getBoundingClientRect().bottom, toolbar.getBoundingClientRect().bottom) + 20;
      let current = blocks[0];
      for (const block of blocks) {
        if (block.getBoundingClientRect().top > edge) break;
        current = block;
      }
      if (
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      )
        current = blocks.at(-1);
      if (current) select(Number(current.dataset.index));
    };
    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    };
  }, [query, closed]);
  function navigate(i: number) {
    pending.current = i;
    collapse((prev) => prev.filter((n) => n !== i));
  }
  function filter(text: string) {
    if (!text) searchInput.current?.focus({ preventScroll: true });
    search(text);
    window.scrollTo(0, 0);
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
        palette: [],
        glow: false,
        trail: false,
        flip: false,
        wordBox: false,
        reading: "Mono",
        ligatures: false,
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
  function field(key: Field): ReactNode {
    switch (key) {
      case "theme":
        return (
          <div key={key}>
            <div className="appearance-head">
              <h3>Themes & colors</h3>
              <button onClick={restore} title="Restore appearance without changing tests or history">
                <RotateCcw size={14} /> Restore defaults
              </button>
            </div>
            {palette}
          </div>
        );
      case "mode":
        return (
          <label key={key}>
            <span className="caption">
              Practice mode
              <small>
                Changing the passage or difficulty starts a fresh test. Appearance changes keep your place.
              </small>
            </span>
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
        );
      case "volume":
        return (
          <label key={key} className="volume-control">
            <span className="caption">
              Volume<small>Adjusting the volume unmutes sound.</small>
            </span>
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
        );
      case "size":
      case "spacing":
      case "textWidth":
      case "keyboardSize":
        return scale(key);
      case "commands":
        return <Reference key={key} a={a} />;
      case "extras":
        return <Extras a={a} key="extras" />;
      case "privacy":
        return (
          <div key={key} className="privacy-controls">
            <a href="/account">Devices, privacy, guest history and sync →</a>
            {children}
          </div>
        );
      case "difficulty":
        return s.mode === "Zen" ? (
          <p key={key}>Zen requires the correct key. Choose another mode to change difficulty.</p>
        ) : (
          pick(key)
        );
      case "strict":
      case "lockWord":
        return available(key, s) ? (
          toggle(key)
        ) : filtering ? (
          <p key={key}>{toggles[key]} is available in Normal difficulty outside Zen.</p>
        ) : null;
      case "dictionary":
        return (
          <div key={key}>
            <h3>Generated words</h3>
            {pick(key)}
          </div>
        );
      case "pace":
        return (
          <div key={key}>
            <h3>Training targets</h3>
            <p>
              Set a target to compare it with your report. Zero turns it off. Zen hides speed and the pace
              marker.
            </p>
            {amount(key)}
          </div>
        );
    }
    if (key in limits) return amount(key as Amount);
    if (key in toggles) return toggle(key as Bool);
    return pick(key as Option);
  }
  const goBack = () => a.open(null);
  const from = new URLSearchParams(location.search).get("from");
  const backLabel =
    from === "learn" ? "Back to Learn" : from === "account" ? "Back to account" : "Back to practice";
  return (
    <main className="settings-page" ref={root} tabIndex={-1} aria-labelledby="settings-title">
      <header className="settings-masthead">
        <button className="brand flex items-center" onClick={goBack} title={backLabel}>
          <span className="brand-mark" aria-hidden="true" />
          mantistype
        </button>
        <div className="tools flex items-center">
          <button
            className="return-practice stats-toggle"
            onClick={goBack}
            aria-label={backLabel}
            title={backLabel + " (Esc)"}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>{backLabel}</span>
          </button>
        </div>
      </header>
      <div className="settings-inner">
      <div className="settings-tools">
        <h1 id="settings-title">Settings</h1>
        <div className="settings-search">
          <Search size={17} aria-hidden="true" />
          <input
            ref={searchInput}
            type="text"
            value={query}
            aria-label="Search settings"
            placeholder="Search settings"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => filter(e.currentTarget.value)}
          />
          {query && (
            <button aria-label="Clear search" onClick={() => filter("")}>
              <X size={16} />
            </button>
          )}
        </div>
        {!!groups.length && (
          <select
            className="section-picker"
            aria-label="Jump to section"
            value={groups.some((g) => g.index === active) ? active : groups[0]!.index}
            onChange={(e) => navigate(Number(e.currentTarget.value))}
          >
            {groups.map(({ title, index }) => (
              <option key={title} value={index}>
                {title}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="settings-layout">
        <nav aria-label="Settings sections">
          {groups.map(({ title, Icon, index }) => (
            <button
              key={title}
              aria-current={index === active ? "location" : undefined}
              onClick={() => navigate(index)}
            >
              <Icon size={16} aria-hidden="true" />
              {title}
            </button>
          ))}
        </nav>
        <div className="settings-content panel">
          {!groups.length && (
            <div className="settings-empty" role="status">
              <h2>No matching settings</h2>
              <p>Try a setting name, such as font, difficulty or sound.</p>
              <button className="secondary" onClick={() => filter("")}>
                Clear search
              </button>
            </div>
          )}
          {groups.map(({ title, Icon, index, fields }) => {
            const expanded = filtering || !closed.includes(index);
            return (
              <section
                key={title}
                data-index={index}
                tabIndex={-1}
                id={"preferences-" + index}
                aria-label={title}
              >
                <h2>
                  <button
                    aria-expanded={expanded}
                    aria-controls={"group-" + index}
                    aria-disabled={filtering}
                    onClick={() => {
                      if (!filtering)
                        collapse((prev) => (expanded ? [...prev, index] : prev.filter((n) => n !== index)));
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    {title === "Shortcuts" ? "Keyboard shortcuts and commands" : title}
                    {!filtering && <ChevronDown size={18} aria-hidden="true" />}
                  </button>
                </h2>
                <div id={"group-" + index} hidden={!expanded} className="preference-group">
                  {title === "Appearance" && preview}
                  {fields.map(field)}
                  {["Keyboard", "Difficulty & practice"].includes(title) && !filtering && (
                    <a className="underline" href={title === "Keyboard" ? "/learn" : "/learn#workouts"}>
                      Open {title === "Keyboard" ? "touch typing lessons" : "training workouts"} →
                    </a>
                  )}
                  {title === "Difficulty & practice" && !filtering && (
                    <p>
                      Choose Drills for focused practice. After a test, retry the passage or practice missed
                      words separately.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      </div>
    </main>
  );
}
