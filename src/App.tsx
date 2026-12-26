import { lazy, Suspense, useLayoutEffect, useEffect, useRef, useState } from "react";
import {
  Settings2,
  Maximize,
  Minimize,
  ChartNoAxesColumn,
  CircleUserRound,
  Info,
  Volume2,
  VolumeX,
  RotateCcw,
  Globe,
  ChevronDown,
  Timer,
  Keyboard,
  Palette,
  X,
} from "lucide-react";
import {
  plainDrill,
  loadSettings,
  saveSettings,
  guides,
  difficulties,
  modes,
  themes,
  wordModes,
  type Settings,
} from "./settings";
import { Toolbar, detail } from "./components/Toolbar";
import type { Panel } from "./components/actions";
import { cycle, shortcuts, type Shortcut } from "./shortcuts";
import { Practice } from "./practice";
import { corpus, openingSeed } from "./engine/corpus";
import { composing } from "./engine/session";
import { keyboardAPI } from "./engine/layout";
import type { Result } from "./history/analyze";
import { run, saveAll, practiceRows, remember, forgetPractice } from "./history/db";
import { sound } from "./audio";
import { account, useAccount, startSession } from "./account";
const Panels = lazy(() => import("./components/Panels"));
const Results = lazy(() => import("./components/Results"));
const sessionReady = startSession();
const initial = loadSettings();
let firstVisit = false;
try {
  firstVisit = !localStorage.getItem("keyflow.settings");
} catch {
  /* Restricted storage */
}
if (initial.mode === "Custom") initial.mode = "Time";
saveSettings(initial);
function App() {
  const [s, set] = useState(initial);
  const user = useAccount();
  const lastAccount = useRef(user?.id);
  useLayoutEffect(() => {
    if (lastAccount.current !== user?.id) forgetPractice();
    if (lastAccount.current && lastAccount.current !== user?.id) {
      showResult(null);
      begin((i) => i + 1);
      open(null);
      focus.current = null;
      review.current = null;
      repeat.current = "";
      setMessage("");
    }
    lastAccount.current = user?.id;
  }, [user?.id]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const leavingSettings = useRef(false);
  // Preserve the live practice and its clock behind the Settings page.
  function open(next: Panel | null, section?: string) {
    if (next === "Settings" && !history.state?.settings) history.pushState({ settings: true, section }, "");
    if (next !== "Settings" && history.state?.settings && !leavingSettings.current) {
      leavingSettings.current = true;
      history.back();
    }
    setPanel(next);
  }
  useEffect(() => {
    if (history.state?.settings) history.replaceState(null, "");
    const navigate = () => {
      leavingSettings.current = false;
      const settings = history.state?.settings;
      setPanel((current) => (settings ? "Settings" : current === "Settings" ? null : current));
    };
    window.addEventListener("popstate", navigate);
    return () => window.removeEventListener("popstate", navigate);
  }, []);
  const [result, showResult] = useState<Result | null>(null);
  const [attempt, begin] = useState(0);
  const [isFull, setFull] = useState(false);
  const [message, setMessage] = useState("");
  const [refresh, update] = useState<null | (() => void)>(null);
  const timer = useRef(0);
  const stage = useRef<HTMLElement>(null);
  const currentSettings = useRef(s);
  currentSettings.current = s;
  const practice = useRef<Practice | null>(null);
  const custom = useRef("");
  const repeat = useRef("");
  const review = useRef<{ id: string; text: string; missed: string[]; failed: boolean } | null>(null);
  const report = result && review.current?.id === result.id ? review.current : null;
  const lastGuide = useRef<Settings["guide"]>("Full");
  const previousPassage = useRef("");
  const focus = useRef<Result | null>(null);
  const restartKeys = useRef({ until: 0, instant: false, enterHeld: false });

  function notice(text: string) {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(""), 3400);
  }
  function finishZen() {
    if (!practice.current?.s.completedWords) notice("Complete a word to finish Zen");
    else practice.current.finish();
  }
  function restart() {
    open(null);
    showResult(null);
    begin((i) => i + 1);
  }
  function retry() {
    const text = report?.text ?? practice.current?.s.target.join("");
    if (!text) return notice("Start a test to retry the same passage");
    repeat.current = text;
    restart();
  }
  function practiceMisses() {
    if (report?.missed.length) change({ mode: "Custom" }, true, report.missed.join(" "));
  }
  function practiceWeak() {
    focus.current = result;
    change({ mode: "Adaptive" });
  }
  function change(patch: Partial<Settings>, close = true, text?: string) {
    if (patch.mode === "Custom" && text === undefined) {
      open("Custom text");
      return;
    }
    if (text !== undefined) custom.current = text;
    const prefs = { ...s, ...patch };
    if (patch.strict && !patch.lockWord) prefs.lockWord = false;
    if (patch.lockWord) prefs.strict = false;
    if (s.guide !== "Hidden" && prefs.guide === "Hidden") lastGuide.current = s.guide;
    saveSettings(prefs);
    set(prefs);
    if (close) open(null);
    if (patch.muted === false || patch.sound) sound.play(prefs, "KeyT");
    const regenerate =
      text !== undefined ||
      patch.mode !== undefined ||
      (prefs.mode === "Time" && prefs.duration !== s.duration) ||
      (["Words", "Adaptive", "Drills"].includes(prefs.mode) && prefs.count !== s.count) ||
      (prefs.mode === "Code" && prefs.language !== s.language) ||
      (prefs.mode === "Quotes" && prefs.length !== s.length) ||
      (prefs.mode === "Drills" && (prefs.drill !== s.drill || prefs.layout !== s.layout)) ||
      (prefs.mode !== "Zen" && prefs.difficulty !== s.difficulty) ||
      (wordModes.includes(prefs.mode) &&
        (s.numbers !== prefs.numbers ||
          s.symbols !== prefs.symbols ||
          s.capitals !== prefs.capitals ||
          s.punctuation !== prefs.punctuation ||
          s.dictionary !== prefs.dictionary));
    if (regenerate) {
      showResult(null);
      begin((i) => i + 1);
    } else {
      practice.current?.configure(prefs);
      if (close && !result) practice.current?.focus();
    }
  }
  async function full() {
    open(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen();
      notice("Press Esc to leave fullscreen");
      try {
        await keyboardAPI()?.lock?.(["KeyK"]);
      } catch {
        /* OS shortcuts remain available */
      }
    } catch {
      notice("Fullscreen is unavailable in this browser");
    }
  }
  useEffect(() => {
    const listener = () => {
      setFull(!!document.fullscreenElement);
      if (!document.fullscreenElement) keyboardAPI()?.unlock?.();
    };
    document.addEventListener("fullscreenchange", listener);
    if (import.meta.env.PROD)
      import("virtual:pwa-register").then(({ registerSW }) => {
        const apply = registerSW({
          onNeedRefresh() {
            update(() => () => void apply(true));
          },
        });
      });
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);
  // Only a new exercise or entering/leaving results replaces the live session.
  useLayoutEffect(() => {
    const node = stage.current;
    if (!node || result) return;
    let live = true;
    review.current = null;
    const start = (text: string) => {
      if (!live) return;
      const controller = new Practice(node, currentSettings.current, text, async (session, elapsed) => {
        const save = currentSettings.current.saveHistory;
        const owner = account()?.id;
        const summary = await run({
          strokes: session.strokes,
          target: wordModes.includes(s.mode) || s.mode === "Quotes" ? session.target.join("") : undefined,
          correct: session.correct,
          elapsed,
          mode: s.mode,
          detail: detail(currentSettings.current),
          backspaces: session.backspaces,
        });
        if (owner === account()?.id) remember(summary);
        if (save && owner && !session.failed)
          void saveAll([summary], owner).then((ok) => {
            if (!ok && owner === account()?.id) notice("Couldn’t save this test. Check your connection.");
          });
        if (!live) return;
        review.current = {
          id: summary.id,
          text: session.target.join(""),
          missed: session.mistakes(),
          failed: session.failed,
        };
        if (!save && !session.failed) notice("History is off. This result won’t be saved.");
        const show = () => {
          if (live) showResult(summary);
        };
        if (
          !currentSettings.current.reduceMotion &&
          document.startViewTransition &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          document.startViewTransition(show);
        else show();
      });
      practice.current = controller;
      if (node.closest("[inert]")) controller.pause();
      else if (matchMedia("(pointer:fine)").matches) controller.focus();
    };
    const seed = firstVisit && attempt === 0 && s.mode === "Time" ? openingSeed : Math.random() * 2 ** 32;
    if (repeat.current) {
      const text = repeat.current;
      repeat.current = "";
      start(text);
    } else if (s.mode === "Adaptive") {
      node.querySelector(".stream")?.replaceChildren();
      node.querySelector(".keyboard")?.replaceChildren();
      const chosen = focus.current;
      focus.current = null;
      (chosen ? Promise.resolve([chosen]) : sessionReady.then(practiceRows))
        .then((rows) => run({ settings: s, seed, rows }))
        .then(start);
    } else {
      const text = corpus(s, seed, custom.current, [], previousPassage.current);
      if (s.mode === "Code" || s.mode === "Quotes") previousPassage.current = text;
      start(text);
    }
    return () => {
      live = false;
      practice.current?.destroy();
      practice.current = null;
    };
  }, [attempt, result]);
  useLayoutEffect(() => {
    if (panel) practice.current?.pause();
    else {
      practice.current?.resume();
      if (matchMedia("(pointer:fine)").matches) practice.current?.focus();
    }
  }, [panel]);
  function shortcut(key: Shortcut) {
    switch (key) {
      case "s":
        return open("Settings");
      case "q":
        return open("Theme");
      case "r":
        return restart();
      case "j":
        return retry();
      case "h":
        return open("History");
      case "m":
        return change({ muted: !s.muted });
      case "f":
        return void full();
      case "p":
        return change({
          mode: cycle<Settings["mode"]>(
            modes.filter((m) => m !== "Custom"),
            s.mode,
          ),
        });
      case "t":
        return change({ theme: cycle(themes, s.theme) });
      case "g": {
        if (s.mode === "Zen") {
          open(null);
          return notice("Zen always requires the correct key");
        }
        const difficulty = cycle(difficulties, s.difficulty);
        change({ difficulty });
        return notice("Difficulty · " + difficulty);
      }
      case "b":
      case "k": {
        const guide =
          key === "k" ? cycle(guides, s.guide) : s.guide === "Hidden" ? lastGuide.current : "Hidden";
        change({ guide });
        return notice("Keyboard · " + guide);
      }
    }
  }
  useLayoutEffect(() => {
    // Register shortcuts before the first visible passage can receive input.
    // Tab can move focus before Enter arrives. Match the shortcut in capture,
    // including a quick release between the two keys, without trapping Tab.
    const keys = restartKeys.current;
    const clear = () => {
      keys.until = 0;
      keys.enterHeld = false;
    };
    const release = (e: KeyboardEvent) => {
      if (e.key === "Tab" && keys.until === Infinity) keys.until = performance.now() + 450;
      if (e.key === "Enter") keys.enterHeld = false;
    };
    const onShortcut = (e: KeyboardEvent) => {
      if (e.key !== "Tab" && e.key !== "Enter") keys.until = 0;
      if (e.key.length === 1 && !e.altKey && !e.metaKey && !e.ctrlKey) return;
      if (
        e.defaultPrevented ||
        e.getModifierState("AltGraph") ||
        composing(e, practice.current?.ime ?? false)
      )
        return;
      const plain = !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;
      if (e.target instanceof HTMLElement && e.target.closest(".auth, .edit-profile")) {
        if (e.key === "Tab" && plain) {
          keys.until = Infinity;
          keys.instant = false;
          return;
        }
        if (e.key !== "Enter" || keys.until !== Infinity) {
          clear();
          return;
        }
      }
      if (plain && e.key === "Tab") {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        keys.until = Infinity;
        keys.instant = !panel && s.instantTab && e.target instanceof HTMLTextAreaElement;
        if (keys.instant) {
          e.preventDefault();
          restart();
        } else if (e.target instanceof Element && e.target.closest("dialog,footer,.toast")) {
          // Keep Enter in the app when Tab starts on the last control, including
          // the single Close button in an empty History dialog.
          const scope = e.target.closest("dialog") ?? document;
          const stops = scope.querySelectorAll<HTMLElement>(
            "button:enabled, input:enabled:not([hidden]), select:enabled, textarea:enabled",
          );
          if (e.target === stops[stops.length - 1]) {
            e.preventDefault();
            stops[0]?.focus();
          }
        }
        return;
      }
      if (plain && e.key === "Enter" && (keys.enterHeld || keys.until > performance.now())) {
        e.preventDefault();
        e.stopPropagation();
        keys.until = 0;
        if (!keys.enterHeld && !keys.instant) restart();
        keys.enterHeld = true;
        return;
      }
      keys.until = 0;
      const key = e.key.toLowerCase();
      if (!e.altKey && (e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        open(panel === "Commands" ? null : "Commands");
        return;
      }
      if (panel) return;
      if (e.key === "Escape" && !document.fullscreenElement) {
        e.preventDefault();
        open("Commands");
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && Object.hasOwn(shortcuts, key)) {
        e.preventDefault();
        if (!e.repeat) shortcut(key as Shortcut);
        return;
      }
      if (
        e.key === "Enter" &&
        result &&
        !(
          e.target instanceof HTMLElement &&
          e.target.closest("button,select,input,[role=button],[role=slider],summary")
        )
      ) {
        e.preventDefault();
        restart();
      }
      if (e.key === "Enter" && s.mode === "Zen" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        finishZen();
      }
    };
    window.addEventListener("keydown", onShortcut, true);
    window.addEventListener("keyup", release, true);
    window.addEventListener("blur", clear);
    window.addEventListener("pointerdown", clear, true);
    return () => {
      window.removeEventListener("keydown", onShortcut, true);
      window.removeEventListener("keyup", release, true);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pointerdown", clear, true);
    };
  });
  const list = wordModes.includes(s.mode);
  return (
    <>
      <div className="app" inert={!!panel}>
        <header className="chrome">
          <button className="brand flex items-center" onClick={restart} title="New practice">
            <span className="brand-mark" aria-hidden="true" />
            mantistype
          </button>
          <div className="tools flex items-center">
            {!result && list && (
              <>
                <button
                  className="lang-toggle"
                  onClick={() => open("Word list")}
                  title="Word list and punctuation"
                >
                  <Globe size={16} />
                  <span>{s.dictionary}</span>
                  <ChevronDown size={14} />
                </button>
                <i />
              </>
            )}
            <button
              title="Stats and history"
              aria-label="Stats"
              className="stats-toggle"
              onClick={() => open("History")}
            >
              <ChartNoAxesColumn /> <span>Stats</span>
            </button>
            <button
              title={s.muted ? "Enable sound" : "Mute sound"}
              aria-label={s.muted ? "Enable sound" : "Mute sound"}
              onClick={() => change({ muted: !s.muted })}
            >
              {s.muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              className="settings-link"
              title="Settings (Alt + S)"
              aria-label="Settings"
              onClick={() => open("Settings")}
            >
              <Settings2 />
              <span>Settings</span>
            </button>
            <i />
            <button
              className="about-toggle"
              aria-label="About"
              aria-haspopup="dialog"
              title="About mantistype"
              onClick={() => open("About")}
            >
              <Info />
              <span>About</span>
            </button>
            <button
              className="account-toggle"
              title={user?.displayName ?? "Sign in or register"}
              aria-label={user ? "Profile" : "Sign in"}
              onClick={() => open("Profile")}
            >
              <CircleUserRound />
              <span>{user?.displayName ?? "Sign in"}</span>
            </button>
            <button title="Toggle fullscreen" aria-label="Toggle fullscreen" onClick={full}>
              {isFull ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </header>
        {result ? (
          <Suspense fallback={<p className="mx-auto">Loading results…</p>}>
            <Results
              key={result.id}
              r={result}
              signedIn={!!user}
              stats={() => open(user || report?.failed || !s.saveHistory ? "History" : "Save result")}
              s={s}
              restart={restart}
              drill={practiceWeak}
              failed={!!report?.failed}
              retry={report ? retry : undefined}
              missed={report?.missed ?? []}
              practiceMisses={practiceMisses}
            />
          </Suspense>
        ) : (
          <main ref={stage} className="stage" data-mode={s.mode}>
            <div className="race-bar">
              <Toolbar s={s} change={change} more={() => open("More modes")} finish={finishZen} />
              <section className="stats" aria-label="Live progress">
                <strong>
                  {s.mode === "Time" && <Timer aria-hidden="true" />}
                  <span data-progress="" />
                </strong>
                <i />
                <span className="speed">
                  <b data-wpm="" /> {s.speedUnit === "Accuracy" ? "ACC" : s.speedUnit}
                </span>
              </section>
            </div>
            <section className="exercise" aria-label="Typing practice">
              <div className="readout flex items-center">
                {!plainDrill(s) && <span className="caps-note">Caps Lock on</span>}
                <div className="exercise-option flex items-center">
                  {s.mode !== "Zen" && s.difficulty !== "Normal" && (
                    <span className="challenge">{s.difficulty}</span>
                  )}
                  {(!list || s.mode === "Zen") && (
                    <span>
                      {s.mode === "Zen"
                        ? "Match each key · Ctrl + Enter to finish"
                        : s.mode === "Code"
                          ? "↵ for a new line"
                          : s.mode === "Drills"
                            ? s.drill
                            : s.mode}
                    </span>
                  )}
                </div>
              </div>
              <div className="field">
                <div className="stream" />
                <textarea
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  aria-label="Type the passage"
                  onClick={() => practice.current?.resume()}
                />
                <span className="sr-only" id="typing-instructions">
                  {s.mode === "Zen"
                    ? "Match each character. Complete at least one word, then press Control and Enter to finish."
                    : "Type the displayed passage. " +
                      (s.strict || s.lockWord || s.difficulty !== "Normal"
                        ? ""
                        : "Press Space to skip an unfinished word. Backspace undoes a skip. ") +
                      "Use Backspace to correct a character and Control and Backspace to correct a word. Press Escape for commands."}
                </span>
                <span className="correction-hint">Finish or correct this word</span>
                <span className="resume">Click or press a key to resume</span>
              </div>
              <div className="restart-line chrome">
                <button onClick={restart} aria-label="Restart" title="Restart (Tab + Enter)">
                  <RotateCcw size={20} />
                </button>
              </div>
            </section>
            <div className={"board " + (s.guide === "Hidden" ? "off" : "")}>
              <svg className="keyboard" aria-label="Keyboard guide" role="img" />
            </div>
          </main>
        )}
        <footer className="chrome">
          <button onClick={() => open("Settings", "Keyboard")}>
            <Keyboard size={18} />
            {s.layout}
            <ChevronDown size={14} />
          </button>
          <div className="shortcuts flex items-center">
            <button onClick={restart}>
              <kbd>Tab</kbd>
              {(!s.instantTab || result) && (
                <>
                  <small>+</small>
                  <kbd>Enter</kbd>
                </>
              )}
              Restart
            </button>
            <button onClick={() => open("Commands")}>
              <kbd>Esc</kbd>Commands
            </button>
            <button className="settings-hint" onClick={() => open("Settings")}>
              <kbd>Alt</kbd>
              <small>+</small>
              <kbd>S</kbd>Settings
            </button>
          </div>
          <button title="Quick appearance (Alt + Q)" onClick={() => open("Theme")}>
            <Palette size={17} />
            {s.theme}
            <ChevronDown size={14} />
          </button>
        </footer>
      </div>
      <div role="status" className="sr-only">
        {result ? "Session complete. " + Math.round(result.wpm) + " words per minute." : ""}
      </div>
      {panel && (
        <Suspense fallback={null}>
          <Panels
            {...{
              s,
              change,
              panel,
              open,
              user,
              current: report?.failed ? null : result,
              shortcut,
              retry: !result || report ? retry : undefined,
              weak: result ? practiceWeak : undefined,
              mistakes: report?.missed.length ? practiceMisses : undefined,
              custom: custom.current,
              full,
              notice,
              restart,
              result: (row) => {
                open(null);
                showResult(row);
              },
            }}
          />
        </Suspense>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {refresh && !message && (
        <div className="toast chrome">
          Update ready <button onClick={refresh}>Reload</button>
          <button aria-label="Dismiss" onClick={() => update(null)}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );
}
export default App;
