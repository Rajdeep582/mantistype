import { useLayoutEffect, useRef, useState } from "react";
import {
  X,
  Check,
  CircleUserRound,
  Info,
  Search,
  Infinity as Free,
  FilePenLine,
  ArrowLeft,
  Trash2,
  Keyboard,
  History,
  Settings2,
  Download,
  Upload,
  Maximize,
  RotateCcw,
  Command,
} from "lucide-react";
import type { Actions, Panel } from "./actions";
import {
  modes,
  layouts,
  themes,
  switches,
  sizes,
  fonts,
  keyboardSizes,
  textWidths,
  defaults,
  guides,
  liveStats,
  durations,
  counts,
  languages,
  dictionaries,
  lengths,
} from "../settings";
import Auth from "./Auth";
import { reset, saveAll } from "../history/db";
import { Dashboard } from "./Dashboard";
import { download, restore, localHistory } from "../history/backup";
type Option = keyof typeof choices;
const choices = {
  theme: themes,
  layout: layouts,
  guide: guides,
  fingers: ["Fingertips", "Silhouettes"],
  size: sizes,
  font: fonts,
  keyboardSize: keyboardSizes,
  textWidth: textWidths,
  motion: ["Fluid", "Crisp", "Instant"],
  caret: ["Bar", "Block", "Underline"],
  stats: liveStats,
  sound: switches,
};
const names = {
  theme: "Theme",
  layout: "Key layout",
  guide: "Keyboard guide",
  fingers: "Finger style",
  size: "Typing font size",
  font: "Typing font",
  keyboardSize: "Keyboard size",
  textWidth: "Typing area width",
  motion: "Caret motion",
  caret: "Caret shape",
  stats: "Live stats",
  sound: "Switch sound",
};
const dots = ["#bba1ff", "#f0ece4", "#93979c", "#b7e083", "#90c5ed", "#ffc574"];
const toggles = {
  iso: "ISO keyboard",
  zones: "Color by finger",
  contrast: "High contrast",
  strict: "Require correct key",
  saveHistory: "Save new results",
  instantTab: "Restart instantly with Tab",
  errorSound: "Softer error sound",
  numbers: "Numbers",
  punctuation: "Punctuation",
  muted: "Mute sound",
};
type Bool = keyof typeof toggles;
const normalize = (s: string) => s.replace(/\s+/g, "").toLowerCase();
function match(query: string, item: string) {
  const q = normalize(query),
    name = normalize(item);
  if (name.startsWith(q)) return 0;
  if (name.includes(q)) return 1;
  let j = 0;
  for (const c of name) if (c === q[j]) j++;
  return j === q.length ? 2 : 3;
}
function Commands({ a, save, load }: { a: Actions; save: () => void; load: () => void }) {
  const [search, filter] = useState("");
  const [selected, select] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const actions: { text: string; act: () => void; icon: typeof Search; key?: string }[] = [];
  function add(text: string, act: () => void, icon = Command, key?: string) {
    actions.push({ text, act, icon, key });
  }
  add("Restart practice", a.restart, RotateCcw, "Tab + Enter");
  add("Settings", () => a.open("Settings"), Settings2, "Alt S");
  add("About mantistype", () => a.open("About"), Info);
  add("Profile", () => a.open("Profile"), CircleUserRound);
  add("Stats and session history", () => a.open("History"), History, "Alt H");
  add("Keyboard guide", () => a.open("Keyboard"), Keyboard, "Alt K");
  add("Toggle fullscreen", a.full, Maximize, "Alt F");
  add(a.s.muted ? "Enable sound" : "Mute sound", () => a.change({ muted: !a.s.muted }), Command, "Alt M");
  for (const mode of modes) add("Mode · " + mode, () => a.change({ mode }));
  for (const duration of durations)
    add("Time · " + duration + "s", () => a.change({ mode: "Time", duration }));
  for (const count of counts) add("Words · " + count, () => a.change({ mode: "Words", count }));
  for (const language of languages) add("Code · " + language, () => a.change({ mode: "Code", language }));
  for (const length of lengths) add("Quotes · " + length, () => a.change({ mode: "Quotes", length }));
  for (const key of Object.keys(choices) as Option[])
    for (const value of choices[key])
      add(names[key] + " · " + value + (key === "size" ? "px" : typeof value === "number" ? "%" : ""), () =>
        a.change({ [key]: value, ...(key === "sound" ? { muted: false } : {}) }),
      );
  for (const key of Object.keys(toggles) as Bool[])
    if (key !== "strict" || a.s.mode !== "Zen")
      add("Toggle · " + toggles[key], () => a.change({ [key]: !a.s[key] }));
  add("Word list", () => a.open("Word list"));
  if (a.user) {
    add("Export backup", save, Download);
    add("Import backup", load, Upload);
    add("Reset history", () => a.open("Reset history"), Trash2);
  }
  const list = actions
    .map((action) => ({ ...action, score: match(search, action.text) }))
    .filter((a) => a.score < 3)
    .sort((a, b) => a.score - b.score);
  useLayoutEffect(() => {
    container.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <>
      <div className="search flex items-center gap-3">
        <Search size={20} />
        <input
          aria-label="Search commands"
          placeholder="Search commands…"
          value={search}
          onChange={(e) => {
            filter(e.target.value);
            select(0);
            container.current?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              list[selected]?.act();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              select((selected + (e.key === "ArrowUp" ? -1 : 1) + list.length) % (list.length || 1));
            }
          }}
        />
        <button onClick={() => a.open(null)} aria-label="Close">
          <kbd>Esc</kbd>
        </button>
      </div>
      <div className="commands" ref={container}>
        {list.map(({ text, icon: Icon, act, key }, i) => (
          <button key={text} data-active={selected === i} onClick={act} onPointerMove={() => select(i)}>
            <Icon size={17} />
            {text}
            {key && <kbd>{key}</kbd>}
          </button>
        ))}
        {!list.length && <p>No commands match your search.</p>}
      </div>
    </>
  );
}
export default function Panels(a: Actions) {
  const { s, panel, open, change, notice } = a;
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [text, edit] = useState(a.custom);
  const [issue, report] = useState("");
  const [parent, back] = useState<Panel | null>(null);
  const close = () => open(null);
  useLayoutEffect(() => {
    const d = dialog.current!;
    d.showModal();
    d.scrollTop = 0;
    const focus =
      d.querySelector<HTMLElement>('.search input,.auth input,textarea,.picker button[data-active="true"]') ??
      d.querySelector<HTMLElement>(".dismiss");
    focus?.focus({ preventScroll: true });
    return () => d.close();
  }, [panel, a.user?.id]);
  const save = () => {
    download(s).catch(() => report("Unable to export history"));
  };
  const load = () => file.current?.click();
  const toggle = (key: Bool) => (
    <label key={key}>
      {toggles[key]}
      <input
        aria-label={toggles[key]}
        type="checkbox"
        checked={s[key]}
        onChange={() => change({ [key]: !s[key] }, false)}
      />
    </label>
  );
  const pick = (key: Option) => (
    <label key={key}>
      {names[key]}
      <select
        aria-label={names[key]}
        value={s[key]}
        onChange={(e) =>
          change(
            {
              [key]: key === "size" ? Number(e.target.value) : e.target.value,
              ...(key === "sound" ? { muted: false } : {}),
            },
            false,
          )
        }
      >
        {choices[key].map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
  const scale = (key: "size" | "keyboardSize" | "textWidth") => {
    const values = choices[key];
    const unit = key === "size" ? "px" : "%";
    const value = s[key] + unit;
    const progress = (100 * (s[key] - values[0])) / (values.at(-1)! - values[0]);
    return (
      <label className="scale-control">
        {names[key]}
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
            onChange={(e) => change({ [key]: e.target.valueAsNumber }, false)}
          />
          <b>{value}</b>
        </span>
      </label>
    );
  };
  const resetAppearance = () => {
    const { theme, font, size, textWidth, keyboardSize, contrast, stats, motion, caret } = defaults;
    change({ theme, font, size, textWidth, keyboardSize, contrast, stats, motion, caret }, false);
  };
  const keyboard = (
    <>
      <h3>Keyboard</h3>
      {panel === "Keyboard" && scale("keyboardSize")}
      {pick("layout")}
      {toggle("iso")}
      {pick("guide")}
      {pick("fingers")}
      {toggle("zones")}
      <p>Match the guide to your system layout. Auto uses the browser’s layout map when available.</p>
    </>
  );
  const resetAll = async () => {
    const ok = await reset();
    if (!ok) return report("Unable to clear your history. Please try again.");
    a.restart();
    notice("History cleared");
  };
  const dashboard = panel === "History" || panel === "Profile" || panel === "Save result";
  const locked = dashboard && !a.user;
  async function importLocal() {
    const owner = a.user?.id;
    if (!owner) return;
    try {
      const rows = await localHistory();
      if (!rows.length) return report("No earlier sessions on this device.");
      if (!(await saveAll(rows, owner))) return report("Import incomplete. Try again to resume.");
      close();
      notice("Earlier sessions imported.");
    } catch {
      report("Unable to read earlier sessions.");
    }
  }
  const start = () => {
    if (text.trim()) change({ mode: "Custom" }, true, text);
  };
  return (
    <dialog
      ref={dialog}
      className={
        panel === "About"
          ? "about-panel"
          : panel === "Settings"
            ? "drawer"
            : locked
              ? "auth-panel"
              : dashboard
                ? "dashboard"
                : ""
      }
      aria-label={locked ? "Sign in or register" : panel}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className={"panel " + (panel === "Commands" ? "command-panel" : "")}>
        {panel !== "Commands" && (
          <div className="panel-title flex items-center justify-between">
            {panel === "About" ? (
              <h2 className="brand flex items-center">
                <span className="brand-mark" aria-hidden="true" />
                <span>
                  <span className="sr-only">About </span>mantistype
                </span>
              </h2>
            ) : (
              !locked && <h2>{dashboard ? "Profile & stats" : panel}</h2>
            )}
            <button className="dismiss" aria-label="Close" onClick={close}>
              <X size={20} />
            </button>
          </div>
        )}
        {panel === "About" && (
          <div className="about-note">
            <p>I love typing, so I built mantistype for my daily practice. Now it’s open to everyone.</p>
            <p>
              I hope it helps you build speed and accuracy at your own pace. I’ll keep adding new ways to
              practice.
            </p>
            <p className="signature">Rajdeep Biswas</p>
          </div>
        )}
        {panel === "Commands" && <Commands a={a} save={save} load={load} />}
        {panel === "Settings" && (
          <>
            <div className="appearance-head">
              <h3>Appearance</h3>
              <button
                onClick={resetAppearance}
                title="Reset appearance without changing your exercise or history"
              >
                <RotateCcw size={13} />
                Restore defaults
              </button>
            </div>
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
            {pick("font")}
            {scale("size")}
            {scale("textWidth")}
            {scale("keyboardSize")}
            {pick("caret")}
            {pick("motion")}
            {pick("stats")}
            {toggle("contrast")}
            <h3>Practice</h3>
            {s.mode === "Zen" ? <p>Zen always requires the correct key.</p> : toggle("strict")}
            {toggle("instantTab")}
            {toggle("punctuation")}
            {toggle("numbers")}
            {keyboard}
            <h3>Sound</h3>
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
                  onChange={(e) => change({ volume: Number(e.target.value), muted: false }, false)}
                />
                <b>{Math.round(s.volume * 100)}%</b>
              </span>
            </label>
            {toggle("errorSound")}
            <h3>Data &amp; privacy</h3>
            {toggle("saveHistory")}
            <p>
              {a.user
                ? "Save completed tests to your account. Turn this off for private practice."
                : "Guest tests stay private. Sign in to save results and see your history."}
            </p>
            <p>
              Saved results include scores, timing and short key patterns. Built-in English drills also save
              word and phrase counts for Adaptive. Avoid sensitive custom text. Preferences stay in this
              browser.
            </p>
            {!a.user ? (
              <button className="secondary" onClick={() => open("Profile")}>
                Sign in or register
              </button>
            ) : (
              <div className="picker">
                <button onClick={importLocal} title="Copy earlier local results into this account">
                  <Upload size={16} />
                  Import earlier browser history
                </button>
                <button onClick={save}>
                  <Download size={16} />
                  Export backup
                </button>
                <button onClick={load}>
                  <Upload size={16} />
                  Import backup
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    back("Settings");
                    open("Reset history");
                  }}
                >
                  <Trash2 size={16} />
                  Reset history
                </button>
              </div>
            )}
          </>
        )}
        {locked ? (
          a.user === undefined ? (
            <p>Checking your session…</p>
          ) : (
            <Auth a={a} />
          )
        ) : (
          dashboard && <Dashboard key={a.user?.id} a={a} />
        )}
        {panel === "Theme" && (
          <div className="picker">
            {themes.map((theme, i) => (
              <button key={theme} data-active={s.theme === theme} onClick={() => change({ theme })}>
                <i style={{ background: dots[i] }} />
                {theme}
                {s.theme === theme && <Check size={16} />}
              </button>
            ))}
          </div>
        )}
        {panel === "Keyboard" && keyboard}
        {panel === "More modes" && (
          <div className="picker">
            <button onClick={() => change({ mode: "Zen" })}>
              <Free />
              Zen <small>Match each key at your own pace. No timer.</small>
            </button>
            <button onClick={() => open("Custom text")}>
              <FilePenLine />
              Custom text <small>Practice your own passage</small>
            </button>
          </div>
        )}
        {panel === "Custom text" && (
          <>
            <textarea
              aria-label="Custom passage"
              value={text}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) start();
              }}
              placeholder="Paste or write a passage…"
              rows={7}
            />
            <p>
              Enter matches a line break. Tabs become two spaces. Turn off “Save new results” in Settings to
              keep key patterns out of history.
            </p>
            <button className="primary" onClick={start} disabled={!text.trim()}>
              Start practice
            </button>
          </>
        )}
        {panel === "Word list" && (
          <>
            <div className="picker">
              {dictionaries.map((dictionary) => (
                <button
                  key={dictionary}
                  data-active={s.dictionary === dictionary}
                  onClick={() => change({ dictionary })}
                >
                  {dictionary}
                  <small>
                    {dictionary === "English"
                      ? "500 common words"
                      : dictionary === "English 1k"
                        ? "1,000 words"
                        : "2,000 words"}
                  </small>
                  {s.dictionary === dictionary && <Check size={16} />}
                </button>
              ))}
            </div>
            <h3>Include</h3>
            {toggle("punctuation")}
            {toggle("numbers")}
          </>
        )}
        {a.user && panel === "Reset history" && (
          <>
            <p>
              Delete all saved sessions and personal bests from your account on every device? Your preferences
              will stay the same.
            </p>
            <div className="flex gap-4">
              <button className="secondary" onClick={() => open(parent)}>
                <ArrowLeft size={16} />
                Cancel
              </button>
              <button className="primary remove" onClick={resetAll}>
                Delete history
              </button>
            </div>
          </>
        )}
        {issue && (
          <p role="alert" style={{ color: "var(--error)" }}>
            {issue}
          </p>
        )}
        <input
          hidden
          type="file"
          ref={file}
          accept="application/json,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f || !a.user) return;
            e.target.value = "";
            try {
              const data = await restore(f);
              if (!data.saved) return report("Import incomplete. Try again to resume.");
              change({
                ...data.settings,
                mode: data.settings.mode === "Custom" ? "Time" : data.settings.mode,
              });
              notice("Backup imported");
            } catch {
              report("Invalid mantistype backup. Nothing imported.");
            }
          }}
        />
      </div>
    </dialog>
  );
}
