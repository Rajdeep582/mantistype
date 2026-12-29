import { useState } from "react";
import { sound } from "../audio";
import { bindings, shortcuts, type Shortcut } from "../shortcuts";
import { useAccount } from "../account";
import { tables, rows } from "../engine/layout";
import { read, write } from "../learn/progress";
import { schema, type Settings } from "../settings";
import type { Actions } from "./actions";
const tokens = ["bg", "panel", "ink", "dim", "accent", "error", "key"];
const styles = [
  ["Twilight", "191724", "26233a", "e0def4", "a69fc4", "ebbcba"],
  ["Coast", "10222c", "18333e", "e5f4ed", "8eacb7", "6de2cb"],
  ["Plum", "231727", "312438", "f3e5ee", "bc97ae", "edabed"],
  ["Lagoon", "071e23", "122e34", "def0ec", "86acae", "72cfc0"],
  ["Espresso", "1d1714", "302421", "f7eee5", "b1a299", "ffb489"],
  ["Slate", "171b23", "222833", "e8ebf1", "96a3b8", "9fc4f7"],
  ["Orchard", "151e12", "25311a", "f2f8db", "9fb793", "c5e690"],
  ["Storm", "101928", "202944", "edf3fe", "879abc", "9cc9fa"],
  ["Rose", "24161d", "34252c", "fae2e8", "c498aa", "ff9ab9"],
  ["Ash", "171717", "242424", "fafafa", "a1a1a1", "e4e4e4"],
  ["Parchment", "f4e9d3", "ebe0c7", "342b26", "7c6758", "83482b"],
  ["Cloud", "edf1f6", "e0e7f1", "1d3047", "5e6981", "345ebd"],
  ["Milk", "f6f7ee", "e6e8de", "273328", "556553", "256448"],
  ["Lilac", "f5effb", "e9dff4", "251d34", "705d81", "67379d"],
  ["Dawn", "fff3e8", "fde6ce", "421e16", "835c4d", "953810"],
  ["Polar", "e3f3f5", "c9e1e7", "1b3943", "4b6979", "14607a"],
];
function lum(v: string) {
  return [0.2126, 0.7152, 0.0722].reduce((n, k, i) => {
    const f = parseInt(v.slice(i * 2 + 1, i * 2 + 3), 16) / 255;
    return n + k * (f <= 0.04045 ? f / 12.92 : ((f + 0.055) / 1.055) ** 2.4);
  }, 0);
}
function ratio(a: string, b: string) {
  const x = lum(a),
    y = lum(b);
  return ((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2);
}
export default function Extras({ a }: { a: Actions }) {
  const { s } = a;
  const owner = useAccount();
  const change = (p: Partial<Settings>) => a.change(p, false);
  const keys = bindings();
  const [presets, save] = useState(() => read<Record<string, Settings>>("presets", {}));
  const [json, edit] = useState(""),
    [name, title] = useState(""),
    [msg, warn] = useState("");
  const [map, layout] = useState(() => {
    try {
      const raw = localStorage.getItem("mantis.layout");
      if (raw) return raw;
    } catch {
      /* storage unavailable */
    }
    return JSON.stringify({ keys: tables.QWERTY, fingers: { KeyB: 3, KeyC: 2 } }, null, 2);
  });
  const palette = tokens.map((k, i) => {
    if (s.palette[i]) return s.palette[i]!;
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue("--" + k)
      .trim();
    if (/^#[a-f0-9]{6}$/i.test(raw)) return raw;
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = raw;
    ctx.fillRect(0, 0, 1, 1);
    return (
      "#" +
      [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join("")
    );
  });
  const apply = (values: string[]) => {
    const v = schema.safeParse({ ...s, palette: values });
    if (!v.success || values.length !== 7) return warn("Use seven six-digit hex colors.");
    change({ palette: values });
    warn("");
  };
  const keep = (value: Record<string, Settings>) => {
    if (!write("presets", value)) return warn("Could not save setup changes. Check device storage.");
    save(value);
    warn("");
  };
  const bind = (b?: typeof keys) => {
    try {
      if (b) localStorage.setItem("mantis.keys", JSON.stringify(b));
      else localStorage.removeItem("mantis.keys");
    } catch {
      return warn("Could not save shortcuts. Check device storage.");
    }
    warn("");
    window.dispatchEvent(new Event("mantis-bindings"));
  };
  return (
    <div className="extras">
      <details>
        <summary>Custom colors · 16 palettes</summary>
        <div className="swatches">
          {styles.map(([label, bg, panel, ink, dim, accent]) => (
            <button
              key={label}
              style={{ background: "#" + bg, color: "#" + accent }}
              onClick={() =>
                apply(
                  [bg, panel, ink, dim, accent, lum("#" + bg) > 0.5 ? "a7263c" : "ff8496", panel].map(
                    (v) => "#" + v,
                  ),
                )
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="swatches">
          {tokens.map((key, i) => (
            <label key={key}>
              {key}
              <input
                type="color"
                value={palette[i]}
                onChange={(e) => apply(palette.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
        </div>
        <p>
          Text {ratio(palette[2]!, palette[0]!)}:1 · Dim {ratio(palette[3]!, palette[0]!)}:1 · Accent{" "}
          {ratio(palette[4]!, palette[0]!)}:1
        </p>
        <textarea value={json} onChange={(e) => edit(e.target.value)} aria-label="Palette JSON" />
        <button
          onClick={() => {
            const text = JSON.stringify(palette);
            edit(text);
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
            a.download = "mantistype-palette.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          Export JSON
        </button>
        <button
          onClick={() => {
            try {
              apply(JSON.parse(json));
            } catch {
              warn("Invalid palette.");
            }
          }}
        >
          Apply JSON
        </button>
        <button onClick={() => change({ palette: [] })}>Reset colors</button>
      </details>
      <details>
        <summary>Reading, caret & training</summary>
        {(["glow", "trail", "wordBox", "flip", "ligatures"] as const).map((k, i) => (
          <label key={k}>
            {["Caret glow", "Caret trail", "Word highlight", "Reverse text contrast", "Lesson ligatures"][i]}
            <input type="checkbox" checked={s[k]} onChange={() => change({ [k]: !s[k] })} />
          </label>
        ))}
        <label>
          Lesson font
          <select
            value={s.reading}
            onChange={(e) => change({ reading: e.target.value as Settings["reading"] })}
          >
            {["Mono", "Atkinson Hyperlegible", "Lora"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Ghost pace
          <select value={s.ghost} onChange={(e) => change({ ghost: e.target.value as Settings["ghost"] })}>
            {["Off", "Personal best", "Leading run"].map((v) => (
              <option key={v} disabled={v === "Leading run" && !owner}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <small>Replaces fixed pace when available. Leading runs require sign-in.</small>
        <label>
          Weak words in Time & Zen · personal history only
          <select value={s.mix} onChange={(e) => change({ mix: e.target.value as Settings["mix"] })}>
            {["Off", "20%", "30%", "40%"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Local sample · {s.sound}
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void sound
                  .sample(s.sound, file)
                  .then(() => {
                    warn("Local key sample saved.");
                    sound.play({ ...s, muted: false }, "KeyT");
                  })
                  .catch(() => warn("Use a playable key recording under 1 second and 500 KB."));
            }}
          />
        </label>
        <button
          onClick={() =>
            sound
              .sample(s.sound, undefined, true)
              .then((removed) =>
                warn(removed ? "Synthesized sound restored." : "Already using synthesized sound."),
              )
              .catch(() => warn("Could not restore this switch."))
          }
        >
          Restore synthesized switch
        </button>
        <label>
          Ambient sound
          <select
            value={s.ambient}
            onChange={(e) => change({ ambient: e.target.value as Settings["ambient"] })}
          >
            {["Off", "Rain", "Brown", "Pink", "Vinyl"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Ambient volume · {Math.round(s.ambientVolume * 100)}%
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={s.ambientVolume}
            onChange={(e) => change({ ambientVolume: e.target.valueAsNumber })}
          />
        </label>
        <label>
          Countdown & finish cues
          <input type="checkbox" checked={s.cues} onChange={() => change({ cues: !s.cues })} />
        </label>
      </details>
      <details>
        <summary>Saved setups</summary>
        <input maxLength={32} placeholder="Setup name" value={name} onChange={(e) => title(e.target.value)} />
        <button
          disabled={!name.trim() || s.mode === "Custom"}
          onClick={() => keep({ ...presets, [name.trim()]: s })}
        >
          Save current
        </button>
        {Object.entries(presets).map(([k, v]) => (
          <div className="saved-setup" key={k}>
            <button
              onClick={() => {
                const parsed = schema.safeParse(v);
                if (parsed.success) change(parsed.data);
                else warn("This setup is incompatible with the current version.");
              }}
            >
              {k}
            </button>
            <button
              onClick={() => keep(Object.fromEntries(Object.entries(presets).filter(([n]) => n !== k)))}
            >
              Remove
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>Remap Alt shortcuts</summary>
        {(Object.keys(keys) as Shortcut[]).map((k) => (
          <label key={k}>
            {shortcuts[k]}
            <select
              value={keys[k]}
              onChange={(e) => {
                const swapped = (Object.keys(keys) as Shortcut[]).find((v) => keys[v] === e.target.value);
                bind({ ...keys, ...(swapped ? { [swapped]: keys[k] } : {}), [k]: e.target.value });
              }}
            >
              {[..."abcdefghijklmnopqrstuvwxyz"].map((c) => (
                <option key={c} value={c}>
                  Alt + {c.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button onClick={() => bind()}>Reset shortcuts</button>
      </details>
      <details>
        <summary>Personal keyboard layout</summary>
        <p>
          47 printable keys, row by row. Finger overrides use 0–9 from left little finger to right little
          finger. Use physical emulation in Learn.
        </p>
        <textarea rows={6} value={map} onChange={(e) => layout(e.target.value)} aria-label="Layout JSON" />
        <button
          onClick={() => {
            try {
              const v = JSON.parse(map);
              if (
                typeof v.keys !== "string" ||
                v.keys.length !== 47 ||
                new Set(v.keys).size !== 47 ||
                !v.fingers ||
                Array.isArray(v.fingers) ||
                typeof v.fingers !== "object" ||
                !Object.keys(v.fingers).every((k) => rows.flat().includes(k)) ||
                !Object.values(v.fingers).every(
                  (n) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 10,
                )
              )
                throw Error();
              try {
                localStorage.setItem("mantis.layout", map);
              } catch {
                return warn("Could not save this layout. Check device storage.");
              }
              change({ layout: "Personal" });
              window.dispatchEvent(new Event("layout-change"));
              warn("Layout saved.");
            } catch {
              warn("Check the 47 unique keys and finger numbers.");
            }
          }}
        >
          Apply layout
        </button>
      </details>
      <p role="status">{msg}</p>
    </div>
  );
}
