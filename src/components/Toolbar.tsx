import {
  Timer,
  WholeWord,
  Quote,
  AudioLines,
  CodeXml,
  Ellipsis,
  Infinity as Free,
  FilePenLine,
  PenLine,
  Flag,
} from "lucide-react";
import { modes, durations, counts, lengths, languages, type Settings, type Mode } from "../settings";
const icons = {
  Time: Timer,
  Words: WholeWord,
  Quotes: Quote,
  Adaptive: AudioLines,
  Code: CodeXml,
  Zen: Free,
  Custom: FilePenLine,
};
export function variant(mode: Mode) {
  return mode === "Time"
    ? "duration"
    : mode === "Quotes"
      ? "length"
      : mode === "Code"
        ? "language"
        : mode === "Words" || mode === "Adaptive"
          ? "count"
          : null;
}
export function detail(s: Settings) {
  const key = variant(s.mode);
  const base = key
    ? String(s[key]) + (key === "duration" ? "s" : key === "count" ? " words" : "")
    : s.mode === "Zen"
      ? "Guided"
      : "";
  if (!["Time", "Words", "Adaptive", "Zen"].includes(s.mode)) return base;
  return [
    base,
    s.dictionary !== "English" && s.dictionary,
    s.punctuation && "punctuation",
    s.numbers && "numbers",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function Toolbar({
  s,
  change,
  more,
  finish,
}: {
  s: Settings;
  change: (p: Partial<Settings>) => void;
  more: () => void;
  finish: () => void;
}) {
  const key = variant(s.mode);
  const options =
    key === "duration" ? durations : key === "length" ? lengths : key === "language" ? languages : counts;
  const activeExtra = s.mode === "Custom" || s.mode === "Zen";
  const Extra = activeExtra ? icons[s.mode] : Ellipsis;
  return (
    <nav className="toolbar" aria-label="Practice mode">
      <div className="modes">
        {modes.slice(0, 5).map((mode) => {
          const Icon = icons[mode];
          return (
            <button
              key={mode}
              onClick={() => change({ mode })}
              aria-pressed={s.mode === mode}
              aria-label={mode}
              title={mode}
            >
              <Icon size={17} />
              <span>{mode}</span>
            </button>
          );
        })}
        <button onClick={more} aria-pressed={activeExtra} aria-label="More modes" title="More modes">
          <Extra size={18} />
          {activeExtra && <span>{s.mode}</span>}
        </button>
      </div>
      <div className="options">
        {key === "language" && (
          <select
            aria-label="Code language"
            value={s.language}
            onChange={(e) => change({ language: e.target.value as Settings["language"] })}
          >
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang === "Bash" ? "Bash · Linux" : lang}
              </option>
            ))}
          </select>
        )}
        {key ? (
          options.map((v) => (
            <button
              key={v}
              title={v === "Bash" ? "Bash and Linux commands" : undefined}
              aria-pressed={s[key] === v}
              onClick={() => change({ [key]: v })}
            >
              {v}
              {key === "duration" ? "s" : ""}
            </button>
          ))
        ) : s.mode === "Zen" ? (
          <button onClick={finish}>
            <Flag size={15} />
            Finish
          </button>
        ) : (
          <button onClick={() => change({ mode: "Custom" })}>
            <PenLine size={15} />
            Edit text
          </button>
        )}
      </div>
    </nav>
  );
}
