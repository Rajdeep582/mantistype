import { useAmbience } from "../useAmbience";
import { available } from "./availability";
import { Posture } from "./Posture";
import { Loading } from "../components/Loading";
import { lazy, Suspense, useMemo, useState, useEffect, useRef, useLayoutEffect } from "react";
import { ArrowLeft, ChevronRight, CircleUserRound, GraduationCap, Settings as Gear } from "lucide-react";
import { applySettings, layouts, loadSettings, saveSettings, type Settings } from "../settings";
import { account, useAccount } from "../account";
import {
  reconcile,
  progressWarning,
  journal,
  read,
  write,
  store,
  skillKey,
  weakest,
  confidence,
  today,
  type Journal,
} from "./progress";
import { series, curriculum, unlock, grams, type Start, type Task } from "./course";
import { defaults, type Options } from "./options";
import Trainer, { navigation } from "./Trainer";
import { transcription } from "./transcription";
import { expanded } from "../engine/corpus";
import "./studio.css";
const Library = lazy(() => import("./Library"));
const Community = lazy(() => import("./Community"));
const Account = lazy(() => import("./Account"));
const links = [
  "Course",
  "Weak keys",
  "Workouts",
  "Code",
  "Numpad",
  "Books",
  "Library",
  "Exams",
  "Games",
  "Together",
  "Progress",
];
const titles = [
  "Get settled",
  "Home row",
  "Top row",
  "Bottom row",
  "Letter patterns",
  "Shift & case",
  "Numbers & symbols",
  "Developer keys",
  "Speed & rhythm",
];
type Activity = {
  s: Settings;
  j: Journal;
  start: Start;
  update: (p: Partial<Journal>) => void;
};
export function Launch({ task, start, meta }: { task: Task; start: Start; meta?: string }) {
  return (
    <button className="launch" onClick={() => start(task)}>
      <span>
        {task.title}
        <small>{meta ?? task.hint ?? task.text.slice(0, 56)}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}
function Course({
  s,
  j,
  start,
  hand,
  change,
  lastUnit,
}: Activity & {
  lastUnit?: number;
  hand: string;
  change: (v: string) => void;
}) {
  const units = useMemo(() => curriculum(s, hand), [s.layout, s.iso, hand]);
  const mark = (t: Task) => j.marks[skillKey(s, t.id)];
  const placed = j.bookmarks[s.layout + ".placement" + (hand === "Both" ? "" : hand)] ?? 0;
  const unlocked = (i: number) =>
    i <= placed || units.slice(0, i).every((list, n) => n < placed || list.every((t) => mark(t)?.stars));
  const active = units.findIndex((list, i) => i >= placed && list.some((t) => !mark(t)?.stars));
  return (
    <>
      <div className="line">
        <h2>Learn touch typing</h2>
        <select aria-label="Hands" value={hand} onChange={(e) => change(e.target.value)}>
          {["Both", "Left", "Right"].map((v) => (
            <option key={v} value={v}>
              {v === "Both" ? "Both hands" : v + " hand"}
            </option>
          ))}
        </select>
        <button
          onClick={() =>
            start({
              id: "placement",
              placementHand: hand,
              title: "Placement",
              seconds: 60,
              text: series(hand === "Both" ? expanded : units[8]![0]!.text.split(" "), 320),
              hint: "Type for one minute. Accuracy and key speed determine where to begin.",
            })
          }
        >
          60s placement →
        </button>
      </div>
      <progress
        aria-label="Course completion"
        max={units.flat().length}
        value={units.flat().filter((t) => mark(t)?.stars).length}
      />
      <small>
        {units.flat().filter((t) => mark(t)?.stars).length} of {units.flat().length} lessons complete
      </small>
      <p>
        Start at home or place ahead. Earn a star with 90% accuracy. Two need 95% and the unit speed. Three
        need 98% and 75% consistency too.
      </p>
      <div className="units" key={hand}>
        {units.map((list, i) => {
          const count = list.filter((t) => mark(t)?.stars).length;
          return (
            <details key={i} open={i === (lastUnit ?? (active < 0 ? 8 : active))}>
              <summary>
                <b>{String(i).padStart(2, "0")}</b>
                <span>{titles[i]}</span>
                <small>{unlocked(i) ? count + " / " + list.length : "Locked"}</small>
              </summary>
              {!unlocked(i) ? (
                <p>Complete the previous units or take placement to unlock.</p>
              ) : (
                <>
                  {i === 0 && <Posture layout={s.layout} />}
                  <p>
                    {i === 0 ? "No speed target" : (i < 4 ? 20 : i < 7 ? 35 : 50) + " WPM target"} ·{" "}
                    {i === 0 ? "Feel the ridges under your index fingers." : "Build accuracy first."}
                  </p>
                  <div className="tiles">
                    {list.map((t) => {
                      const m = mark(t);
                      return (
                        <Launch
                          key={t.id}
                          task={t}
                          start={start}
                          meta={
                            m
                              ? ("★".repeat(m.stars) || "Try again") +
                                " · " +
                                Math.round(m.best) +
                                " WPM · " +
                                countLabel(m.attempts, "attempt")
                              : t.hint
                          }
                        />
                      );
                    })}
                  </div>
                </>
              )}
            </details>
          );
        })}
      </div>
    </>
  );
}
function Weak({ s, j, start, update }: Activity) {
  const [selected, set] = useState<string[]>([]),
    due = weakest(s, j, true),
    weak = weakest(s, j),
    step = unlock(s, j);
  const plan = (items: string[]) =>
    series(
      items.flatMap((c) => {
        const words = expanded.filter((w) => w.includes(c)).slice(0, 4);
        return c.length === 1 ? [c, c + c, ...words] : [c, ...words];
      }),
      36,
    );
  return (
    <>
      <h2>Weak keys</h2>
      <p>
        Review after 1, 3, 7 and 21 days. A small slip shortens the interval. Repeated errors restart it.
        Select any keys to practice them together.
      </p>
      <div className="line">
        {(["goal", "accuracy"] as const).map((k) => (
          <label key={k}>
            {k === "goal" ? "WPM" : "Accuracy %"}{" "}
            <input
              type="number"
              min={1}
              max={k === "goal" ? 250 : 100}
              defaultValue={j[k]}
              onBlur={(e) => {
                const v = Number.isFinite(e.target.valueAsNumber)
                  ? Math.max(1, Math.min(+e.target.max, Math.round(e.target.valueAsNumber)))
                  : j[k];
                e.target.value = String(v);
                update({ [k]: v });
              }}
            />
          </label>
        ))}
      </div>
      <div className="key-grid">
        {[...new Set([...step.keys, ...weak])].slice(0, 60).map((c) => {
          const skill = j.skills[skillKey(s, c)];
          return (
            <button
              key={c}
              aria-pressed={selected.includes(c)}
              onClick={() => set(selected.includes(c) ? selected.filter((v) => v !== c) : [...selected, c])}
              title={
                skill
                  ? skill.speed.toFixed(1) +
                    " WPM · " +
                    skill.accuracy.toFixed(1) +
                    "% · due " +
                    new Date(skill.due).toLocaleDateString()
                  : "New"
              }
            >
              {c}
              <progress max={1} aria-label={"Confidence for " + c} value={confidence(skill, j)} />
              <small>
                {!skill
                  ? "New"
                  : skill.due <= Date.now()
                    ? "Review"
                    : confidence(skill, j) === 1
                      ? "Ready"
                      : "Practice"}
              </small>
            </button>
          );
        })}
      </div>
      <div className="tiles">
        {!!selected.length && (
          <Launch
            start={start}
            task={{
              id: "picked",
              title: "Practice selected",
              text: plan(selected),
            }}
          />
        )}
        <Launch
          start={start}
          task={{
            id: "unlock",
            title: "Unlock letters · " + step.keys.length + " / 26",
            text: series([...step.words.slice(0, 40), ...step.keys.map((c) => c.repeat(3))], 50),
            hint: "Reach your targets on each unlocked letter with five or more samples.",
          }}
        />
        {!!due.length && (
          <Launch
            start={start}
            task={{
              id: "due",
              title: "Due today · " + due.length,
              text: plan(due.slice(0, 12)),
            }}
          />
        )}
        {!!weak.length && (
          <Launch
            start={start}
            task={{
              id: "weak",
              title: "Most difficult transitions",
              text: plan(weak.slice(0, 10)),
            }}
          />
        )}
      </div>
    </>
  );
}
function Workouts({ s, start, j }: Activity) {
  const [n, size] = useState(2),
    [count, take] = useState(50),
    [kind, pick] = useState("Frequent");
  const bank = kind === "Weak" ? weakest(s, j).filter((k) => k.length === n) : grams(s, n, kind);
  return (
    <>
      <h2>Workouts</h2>
      <p>Use Training controls to change the reading window, pace and corrections.</p>
      <div className="tiles">
        {[
          "Intervals · 4 pairs",
          "Read ahead",
          "Endurance · 5 minutes",
          "Accuracy anchor",
          "Memory flash",
          "Tape",
          "Metronome",
        ].map((v, i) => (
          <Launch
            key={v}
            start={start}
            task={{
              title: v,
              id: "work" + i,
              text: series(expanded, i === 4 ? 6 : i === 2 ? 1400 : 260),
              seconds: [15, 45, 300, 45, 30, 45, 45][i],
              round: i === 0 ? 0 : i === 3 ? 7 : undefined,
              hint: [
                "Alternate 15s fast and 45s at 98% accuracy.",
                "Read the next word before typing the current one.",
                "Settle into a sustainable rhythm.",
                "Aim for at least 98% accuracy.",
                "Memorize the prompt before it disappears. Use Peek for a reminder.",
                "Keep your eyes on the fixed caret.",
                "One beat per key. Enable sound for audible beats.",
              ][i],
            }}
          />
        ))}
      </div>
      <h3>Letter combinations</h3>
      <div className="line">
        <select aria-label="Pattern" value={kind} onChange={(e) => pick(e.target.value)}>
          {["Frequent", "Same finger", "Doubles", "Weak"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Pattern length" value={n} onChange={(e) => size(+e.target.value)}>
          {[2, 3, 4].map((v) => (
            <option key={v} value={v}>
              {v} letters
            </option>
          ))}
        </select>
        <select aria-label="Set size" value={count} onChange={(e) => take(+e.target.value)}>
          {[50, 100, 200].map((v) => (
            <option key={v} value={v}>
              Top {v}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={!bank.length}
          onClick={() =>
            start({
              id: "grams" + kind + n,
              title: kind + " · " + n + " letters",
              text: series(bank.slice(0, count), count),
            })
          }
        >
          Practice
        </button>
      </div>
      <p>{bank.slice(0, 15).join("  ·  ") || "No matching history yet."}</p>
      <details>
        <summary>Free writing</summary>
        <Writing />
      </details>
    </>
  );
}
function countLabel(count: number, unit: string) {
  return count + " " + unit + (count === 1 ? "" : "s");
}
function Writing() {
  const [text, set] = useState(""),
    [start, begin] = useState(0),
    [time, now] = useState(0);
  return (
    <>
      <textarea
        rows={6}
        aria-label="Free writing"
        value={text}
        onChange={(e) => {
          if (!start) begin(Date.now());
          set(e.target.value);
          now(Date.now());
        }}
      />
      <p>
        {countLabel(text.trim() ? text.trim().split(/\s+/).length : 0, "word")} ·{" "}
        {Math.round((text.length * 12000) / Math.max(1000, time - start))} WPM ·{" "}
        {Math.round((time - start) / 1000)}s · unsaved
      </p>
      <div className="line">
        <button
          disabled={!text}
          onClick={() => {
            if (confirm("Clear this draft?")) {
              set("");
              begin(0);
              now(0);
            }
          }}
        >
          Clear draft
        </button>
        <button
          disabled={!text}
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            a.download = "writing.txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          }}
        >
          Save text
        </button>
      </div>
    </>
  );
}
function Progress({ j, update }: Activity) {
  const xp = Object.values(j.days).reduce((n, v) => n + v.xp, 0),
    level = Math.floor(Math.sqrt(xp / 100));
  const rows = Object.entries(j.days),
    day = j.days[today()],
    total = rows.reduce((n, [, v]) => v.ms + n, 0);
  const recent = Array.from({ length: 28 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - 27 + i);
    const ms = j.days[today(date)]?.ms ?? 0;
    const label =
      date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
      " · " +
      (ms < 60000 ? Math.floor(ms / 1000) + " sec" : Math.floor(ms / 60000) + " min");
    return { label, ms };
  });
  let streak = 0,
    freezes = 2;
  // Spend a freeze only on gaps between practice days, never before the first session.
  let gap = 0;
  for (let i = day && day.ms >= 10000 ? 0 : 1; i < rows.length + 3; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    if ((j.days[today(date)]?.ms ?? 0) >= 10000) {
      freezes -= gap;
      gap = 0;
      streak++;
    } else if (++gap > freezes) break;
  }
  return (
    <>
      <h2>Progress</h2>
      <p>
        Level {1 + level} · {freezes} of 2 streak freezes available · Practice 10 seconds to count a day
      </p>
      <progress
        max={(2 * level + 1) * 100}
        value={xp - level * level * 100}
        aria-label="Progress to next level"
      />
      <div className="big-count">
        {streak}{" "}
        <small>
          {streak === 1 ? "day" : "days"} · {total > 0 && total < 60000 ? "<1" : Math.round(total / 60000)}{" "}
          min · {rows.reduce((n, [, v]) => n + v.xp, 0)} XP
        </small>
      </div>
      <p>Up to two missed days can bridge a streak. Daily goals follow local time.</p>
      {(["minutes", "words"] as const).map((k) => {
        const actual = Math.floor(k === "minutes" ? (day?.ms ?? 0) / 60000 : (day?.words ?? 0));
        return (
          <label className="line" key={k}>
            {actual} /{" "}
            <input
              type="number"
              min={1}
              max={9999}
              defaultValue={j[k]}
              onBlur={(e) => {
                const value = Number.isFinite(e.target.valueAsNumber)
                  ? Math.max(1, Math.min(9999, Math.round(e.target.valueAsNumber)))
                  : j[k];
                e.target.value = String(value);
                update({ [k]: value });
              }}
            />{" "}
            {k}
            <progress max={j[k]} value={actual} />
          </label>
        );
      })}
      <h3>Last four weeks</h3>
      <ul className="practice-days" aria-label="Daily practice time">
        {recent.map(({ label, ms }) => (
          <li
            key={label}
            title={label}
            aria-label={label}
            style={{
              opacity: ms >= 10000 ? Math.min(1, 0.4 + (0.6 * ms) / (60000 * j.minutes)) : 0.12,
            }}
          />
        ))}
      </ul>
      <small>
        {countLabel(recent.filter((v) => v.ms >= 10000).length, "active day")} ·{" "}
        {countLabel(Math.floor(recent.reduce((total, v) => total + v.ms, 0) / 60000), "minute")}
      </small>
      <h3>Milestones</h3>
      <div className="tiles">
        {[
          ["Perfect 50", "50 words with no errors"],
          ["Steady hands", "90% consistency over 30 seconds"],
          ["Reader", "Finish a book page with 90% accuracy"],
          ["Master", "30 seconds in Master mode"],
        ].map(([badge, goal]) => (
          <p key={badge}>
            {j.badges.includes(badge!) ? "★" : "☆"} {badge}
            <br />
            <small>{goal}</small>
          </p>
        ))}
      </div>
      <p>
        {j.badges
          .filter((b) => !["Perfect 50", "Steady hands", "Reader", "Master"].includes(b))
          .map((b) =>
            b.replace(
              /^unit (\d+)\.(\d+)\.(.*)$/,
              (_, u, n, hand) => titles[+u] + " · Lesson " + (+n + 1) + " (" + hand + ")",
            ),
          )
          .join(" · ") || "Finish a lesson or type 50 words without errors."}
      </p>
      <p>
        {account()
          ? "Use Account to sync your progress."
          : "Saved on this device while practicing as a guest."}
      </p>
    </>
  );
}
function More({ j, start, page, s }: Activity & { page: string }) {
  const numbers = ["456", "123", "789", "159", "753", "8520", "44.02", "30+12", "65-17", "7*8", "36/4"];
  const tasks: Task[] =
    page === "Numpad"
      ? [
          ...["Home · 456", "All digits", "Decimals and operators"].map((title, i) => ({
            title,
            id: "pad" + i,
            pad: true,
            text: series(i === 0 ? ["454", "656", "555", "645"] : numbers.slice(0, i === 1 ? 6 : 11), 40),
          })),
          {
            id: "function",
            title: "Function row · F2, F4, F7–F10",
            physical: true,
            text: series(["②", "④", "⑦", "⑧", "⑨", "⑩"], 32).replaceAll(" ", ""),
          },
          {
            id: "navigation",
            title: "Navigation keys",
            physical: true,
            text: series(Object.values(navigation).slice(0, 8), 40).replaceAll(" ", ""),
          },
        ]
      : page === "Games"
        ? ["Cascade", "Pulse", "Sprint"].map((title, i) => ({
            id: title,
            title,
            seconds: 60,
            game: title,
            hint: [
              "Finish each word before it drops.",
              "Press in time with the pulse.",
              "Chain correct keys to grow your multiplier.",
            ][i],
            text: series(
              [
                ...expanded.slice(0, 200),
                ...weakest(s, j)
                  .slice(0, 20)
                  .flatMap((pattern) => expanded.filter((word) => word.includes(pattern)).slice(0, 3)),
              ],
              320,
            ),
          }))
        : [
            ["dest", "SSC DEST", 900, 0],
            ["chsl", "CHSL English", 600, 35],
            ["hindi", "CHSL Hindi", 600, 30],
            ["cpct", "CPCT practice", 900, 0],
            ["court", "High Court practice", 600, 40],
            ["chat", "Chat support", 60, 0],
          ].map(([id, title, seconds, min]) => ({
            id: String(id),
            title: String(title),
            seconds: Number(seconds),
            min: Number(min),
            exam: true,
            text: transcription(String(id)),
            hint: Number(seconds) / 60 + " min · " + (min ? min + " WPM" : "transcription"),
          }));
  return (
    <>
      <h2>{page}</h2>
      {page === "Exams" && (
        <p>Unofficial practice. Adjust time, correction limits and error tolerance in Training controls.</p>
      )}
      <div className="tiles">
        {tasks.map((task) => (
          <Launch key={task.id} task={task} start={start} />
        ))}
      </div>
    </>
  );
}
const choices = {
  view: ["Normal", "Look 1", "Look 2", "Tape", "Memory", "Paragraph"],
  confidence: ["Off", "On", "Max"],
  script: ["System", "InScript", "Remington"],
  geometry: ["Standard", "Split", "Ortholinear", "Compact", "TKL", "Full", "JIS"],
  indent: ["Manual", "Tab", "Auto"],
};
const ranges = {
  tempo: [0, 200],
  gate: [0, 250],
  burst: [0, 300],
  rest: [0, 120],
  flash: [1, 15],
  tape: [10, 80],
  extra: [0, 100],
  tolerance: [1, 20],
  zoom: [80, 150],
};
const groups = [
  ["Reading", ["view", "zoom", "tape", "flash", "syntax", "comments", "indent"]],
  ["Accuracy", ["confidence", "blind", "lazy", "tolerance", "script"]],
  ["Pace & breaks", ["gate", "burst", "tempo", "half", "rest", "noTimer", "extra"]],
  ["Keyboard & guidance", ["geometry", "emulate", "arcs", "voice", "padOnly"]],
] as const;
function trainingOptions(): Options {
  const saved = read<Record<string, unknown>>("training", {});
  const result = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Options)[]) {
    const input = saved[key];
    const range = ranges[key as keyof typeof ranges];
    const options = choices[key as keyof typeof choices];
    if (
      range
        ? typeof input === "number" && Number.isInteger(input) && input >= range[0]! && input <= range[1]!
        : options
          ? typeof input === "string" && options.includes(input)
          : typeof input === "boolean"
    )
      Object.assign(result, { [key]: input });
  }
  return result;
}

function Controls({ o, set, page }: { page: string; o: Options; set: (o: Options) => void }) {
  const labels: Record<keyof Options, string> = {
    view: "Reading window",
    confidence: "Backspace limits",
    tempo: "Beat · WPM",
    half: "Half tempo",
    gate: "Minimum WPM",
    burst: "Minimum word WPM",
    blind: "Hide errors",
    lazy: "Accept plain accents",
    tape: "Tape caret %",
    indent: "Code indent",
    comments: "Keep comments",
    script: "Hindi mapping",
    geometry: "Keyboard shape",
    emulate: "Emulate selected layout",
    arcs: "Home arcs",
    voice: "Speak reach",
    rest: "Break every min",
    tolerance: "Exam tolerance %",
    extra: "Extra time %",
    noTimer: "Untimed",
    zoom: "Text scale %",
    padOnly: "Require keypad",
    syntax: "Highlight syntax",
    flash: "Flash seconds",
  };
  return (
    <details className="controls">
      <summary>Training controls</summary>
      <p>
        Set a target to zero to turn it off. Backspace limits keep corrections inside the word (On) or disable
        them (Max). Breaks last 20 seconds.
      </p>
      {groups.map(([name, keys]) => (
        <fieldset key={name}>
          <legend>{name}</legend>
          <div className="control-grid">
            {keys.map((k) => {
              if (!available("Exams") && (k === "tolerance" || k === "extra")) return null;
              if (!available("Library") && !available("Exams") && k === "script") return null;
              if (["indent", "comments", "syntax"].includes(k) && page !== "Code") return null;
              if (k === "padOnly" && page !== "Numpad") return null;
              if (k === "arcs" && page !== "Course") return null;
              if (k === "tape" && o.view !== "Tape" && page !== "Workouts") return null;
              if (k === "flash" && o.view !== "Memory" && page !== "Workouts") return null;
              if (k === "half" && !o.tempo && page !== "Games" && page !== "Workouts") return null;
              const v = o[k],
                options = choices[k as keyof typeof choices],
                range = ranges[k as keyof typeof ranges];
              return (
                <label key={k} htmlFor={"training-" + k}>
                  {labels[k]}
                  {typeof v === "boolean" ? (
                    <input
                      id={"training-" + k}
                      type="checkbox"
                      checked={v}
                      onChange={() => set({ ...o, [k]: !v })}
                    />
                  ) : options ? (
                    <select
                      id={"training-" + k}
                      value={v}
                      onChange={(e) => set({ ...o, [k]: e.target.value })}
                    >
                      {options.map((q) => (
                        <option key={q}>{q}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={"training-" + k}
                      type="number"
                      min={range[0]}
                      max={range[1]}
                      defaultValue={v}
                      onBlur={(e) => {
                        const next = Number.isFinite(e.target.valueAsNumber)
                          ? Math.round(Math.max(range[0]!, Math.min(range[1]!, e.target.valueAsNumber)))
                          : v;
                        e.target.value = String(next);
                        set({ ...o, [k]: next });
                      }}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </details>
  );
}
function section() {
  try {
    return (
      links.find(
        (v) =>
          available(v) &&
          v.toLowerCase() ===
            decodeURIComponent(location.hash.slice(1) || location.pathname.split("/")[2] || "").toLowerCase(),
      ) ?? "Course"
    );
  } catch {
    return "Course";
  }
}
function settingsLink(page: string) {
  return "/settings?from=learn#" + encodeURIComponent(page.toLowerCase());
}
function Learn({ page }: { page: string }) {
  const [s, settings] = useState(loadSettings),
    [o, options] = useState(trainingOptions),
    [j, refresh] = useState(() => journal());
  useEffect(() => {
    applySettings(s);
  }, [s]);
  useAmbience(s);
  const [task, set] = useState<Task>(),
    [attempt, retry] = useState(0);
  const navigation = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const strip = navigation.current;
    if (!strip) return;
    const current = strip.querySelector<HTMLElement>('[aria-current="page"]');
    if (!current) return;
    const reveal = () => {
      if (strip.scrollWidth <= strip.clientWidth) return;
      const item = current.getBoundingClientRect();
      const bounds = strip.getBoundingClientRect();
      if (item.left < bounds.left || item.right > bounds.right - 16)
        strip.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [page, task]);
  const [hand, changeHand] = useState("Both");
  const [lastUnit, rememberUnit] = useState<number>();
  useEffect(() => {
    const hash = () => {
      window.scrollTo(0, 0);
      set(undefined);
      refresh(journal());
    };
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);
  const start: Start = (t) => {
    retry((i) => i + 1);
    if (t.unit !== undefined) rememberUnit(t.unit);
    set(t);
    refresh(journal());
    window.scrollTo(0, 0);
  };
  const activity = {
    s,
    j,
    start,
    update: (p: Partial<Journal>) => {
      const v = { ...j, ...p };
      store(v);
      refresh(v);
    },
  };
  if (task) {
    const config = { ...o, ...task.assigned };
    if (task.id === "work1" || task.title === "Read ahead") config.view = "Look 1";
    if (task.id === "work4") config.view = "Memory";
    if (task.id === "work5") config.view = "Tape";
    if (task.id === "work6" || task.title === "Steady rhythm") config.tempo ||= 50;
    return (
      <Trainer
        key={attempt}
        task={task}
        advance={
          task.unit === undefined
            ? undefined
            : (() => {
                const units = curriculum(s, hand);
                const tasks = units[task.unit!]!;
                return (
                  tasks[tasks.findIndex((v) => v.id === task.id) + 1] ??
                  (tasks.every((v) => v.id === task.id || j.marks[skillKey(s, v.id)]?.stars)
                    ? units[task.unit! + 1]?.[0]
                    : undefined)
                );
              })()
        }
        s={s}
        o={config}
        exit={() => {
          set(undefined);
          refresh(journal());
        }}
        next={start}
      />
    );
  }
  return (
    <div className="learn-shell">
      <nav ref={navigation} aria-label="Practice sections">
        {links.map((v) =>
          !available(v) ? (
            <button key={v} className="upcoming" disabled>
              {v} <small>Coming Soon</small>
            </button>
          ) : (
            <a
              key={v}
              aria-current={v === page ? "page" : undefined}
              href={"#" + encodeURIComponent(v.toLowerCase())}
            >
              {v}
            </a>
          ),
        )}
      </nav>
      <div className="workspace">
        <div className="line top">
          <small>Practice studio</small>
          <select
            aria-label="Layout"
            value={s.layout}
            onChange={(e) => {
              const next = {
                ...s,
                layout: e.target.value as Settings["layout"],
              };
              if (!saveSettings(next)) window.dispatchEvent(new Event("mantis-storage-error"));
              settings(next);
            }}
          >
            {layouts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        {page !== "Progress" && (
          <Controls
            key={page}
            page={page}
            o={o}
            set={(v) => {
              options(v);
              if (!write("training", v)) window.dispatchEvent(new Event("mantis-storage-error"));
            }}
          />
        )}
        <Suspense fallback={<Loading>Opening section…</Loading>}>
          <div className="studio-section" key={page}>
            {!s.saveHistory && ["Course", "Weak keys", "Progress"].includes(page) && (
              <p role="status">
                History is off. Enable it in{" "}
                <a className="underline" href={settingsLink(page)}>
                  Settings
                </a>{" "}
                to save progress and unlock lessons.
              </p>
            )}
            {page === "Course" ? (
              <Course lastUnit={lastUnit} key={s.layout} {...activity} hand={hand} change={changeHand} />
            ) : page === "Weak keys" ? (
              <Weak key={s.layout} {...activity} />
            ) : page === "Workouts" ? (
              <Workouts {...activity} />
            ) : page === "Together" ? (
              <Community start={start} />
            ) : page === "Progress" ? (
              <Progress {...activity} />
            ) : ["Books", "Library", "Code"].includes(page) ? (
              <Library key={page} start={start} page={page} options={o} />
            ) : (
              <More page={page} {...activity} />
            )}
          </div>
        </Suspense>
      </div>
    </div>
  );
}
export default function Studio() {
  const user = useAccount(),
    path = location.pathname.replace(/\/+$/, "");
  const [page, nav] = useState(section);
  useEffect(() => {
    const select = () => nav(section());
    window.addEventListener("hashchange", select);
    return () => window.removeEventListener("hashchange", select);
  }, []);
  const [ready, done] = useState(false);
  const [problem, warn] = useState("");
  useEffect(() => {
    applySettings(loadSettings());
  }, []);
  useEffect(() => {
    const sync = () => warn("Course progress could not sync. Reopen Learn when connected to retry.");
    const local = () => warn("Changes could not be saved on this device. Check your browser storage.");
    window.addEventListener("mantis-storage-error", local);
    window.addEventListener("mantis-sync-error", sync);
    return () => {
      window.removeEventListener("mantis-storage-error", local);
      window.removeEventListener("mantis-sync-error", sync);
    };
  }, []);
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".studio > header");
    if (!bar) return;
    const observer = new ResizeObserver(() => {
      if (bar.offsetHeight) bar.parentElement?.style.setProperty("--studio-bar", bar.offsetHeight + "px");
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (user === undefined) return;
    if (user && read("sync", false)) done(false);
    let active = true;
    warn(progressWarning());
    async function restore() {
      if (user && read("sync", false)) {
        await reconcile(user.id);
      }
    }
    void restore()
      .catch((error) => {
        if (active)
          warn(
            error?.status === 409
              ? "Saved progress differs on this device and in the cloud. Both copies are unchanged. Download them in Account before choosing how to continue."
              : "Could not restore course progress. Showing this device’s copy.",
          );
      })
      .finally(() => {
        if (active) done(true);
      });
    return () => {
      active = false;
    };
  }, [user]);
  return (
    <main className="studio">
      <header className="chrome">
        <a href="/" className="brand flex items-center">
          <span className="brand-mark" aria-hidden="true" />
          mantistype
        </a>
        <div className="tools flex items-center">
          <a href="/" className="stats-toggle" title="Test">
            <ArrowLeft aria-hidden="true" />
            <span>Test</span>
          </a>
          <a
            href="/learn"
            className="learn-link"
            aria-current={path.startsWith("/learn") ? "page" : undefined}
            title="Learn and train"
          >
            <GraduationCap aria-hidden="true" />
            <span>Learn</span>
          </a>
          <a
            href="/account"
            className="account-toggle"
            aria-current={path === "/account" ? "page" : undefined}
            title={user?.displayName ?? "Account"}
          >
            <CircleUserRound aria-hidden="true" />
            <span>{user?.displayName ?? "Account"}</span>
          </a>
          <i />
          <a
            className="settings-link"
            href={
              path.startsWith("/learn")
                ? settingsLink(page)
                : path === "/account"
                  ? "/settings?from=account"
                  : "/settings"
            }
            aria-label="Settings"
            title="Settings"
          >
            <Gear aria-hidden="true" />
          </a>
        </div>
      </header>
      {problem && (
        <p role="alert" className="storage-alert">
          {problem} <button onClick={() => warn("")}>Dismiss</button>
        </p>
      )}
      <Suspense fallback={<Loading>Opening…</Loading>}>
        {ready && user !== undefined ? (
          path.startsWith("/learn") ? (
            <Learn key={user?.id} page={page} />
          ) : (
            <Account key={user?.id} />
          )
        ) : (
          <Loading>Opening practice…</Loading>
        )}
      </Suspense>
      <footer>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </footer>
    </main>
  );
}
