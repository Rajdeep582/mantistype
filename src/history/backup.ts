import type { Settings } from "../settings";
import { history, saveAll } from "./db";
import { account } from "../account";
import { backup, result } from "./schema";
import { openDB } from "idb";
export { backup };
// Local history from releases before accounts stays on the original device until explicitly imported.
export async function localHistory() {
  if (!account()) return [];
  const db = await openDB("keyflow", 2, {
    upgrade(db, version, _to, tx) {
      const store =
        version === 0 ? db.createObjectStore("history", { keyPath: "id" }) : tx.objectStore("history");
      if (!store.indexNames.contains("date")) store.createIndex("date", "date");
    },
  });
  try {
    const rows = await db.getAll("history");
    return rows.map((row) => result.parse(row));
  } finally {
    db.close();
  }
}
export async function download(settings: Settings) {
  const profile = account();
  if (!profile) throw new Error("Sign in first");
  const data = backup.parse({
    version: 1,
    settings: { ...settings, displayName: profile.displayName, goal: profile.goal },
    history: await history(true),
  });
  const link = document.createElement("a");
  link.download = "mantistype-" + new Date().toISOString().slice(0, 10) + ".json";
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export async function restore(file: File) {
  const owner = account()?.id;
  if (!owner) throw new Error("Sign in first");
  const data = backup.parse(JSON.parse(await file.text()));
  const saved = await saveAll(data.history, owner);
  const { displayName: _name, goal: _goal, ...settings } = data.settings;
  return { settings, saved };
}
