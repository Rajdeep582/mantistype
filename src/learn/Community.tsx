import { useState, useEffect } from "react";
import { account, privateRequest } from "../account";
import { curriculum, series, type Start } from "./course";
import { expanded } from "../engine/corpus";
import { loadSettings } from "../settings";
import { today, journal } from "./progress";
type Room = {
  rules?: { noTimer: boolean; zoom: number; extra: number; seconds: number };
  code: string;
  teacher: boolean;
  members: { name: string; position: number; phrase?: string; finished?: number; accuracy?: number }[];
  school: boolean;
  start: number;
  now: number;
  text: string;
  tier: number;
};
export function challenge(seed: string) {
  let n = 0;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return series(expanded.slice(0, 500), 60, n);
}
export function exportTable(rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob(
      [
        rows
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^(?:[\t\r\n]|\s*[=+@-])/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.download = "mantistype.csv";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export default function Community({ start }: { start: Start }) {
  const day = today();
  const [scores, board] = useState<{ name: string; speed: number }[]>([]),
    [room, show] = useState<Room>(),
    [message, warn] = useState("");
  const [code, set] = useState(() => sessionStorage.getItem("room") ?? ""),
    [text, edit] = useState(() => challenge(day));
  const [hand, which] = useState("Both"),
    [timer, seconds] = useState(0),
    [zoom, scale] = useState(100),
    [extra, add] = useState(0);
  const [difficulty, mode] = useState("Normal");
  const best = Object.values(journal().ghosts).sort((a, b) => b.wpm - a.wpm)[0];
  const [seed] = useState(() => crypto.randomUUID().slice(0, 8));
  async function act(action: string, extra: Record<string, unknown> = {}) {
    try {
      const data = await privateRequest<Room>(
        "rooms/" + (action === "new" ? "new" : encodeURIComponent(code)),
        { action, ...extra },
      );
      if (action !== "poll") sessionStorage.setItem("room", data.code);
      if (
        action === "poll" &&
        room &&
        !data.school &&
        room.start > room.now &&
        data.start &&
        data.start <= data.now
      ) {
        start({ id: "room", room: data.code, title: "Race", text: data.text, private: true });
        return;
      }
      show(data);
      set(data.code);
      warn("");
    } catch (e) {
      warn(String(e));
      if (action === "poll") show(undefined);
    }
  }
  useEffect(() => {
    if (account())
      void privateRequest<typeof scores>("daily")
        .then(board)
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (!room) return;
    const timer = setTimeout(() => void act("poll"), room.start > room.now ? 650 : 3000);
    return () => clearTimeout(timer);
  }, [room]);
  return (
    <>
      <h2>Together</h2>
      <div className="line">
        <button
          className="primary"
          onClick={() =>
            start({ title: "Daily · " + day, id: "daily" + day, text: challenge(day), challenge: day })
          }
        >
          Today’s challenge
        </button>
        <select aria-label="Challenge difficulty" value={difficulty} onChange={(e) => mode(e.target.value)}>
          {["Normal", "Expert", "Master"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <a
          href={
            "/c/" + seed + "?level=" + difficulty + (best ? "&pace=" + best.bins.slice(0, 180).join(",") : "")
          }
        >
          Open a shareable challenge {best ? "with my fastest pace" : ""} →
        </a>
      </div>
      <p>
        Everyone gets the same 60 words each UTC day. Signed-in attempts appear on a separate, informal
        practice board.
      </p>
      {scores.slice(0, 10).map((v, i) => (
        <p key={i}>
          {i + 1} · {v.name} · {v.speed.toFixed(1)} WPM
        </p>
      ))}
      {!account() ? (
        <a href="/#signin">Sign in to join a room →</a>
      ) : !room ? (
        <>
          <h3>Race or assign a passage</h3>
          <p>
            Race with up to eight typists. Classroom work stays open for 30 days. Share the room code only
            with participants.
          </p>
          <textarea
            value={text}
            maxLength={6000}
            aria-label="Room passage"
            rows={4}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="line">
            <button onClick={() => act("new", { text })}>Private race</button>
            <button onClick={() => act("new", { match: true, text: challenge(day) })}>Match by speed</button>
          </div>
          <details>
            <summary>Classroom assignment</summary>
            <div className="line">
              <select aria-label="Hand" value={hand} onChange={(e) => which(e.target.value)}>
                {["Both", "Left", "Right"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <select
                aria-label="Assign unit"
                defaultValue=""
                onChange={(e) => {
                  const unit = curriculum(loadSettings(), hand)[+e.target.value];
                  if (unit)
                    edit(
                      unit
                        .map((t) => t.text)
                        .join(" ")
                        .slice(0, 6000),
                    );
                }}
              >
                <option disabled value="">
                  Choose unit or edit above
                </option>
                {Array.from({ length: 9 }, (_, i) => (
                  <option key={i} value={i}>
                    Unit {i}
                  </option>
                ))}
              </select>
              <label>
                Seconds (0 untimed){" "}
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={timer}
                  onChange={(e) => Number.isFinite(e.target.valueAsNumber)&&seconds(Math.min(3600,Math.max(0,Math.round(e.target.valueAsNumber))))}
                />
              </label>
              <label>
                Extra time %{" "}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={extra}
                  onChange={(e) => Number.isFinite(e.target.valueAsNumber)&&add(Math.min(100,Math.max(0,Math.round(e.target.valueAsNumber))))}
                />
              </label>
              <label>
                Text size %{" "}
                <input
                  type="number"
                  min={100}
                  max={160}
                  defaultValue={zoom}
                  onBlur={(e) => scale(Math.min(160,Math.max(100,Math.round(e.target.valueAsNumber)||100)))}
                />
              </label>
              <button
                onClick={() =>
                  act("new", { school: true, text, rules: { noTimer: !timer, seconds: timer, zoom, extra } })
                }
              >
                Create classroom
              </button>
            </div>
          </details>
          <div></div>
          <div className="line">
            <input
              value={code}
              onChange={(e) => set(e.target.value.trim())}
              placeholder="Room code"
              aria-label="Room code"
            />
            <button disabled={!code} onClick={() => act("join")}>
              Join or return
            </button>
          </div>
        </>
      ) : (
        <>
          <h3>
            {room.school ? "Classroom" : "Race"} · {room.code}
          </h3>
          <p>{room.text.slice(0, 120)}…</p>
          {room.members.map((m, i) => (
            <div className="line" key={i}>
              {m.name} · {m.position} correct{" "}
              {m.accuracy !== undefined && " · " + m.accuracy.toFixed(1) + "%"}{" "}
              {m.finished ? " · finished" : ""} {m.phrase}
              <progress value={m.position} max={room.text.length} />
            </div>
          ))}
          {room.start > room.now && <p>Starts in {Math.ceil((room.start - room.now) / 1000)}s</p>}
          <div className="line">
            {room.teacher && !room.school && (
              <button
                disabled={!room.start && room.members.length < 2}
                onClick={() => act(room.start ? "reset" : "start")}
              >
                {room.start ? "Reset for rematch" : "Start countdown"}
              </button>
            )}
            {room.teacher && room.school && (
              <button
                onClick={() =>
                  exportTable([
                    ["Student", "Correct", "Accuracy", "Completed"],
                    ...room.members.map((v) => [
                      v.name,
                      v.position,
                      v.accuracy ?? "",
                      v.finished ? "yes" : "no",
                    ]),
                  ])
                }
              >
                Class CSV
              </button>
            )}
            {(room.school || (room.start > 0 && room.start <= room.now)) && (
              <button
                className="primary"
                onClick={() =>
                  start({
                    id: "room",
                    room: room.code,
                    title: room.school ? "Assignment" : "Race",
                    text: room.text,
                    private: true,
                    seconds: room.rules?.seconds,
                    assigned: room.rules,
                  })
                }
              >
                Type passage
              </button>
            )}
            <button onClick={() => show(undefined)}>Leave view</button>
          </div>
          {!room.school && (
            <div className="line">
              {["Ready", "Good luck", "Nice run", "Again?"].map((v) => (
                <button key={v} onClick={() => act("say", { phrase: v })}>
                  {v}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </>
  );
}
