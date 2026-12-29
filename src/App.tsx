import { useAmbience } from "./useAmbience";
import { lazy, Suspense, useLayoutEffect, useEffect, useRef, useState } from "react";
import {
  Settings as SettingsIcon,
  GraduationCap,
  Maximize,
  Minimize,
  ChartNoAxesColumn,
  Trophy,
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
import { cycle, shortcutFor, keyHint, type Shortcut } from "./shortcuts";
import type { Practice } from "./practice";
const core = Promise.all([import("./practice"), import("./engine/corpus"), import("./history/outbox")]);
import { composing } from "./engine/session";
import { keyboardAPI } from "./engine/layout";
import type { Stroke } from "./engine/metrics";
import type { Result } from "./history/analyze";
import { run, trackSave, practiceRows, remember, forgetPractice } from "./history/db";
import { sound } from "./audio";
import { account, useAccount, startSession, privateRequest } from "./account";
import { Loading } from "./components/Loading";
import { fadeExercise } from "./view/motion";
const Panels = lazy(() => import("./components/Panels"));
const loadReport = () => import("./components/Results");
const LazyResults = lazy(loadReport);
let preparedReport: typeof LazyResults | Awaited<ReturnType<typeof loadReport>>["default"] = LazyResults;
function prepareReport() {
  return loadReport().then((module) => {
    preparedReport = module.default;
  });
}
const sessionReady = startSession();
const onSettingsPage = () => location.pathname === "/settings" || location.pathname === "/settings/";
// A reload can interrupt history.back() before the practice entry becomes current.
if (
  onSettingsPage() &&
  history.state?.returning &&
  (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload"
) {
  history.replaceState(null, "", "/");
}
const saved = loadSettings();
const initial = { ...saved };
const quick = new URLSearchParams(location.search).get("quick");
if (quick === "30") {
  initial.mode = "Time";
  initial.duration = 30;
}
if (quick === "code") initial.mode = "Code";
let firstVisit = false;
try {
  firstVisit = !localStorage.getItem("keyflow.settings");
} catch {
  /* Restricted storage */
}
if (initial.mode === "Custom") initial.mode = "Time";
saveSettings(initial, quick ? saved : initial);
function App() {
  const Results = preparedReport;
  const [s, set] = useState(initial);
  useEffect(() => {
    if (!s.muted) sound.prepare(s.sound);
  }, [s.sound, s.muted]);
  useAmbience(s);
  const shortcutActive = useRef(quick === "30" || quick === "code");
  const user = useAccount();
  useEffect(() => {
    if (!user) return;
    let active = true,
      stop: (() => void) | undefined;
    void import("./history/outbox").then((m) => {
      if (active) stop = m.watch(user.id);
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [user?.id]);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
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
  const [panel, setPanel] = useState<Panel | null>(() => (onSettingsPage() ? "Settings" : null));
  const leavingSettings = useRef<{ destination: Panel | null } | null>(null);
  // Keep the current passage mounted when navigating to preferences.
  function open(next: Panel | null, section?: string) {
    if (!next && onSettingsPage() && history.state?.settings) {
      // Even a second click can refocus the outgoing control before popstate.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".settings-page")) active.blur();
      practice.current?.resume();
    }
    if (leavingSettings.current) {
      if (next !== "Settings") leavingSettings.current.destination = next;
      return;
    }
    if (next === "Settings" && section && onSettingsPage())
      window.dispatchEvent(new CustomEvent("settings-jump", { detail: section }));
    if (next === "Settings" && !onSettingsPage()) {
      history.pushState({ settings: true, section }, "", "/settings");
    } else if (next !== "Settings" && onSettingsPage()) {
      const from = new URLSearchParams(location.search).get("from");
      if (!next && (from === "learn" || from === "account")) {
        location.replace(from === "learn" ? "/learn" + location.hash : "/account");
        return;
      }
      if (history.state?.settings) {
        // Keep Settings visible until the browser commits the traversal.
        leavingSettings.current = { destination: next };
        history.replaceState({ ...history.state, returning: true }, "");
        history.back();
        return;
      }
      // Direct visits have no practice entry to go back to.
      history.replaceState(null, "", "/");
    }
    setPanel(next);
  }
  useLayoutEffect(() => {
    const navigate = () => {
      const pending = leavingSettings.current;
      leavingSettings.current = null;
      if (onSettingsPage()) {
        if (history.state?.returning) history.replaceState({ ...history.state, returning: false }, "");
        setPanel("Settings");
      } else if (pending) setPanel(pending.destination);
      else setPanel((current) => (current === "Settings" ? null : current));
    };
    window.addEventListener("popstate", navigate);
    // Forward may have changed the URL while React was preparing the initial view.
    navigate();
    if (location.hash === "#signin") open("Profile");
    return () => window.removeEventListener("popstate", navigate);
  }, []);
  const [result, showResult] = useState<Result | null>(null);
  const [attempt, begin] = useState(0);
  const [isFull, setFull] = useState(false);
  const [message, setMessage] = useState("");
  const invitation = useRef<HTMLAnchorElement>(null);
  const [, refreshBindings] = useState(0);
  useEffect(() => {
    const update = (event: Event) => {
      if (event instanceof StorageEvent && event.key && event.key !== "mantis.keys") return;
      refreshBindings((value) => value + 1);
    };
    window.addEventListener("mantis-bindings", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("mantis-bindings", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  useEffect(() => {
    const sync = () => notice("Sync failed. Check your connection and retry from Account.");
    const storage = () => notice("Progress could not be saved. Check your browser storage.");
    window.addEventListener("mantis-sync-error", sync);
    window.addEventListener("mantis-storage-error", storage);
    return () => {
      window.removeEventListener("mantis-sync-error", sync);
      window.removeEventListener("mantis-storage-error", storage);
      clearTimeout(timer.current);
    };
  }, []);
  const [refresh, update] = useState<null | (() => void)>(null);
  const timer = useRef(0);
  const stage = useRef<HTMLElement>(null);
  const currentSettings = useRef(s);
  currentSettings.current = s;
  const practice = useRef<Practice | null>(null);
  const custom = useRef("");
  const repeat = useRef("");
  const review = useRef<{
    id: string;
    text: string;
    strokes: Stroke[];
    missed: string[];
    failed: boolean;
  } | null>(null);
  const report = result && review.current?.id === result.id ? review.current : null;
  useEffect(() => {
    if (!user) return;
    let active = true;
    const current = currentSettings.current;
    void import("./history/sync")
      .then((m) => m.retrieve(user.id, current))
      .then((value) => {
        if (
          !value ||
          shortcutActive.current ||
          !active ||
          currentSettings.current !== current ||
          practice.current?.s.strokes.length ||
          result ||
          value.mode === "Custom"
        )
          return;
        saveSettings(value);
        set(value);
        begin((i) => i + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);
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
    if ((patch.theme || patch.accent) && patch.palette === undefined) prefs.palette = [];
    if (patch.strict && !patch.lockWord) prefs.lockWord = false;
    if (patch.lockWord) prefs.strict = false;
    if (s.guide !== "Hidden" && prefs.guide === "Hidden") lastGuide.current = s.guide;
    if (patch.mode || patch.duration !== undefined) shortcutActive.current = false;
    const persisted = shortcutActive.current
      ? { ...prefs, mode: saved.mode, duration: saved.duration }
      : prefs;
    if (!saveSettings(prefs, persisted))
      notice("Settings apply for this visit only. Device storage is unavailable.");
    if (user) void import("./history/sync").then((m) => m.mirror(persisted, user.id));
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
      (prefs.mode !== "Zen" &&
        (prefs.difficulty !== s.difficulty || prefs.strict !== s.strict || prefs.lockWord !== s.lockWord)) ||
      (wordModes.includes(prefs.mode) &&
        (s.numbers !== prefs.numbers ||
          s.symbols !== prefs.symbols ||
          s.capitals !== prefs.capitals ||
          s.punctuation !== prefs.punctuation ||
          s.dictionary !== prefs.dictionary));
    if (regenerate || s.mix !== prefs.mix) {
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
    let fade: Animation | undefined;
    node.setAttribute("aria-busy", "true");
    review.current = null;
    void core
      .then(([{ Practice }, { corpus, openingSeed, expanded }, outbox]) => {
        if (!live) return;
        const owner = account()?.id ?? (account() === undefined ? outbox.lastOwner() : undefined);
        const prompt =
          owner && s.saveHistory && s.mode !== "Custom" && !repeat.current
            ? outbox.reserve(owner)
            : undefined;
        const previous = previousPassage.current;
        const start = (text: string) => {
          if (!live) return;
          node.removeAttribute("aria-busy");
          let ticket: Promise<string | undefined> | undefined;
          // A sign-in in another tab cannot adopt an attempt already started as a guest.
          let attemptOwner = account()?.id;
          const controller = new Practice(node, currentSettings.current, text, async (session, elapsed) => {
            node.dataset.finishing = "";
            fade = fadeExercise(node);
            const reveal = Promise.all([fade?.finished.catch(() => {}), prepareReport().catch(() => {})]);
            const save = currentSettings.current.saveHistory;
            const owner = attemptOwner;
            const summary = await run({
              strokes: session.strokes,
              target: wordModes.includes(s.mode) || s.mode === "Quotes" ? session.target.join("") : undefined,
              correct: session.correct,
              elapsed,
              mode: s.mode,
              detail: detail(currentSettings.current) + (session.partial ? " · partial" : ""),
              backspaces: session.backspaces,
            }).catch(() => {
              if (live) {
                fade?.cancel();
                delete node.dataset.finishing;
                document.body.classList.remove("typing");
                notice("Couldn’t calculate results. Restart to try again.");
              }
              return null;
            });
            if (!summary) return;
            if (owner === account()?.id) remember(summary);
            else if (!owner && live) notice("Guest attempt · kept out of account history.");
            if (save && !session.failed) {
              trackSave(
                outbox.persist(
                  summary,
                  owner,
                  session.partial || session.interruptedRun ? undefined : ticket,
                  session.strokes,
                ),
              )
                .then((msg) => {
                  if (msg && owner === account()?.id) notice(msg);
                })
                .catch(() => notice("Storage unavailable"));
              if (!session.partial)
                void import("./learn/progress").then((m) => m.record(summary, s, owner ?? "guest"));
            }
            if (!live) return;
            review.current = {
              id: summary.id,
              strokes: session.strokes,
              text: session.target.join(""),
              missed: session.mistakes(),
              failed: session.failed,
            };
            if (!save && !session.failed) notice("History is off. This result won’t be saved.");
            await reveal;
            if (live) showResult(summary);
          });
          controller.batchSeed = seed;
          if (preparedReport === LazyResults) {
            // Warm the report after practice has painted, never on the input event.
            const warm = () => {
              if (live && !controller.s.strokes.length) void prepareReport().catch(() => {});
            };
            if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 180 });
            else window.setTimeout(warm, 50);
          }
          controller.onStart = () => {
            attemptOwner = account()?.id;
            if (invitation.current) invitation.current.hidden = true;
            const prefs = currentSettings.current;
            if (
              prompt &&
              account()?.id === owner &&
              prefs.saveHistory &&
              (!(prefs.mode === "Time" || prefs.mode === "Zen") || prefs.mix === "Off") &&
              prefs.mode !== "Custom" &&
              navigator.onLine
            )
              ticket = privateRequest<{ id: string }>("start", {
                settings: prefs,
                seed,
                prompt: prompt.id,
                previous: prefs.mode === "Code" || prefs.mode === "Quotes" ? previous : "",
              })
                .then((v) => v.id)
                .catch(() => undefined);
          };
          practice.current = controller;
          if (node.closest("[inert]")) controller.pause();
          else if (matchMedia("(pointer:fine)").matches) controller.focus();
        };
        const seed =
          prompt?.seed ??
          (firstVisit && attempt === 0 && s.mode === "Time" ? openingSeed : Math.random() * 2 ** 32);
        if (repeat.current) {
          const text = repeat.current;
          repeat.current = "";
          start(text);
        } else if (s.mode === "Adaptive") {
          node.querySelector(".stream")?.replaceChildren();
          node.querySelector(".keyboard")?.replaceChildren();
          const chosen = focus.current;
          focus.current = null;
          return (chosen ? Promise.resolve([chosen]) : sessionReady.then(practiceRows))
            .then((rows) => run({ settings: s, seed, rows }))
            .then(start);
        } else if (s.mix !== "Off" && (s.mode === "Time" || s.mode === "Zen")) {
          return import("./learn/progress").then(({ mixWords }) =>
            start(corpus(s, seed, "", mixWords(s, expanded))),
          );
        } else {
          const text = corpus(s, seed, custom.current, [], previousPassage.current);
          if (s.mode === "Code" || s.mode === "Quotes") previousPassage.current = text;
          start(text);
        }
      })
      .catch(() => {
        if (live) {
          node.removeAttribute("aria-busy");
          notice("Couldn’t load practice. Reload when online.");
        }
      });
    return () => {
      live = false;
      fade?.cancel();
      delete node.dataset.finishing;
      node.removeAttribute("aria-busy");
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
  function toggleGuide() {
    const guide = s.guide === "Hidden" ? lastGuide.current : "Hidden";
    change({ guide });
    return guide;
  }
  function shortcut(key: Shortcut) {
    switch (key) {
      case "l":
        return location.assign("/learn");
      case "x": {
        if (!practice.current?.s.strokes.length) return notice("Type a few characters first");
        open(null);
        practice.current.bail();
        return;
      }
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
        return notice("Keyboard · " + toggleGuide());
      case "k": {
        const guide = cycle(guides, s.guide);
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
    const activePanel = () => (leavingSettings.current ? leavingSettings.current.destination : panel);
    const clear = () => {
      keys.until = 0;
      keys.enterHeld = false;
    };
    const release = (e: KeyboardEvent) => {
      if (e.key === "Tab" && keys.until === Infinity) keys.until = activePanel() ? 0 : performance.now() + 450;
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
        keys.instant = !activePanel() && s.instantTab && e.target instanceof HTMLTextAreaElement;
        if (keys.instant) {
          e.preventDefault();
          restart();
        } else if (e.target instanceof Element && e.target.closest("dialog,footer,.toast")) {
          // Keep Enter in the app when Tab starts on the last control, including
          // the single Close button in an empty History dialog.
          const scope = e.target.closest("dialog") ?? document;
          const stops = scope.querySelectorAll<HTMLElement>(
            "button:enabled, input:enabled:not([hidden]), select:enabled, textarea:enabled, .format-row summary",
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
      const key = e.altKey && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
      if (!e.altKey && (e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        open(activePanel() === "Commands" ? null : "Commands");
        return;
      }
      if (activePanel() === "Settings" && e.key === "Escape" && !document.fullscreenElement) {
        e.preventDefault();
        const reset = document.querySelector<HTMLButtonElement>(
          '.settings-search button[aria-label="Clear search"]',
        );
        if (reset) {
          reset.click();
          return;
        }
        open(null);
        return;
      }
      if (activePanel()) return;
      if (e.key === "Escape" && !document.fullscreenElement) {
        e.preventDefault();
        if (!e.repeat) open("Commands");
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && shortcutFor(key)) {
        e.preventDefault();
        if (!e.repeat) shortcut(shortcutFor(key)!);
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
      <div className="app" inert={!!panel} data-settings={panel === "Settings" || undefined}>
        <header className="chrome">
          <button className="brand flex items-center" onClick={restart} title="New practice">
            <span className="brand-mark" aria-hidden="true" />
            mantistype
          </button>
          <div className="tools flex items-center">
            {offline && <small role="status">Offline</small>}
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
              title="Learn and train"
              aria-label="Learn"
              className="learn-link"
              onClick={() => location.assign("/learn")}
            >
              <GraduationCap />
              <span>Learn</span>
            </button>
            <button
              title="Stats and history"
              aria-label="Stats"
              className="stats-toggle"
              onClick={() => open("History")}
            >
              <ChartNoAxesColumn /> <span>Stats</span>
            </button>
            <button
              title="Leaderboard"
              aria-label="Leaderboard"
              aria-haspopup="dialog"
              className="ranking-link"
              onClick={() => open("Leaderboard")}
            >
              <Trophy />
              <span>Leaderboard</span>
            </button>
            <i />
            <button
              title={s.muted ? "Enable sound" : "Mute sound"}
              aria-label={s.muted ? "Enable sound" : "Mute sound"}
              onClick={() => change({ muted: !s.muted })}
            >
              {s.muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              className="settings-link"
              title={"Settings (" + keyHint("s") + ")"}
              aria-label="Settings"
              onClick={() => open("Settings")}
            >
              <SettingsIcon aria-hidden="true" />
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
        <div className="report-loading">
          <Loading overlay>Preparing results…</Loading>
        </div>
        {result ? (
          <Suspense fallback={<Loading overlay>Loading results…</Loading>}>
            <Results
              key={result.id}
              r={result}
              strokes={report?.strokes}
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
          <main ref={stage} className="stage" data-mode={s.mode} data-guide={s.guide}>
            <Loading overlay>Preparing practice…</Loading>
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
                        : "After typing at least one character, press Space to skip the rest of the word. Backspace undoes a skip. ") +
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
            <div id="keyboard-guide" className={"board " + (s.guide === "Hidden" ? "off" : "")}>
              <svg className="keyboard" aria-label="Keyboard guide" role="img" />
            </div>
          </main>
        )}
        <footer className="chrome">
          {firstVisit && !attempt && !result && !user && (
            <a className="course-invite" ref={invitation} href="/learn">
              New to touch typing? Open the guided course →
            </a>
          )}
          <div className="keyboard-tools">
            <button onClick={() => open("Settings", "Keyboard")} title="Keyboard settings">
              <Keyboard size={18} />
              <span>{s.layout}</span>
              <ChevronDown size={14} />
            </button>
            {!result && (
              <button
                type="button"
                className="guide-toggle"
                role="switch"
                aria-label="Show keyboard"
                aria-checked={s.guide !== "Hidden"}
                aria-controls="keyboard-guide"
                title={(s.guide === "Hidden" ? "Show" : "Hide") + " keyboard (" + keyHint("b") + ")"}
                onClick={toggleGuide}
              >
                <span aria-hidden="true" />
              </button>
            )}
          </div>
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
              <kbd>{keyHint("s").slice(-1)}</kbd>Settings
            </button>
          </div>
          <button title={"Quick appearance (" + keyHint("q") + ")"} onClick={() => open("Theme")}>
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
        <Suspense fallback={<Loading overlay>Opening…</Loading>}>
          <Panels
            {...{
              s,
              change,
              panel,
              open,
              user,
              running: !result && !!practice.current?.s.strokes.length,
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
