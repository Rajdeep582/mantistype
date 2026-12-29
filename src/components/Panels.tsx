import { Loading } from "./Loading";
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
  Trophy,
  Settings,
  Download,
  Upload,
  Maximize,
  RotateCcw,
  Command,
} from "lucide-react";
import type { Actions, Panel } from "./actions";
import {
  sizes,
  modes,
  drills,
  limits,
  durations,
  counts,
  languages,
  lengths,
  dictionaries,
} from "../settings";
import { shortcuts, keyHint, type Shortcut } from "../shortcuts";
import { choices, names, toggles, unit, available, type Option, type Bool, type Amount } from "./preferences";
import SettingsPage, { controls, Appearance, sections } from "./SettingsPage";
import Auth from "./Auth";
import { reset, saveAll } from "../history/db";
import { Dashboard } from "./Dashboard";
import { Leaderboard } from "./Leaderboard";
import { download, restore, localHistory } from "../history/backup";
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
  const icons = { s: Settings, f: Maximize, h: History, k: Keyboard };
  for (const key of Object.keys(shortcuts) as Shortcut[]) {
    if (key === "x" && !a.running) continue;
    if ((key === "j" && !a.retry) || (key === "g" && a.s.mode === "Zen")) continue;
    add(shortcuts[key], () => a.shortcut(key), icons[key as keyof typeof icons] ?? Command, keyHint(key));
  }
  add("About mantistype", () => a.open("About"), Info);
  add("Leaderboard", () => a.open("Leaderboard"), Trophy);
  add("Profile", () => a.open("Profile"), CircleUserRound);
  add("More modes", () => a.open("More modes"));
  if (a.mistakes) add("Practice mistakes", a.mistakes);
  if (a.weak) add("Practice weak keys", a.weak);
  for (const [name, Icon] of sections) add("Settings · " + name, () => a.open("Settings", name), Icon);
  add("Custom text", () => a.open("Custom text"));
  const numeric = /^(time|words|adaptive|drills|size|pace|accuracy|consistency|volume)\s+(\d+)$/.exec(
    search.trim().toLowerCase(),
  );
  if (numeric) {
    const n = Number(numeric[2]);
    const key = (
      {
        time: "duration",
        words: "count",
        adaptive: "count",
        drills: "count",
        pace: "pace",
        accuracy: "accuracyGoal",
        consistency: "consistencyGoal",
      } as Record<string, Amount>
    )[numeric[1]!];
    if (key && n >= limits[key][0] && n <= limits[key][1])
      add(search.trim(), () =>
        a.change({
          [key]: n,
          ...(key === "duration"
            ? { mode: "Time" }
            : key === "count"
              ? {
                  mode: numeric[1] === "drills" ? "Drills" : numeric[1] === "adaptive" ? "Adaptive" : "Words",
                }
              : {}),
        }),
      );
    if (numeric[1] === "size")
      for (const size of sizes) if (size === n) add(search.trim(), () => a.change({ size }));
    if (numeric[1] === "volume" && n <= 100)
      add(search.trim(), () => a.change({ volume: n / 100, muted: false }));
  }
  for (const mode of modes) add("Mode · " + mode, () => a.change({ mode }));
  for (const duration of durations)
    add("Time · " + duration + "s", () => a.change({ mode: "Time", duration }));
  for (const count of counts) add("Words · " + count, () => a.change({ mode: "Words", count }));
  for (const language of languages) add("Code · " + language, () => a.change({ mode: "Code", language }));
  for (const length of lengths) add("Quotes · " + length, () => a.change({ mode: "Quotes", length }));
  for (const drill of drills) add("Drills · " + drill, () => a.change({ mode: "Drills", drill }));
  for (const key of Object.keys(choices) as Option[]) {
    if (!available(key, a.s) || key === "length" || key === "language" || key === "drill") continue;
    for (const value of choices[key])
      add(names[key] + " · " + value + unit(key), () =>
        a.change({ [key]: value, ...(key === "sound" ? { muted: false } : {}) }),
      );
  }
  for (const key of Object.keys(toggles) as Bool[])
    if (available(key, a.s)) add("Toggle · " + toggles[key], () => a.change({ [key]: !a.s[key] }));
  for (const ambient of ["Off", "Rain", "Pink", "Brown", "Vinyl"] as const)
    add("Ambient sound · " + ambient, () => a.change({ ambient }));
  for (const ghost of ["Off", "Personal best", "Leading run"] as const)
    if (ghost !== "Leading run" || a.user) add("Ghost pace · " + ghost, () => a.change({ ghost }));
  for (const [k, name] of Object.entries({
    glow: "Caret glow",
    trail: "Caret trail",
    wordBox: "Word highlight",
    flip: "Reverse text contrast",
    ligatures: "Lesson ligatures",
    cues: "Countdown and finish cues",
  }) as [keyof typeof a.s, string][])
    add("Toggle · " + name, () => a.change({ [k]: !a.s[k] }));
  add("Account · privacy and devices", () => location.assign("/account"));
  add("Word list", () => a.open("Word list"));
  if (a.user) {
    add("Export backup", save, Download);
    add("Import backup", load, Upload);
    add("Reset history", () => a.open("Reset history"), Trash2);
  }
  const invalid = numeric && !actions.some((v) => v.text === search.trim());
  const list = (invalid ? [] : actions)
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
        {!list.length && (
          <p>
            {numeric
              ? "Value outside the allowed range. Check the limits in Settings."
              : "No commands match your search."}
          </p>
        )}
      </div>
      <span className="sr-only" role="status">
        {list[selected]?.text}
      </span>
    </>
  );
}
export default function Panels(a: Actions) {
  const { s, panel, open, change, notice } = a;
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [text, edit] = useState(a.custom);
  const [copies, setCopies] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [issue, report] = useState("");
  const [parent, back] = useState<Panel | null>(null);
  const close = () => open(null);
  useLayoutEffect(() => {
    report("");
    const d = dialog.current;
    if (!d) return;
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
  const { toggle, pick } = controls(a);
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
    if (!text.trim()) return;
    let passage = text;
    if (shuffle) {
      const words = text.trim().split(/\s+/);
      for (let i = words.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [words[i], words[j]] = [words[j]!, words[i]!];
      }
      passage = text.replace(/\S+/g, () => words.pop()!);
    }
    if ((passage.length + 1) * copies - 1 > 100000)
      return report("Shorten the text to repeat it within 100,000 characters.");
    change({ mode: "Custom" }, true, Array(copies).fill(passage).join(" "));
  };
  const backupInput = (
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
  );
  if (panel === "Settings")
    return (
      <SettingsPage a={a}>
        {toggle("saveHistory")}
        <p>
          {a.user
            ? "Save completed tests to your account. Turn this off for private practice."
            : "Guest tests stay private. Sign in to save results and see your history."}
        </p>
        <p>
          Saved results include scores, timing and short key patterns. Built-in English drills also save word
          and phrase counts for Adaptive. Avoid sensitive custom text. Preferences stay in this browser.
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
        {backupInput}
        {issue && (
          <p role="alert" style={{ color: "var(--error)" }}>
            {issue}
          </p>
        )}
      </SettingsPage>
    );
  return (
    <dialog
      ref={dialog}
      className={
        panel === "About"
          ? "about-panel"
          : panel === "Leaderboard" || panel === "Public profile"
            ? "ranking-panel"
            : locked
              ? "auth-panel"
              : dashboard
                ? "dashboard"
                : ""
      }
      aria-label={locked ? "Sign in or register" : panel === "Theme" ? "Quick appearance" : panel}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (
          panel === "Custom text" &&
          e.key === "Enter" &&
          (e.ctrlKey || e.metaKey) &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault();
          start();
        }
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
              !locked && (
                <h2>
                  {(panel === "Leaderboard" || panel === "Public profile") && (
                    <Trophy size={21} aria-hidden="true" />
                  )}
                  {dashboard ? "Profile & stats" : panel === "Theme" ? "Quick appearance" : panel}
                </h2>
              )
            )}
            <button className="dismiss" aria-label="Close" onClick={close}>
              <X size={20} />
            </button>
          </div>
        )}
        {(panel === "Leaderboard" || panel === "Public profile") && <Leaderboard a={a} />}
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
        {locked ? (
          a.user === undefined ? (
            <Loading>Checking your session…</Loading>
          ) : (
            <Auth a={a} />
          )
        ) : (
          dashboard && <Dashboard key={a.user?.id} a={a} />
        )}
        {panel === "Theme" && <Appearance a={a} />}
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
            <h3>Key drills</h3>
            <div className="drill-grid">
              {drills.map((drill) => (
                <button
                  key={drill}
                  data-active={s.mode === "Drills" && s.drill === drill}
                  onClick={() => change({ mode: "Drills", drill })}
                >
                  {drill}
                </button>
              ))}
            </div>
          </div>
        )}
        {panel === "Custom text" && (
          <>
            <textarea
              aria-label="Custom passage"
              value={text}
              onChange={(e) => edit(e.target.value)}
              placeholder="Paste or write a passage…"
              rows={7}
            />
            <p>
              Enter matches a line break. Tabs become two spaces. Turn off “Save new results” in Settings to
              keep key patterns out of history.
            </p>
            <label>
              Repeat passage
              <select
                aria-label="Repeat passage"
                value={copies}
                onChange={(e) => setCopies(Number(e.currentTarget.value))}
              >
                {[1, 2, 3, 5, 10].map((n) => (
                  <option value={n} key={n}>
                    {n}×
                  </option>
                ))}
              </select>
            </label>
            <label>
              Shuffle words
              <input
                type="checkbox"
                aria-label="Shuffle words"
                checked={shuffle}
                onChange={(e) => setShuffle(e.currentTarget.checked)}
              />
            </label>
            <button className="primary mt-4" onClick={start} disabled={!text.trim()}>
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
            {toggle("symbols")}
            {pick("capitals")}
          </>
        )}
        {a.user && panel === "Reset history" && (
          <>
            <p>
              Delete all saved sessions and personal bests from your account on every device? Your preferences
              will stay the same.
            </p>
            <div className="flex gap-4">
              <button className="secondary" onClick={() => open(parent, "Data & privacy")}>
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
        {backupInput}
      </div>
    </dialog>
  );
}
