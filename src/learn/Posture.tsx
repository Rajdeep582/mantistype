import { layout as keyboard } from "../engine/layout";
import type { Settings } from "../settings";

function Screen() {
  return (
    <>
      {/* Side view with a visible chair, a bent elbow and a distinct monitor stand. */}
      <path className="context" d="M16 40v34q0 6 6 6h48m-26 0v11m-14 0h28M70 64h96m-9 0v27" />
      <rect x="112" y="15" width="48" height="33" rx="3" />
      <path d="M131 49v9m10-9v9m-17 1h24M80 63l19-4 5 4" />
      <path
        d="M35 35v-6a13 13 0 1 1 21-11l4 6h-4v5q0 3-4 3h-5v5
      M35 35q-9 3-9 14v25h38q10 0 10 10v7m-25-17V61
      M39 47l10 15h29q2-7-7-7H55L45 36"
      />
      <circle cx="51" cy="19" r="1.6" fill="currentColor" stroke="none" />
      <path className="cue" d="M64 19h43" />
    </>
  );
}

function Wrist() {
  return (
    <>
      <g className="context">
        {[84, 103, 122, 141].map((x) => (
          <rect key={x} x={x} y="62" width="15" height="9" rx="2" />
        ))}
        <path d="M76 76h88" />
      </g>
      <path
        d="M13 31l64 3 31-3q12-1 20 5l18 16q4 6-3 7l-21-13-10-1
      M108 45l13 3 5 7q2 6-5 5l-8-6-15 2q-8 0-18-5l-67 5
      M25 32l1 23"
      />
      <path className="cue" d="M36 43h64" />
    </>
  );
}

function Hands() {
  return (
    <>
      <g className="context">
        <rect x="6" y="13" width="168" height="67" rx="6" />
        {[22, 39].map((y) =>
          Array.from({ length: 10 }, (_, i) => (
            <rect key={y + "-" + i} x={12 + i * 16} y={y} width="12" height="12" rx="2" />
          )),
        )}
      </g>
      <rect x="60" y="60" width="60" height="12" rx="3" />
      {[false, true].map((right) => (
        <g key={String(right)} transform={right ? "translate(180 0) scale(-1 1)" : undefined}>
          <path
            fill="var(--bg)"
            d="M34 89v-8q-9-10-9-21V47a5 5 0 0 1 10 0v7-16a5 5 0 0 1 10 0v13-20a5 5 0 1 1 10 0v20-15a5 5 0 0 1 10 0v27l9-6q7-4 9 3l-15 17q-9 5-9 12"
          />
          <path className="cue" d="M30 43v5m10-11v4m10-11v4m10 1v4" />
        </g>
      ))}
    </>
  );
}

export function Posture({ layout }: { layout: Settings["layout"] }) {
  const keys = keyboard(layout).keys;
  const home = ["KeyF", "KeyJ"].map((code) => keys.find((k) => k.code === code)?.label.toUpperCase());
  const captions = ["Screen near eye level", "Keep wrists straight", "Curve fingers · thumbs over Space"];
  return (
    <div className="posture">
      {[Screen, Wrist, Hands].map((Diagram, index) => (
        <figure key={captions[index]}>
          <svg
            aria-hidden="true"
            viewBox="0 0 180 96"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Diagram />
          </svg>
          <figcaption>{captions[index]}</figcaption>
        </figure>
      ))}
      <span className="home-hint">
        Index fingers on <kbd>{home[0]}</kbd> and <kbd>{home[1]}</kbd>
      </span>
    </div>
  );
}
