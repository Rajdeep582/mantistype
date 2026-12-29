import { openDB } from "idb";
import { account, privateRequest } from "../account";
import type { Result } from "./analyze";
import type { Stroke } from "../engine/metrics";
const connect = () =>
  openDB("mantis.queue", 2, {
    upgrade(db, _, __, tx) {
      const store = db.objectStoreNames.contains("pending")
        ? tx.objectStore("pending")
        : db.createObjectStore("pending", { keyPath: "id" });
      if (!store.indexNames.contains("owner")) store.createIndex("owner", "owner");
    },
  });
type Entry = { owner: string; id: string; row: Result; created: number; rejected?: boolean };
export async function pending(owner: string): Promise<Entry[]> {
  const db = await connect();
  try {
    return await db.getAllFromIndex("pending", "owner", owner);
  } finally {
    db.close();
  }
}
export async function clear(owner: string) {
  const db = await connect();
  try {
    const tx = db.transaction("pending", "readwrite");
    for (const id of await tx.store.index("owner").getAllKeys(owner)) await tx.store.delete(id);
    await tx.done;
  } finally {
    db.close();
  }
}
async function drop(id: string) {
  const db = await connect();
  try {
    await db.delete("pending", id);
  } finally {
    db.close();
  }
}
export async function flush(owner: string, guest = false) {
  if (!owner || owner !== account()?.id) return;
  for (const entry of await pending(guest ? "guest" : owner)) {
    if (entry.rejected || (!guest && Date.now() - entry.created < 30000)) continue;
    try {
      await privateRequest("imports", [entry.row], "POST", owner);
    } catch (e) {
      if (![400, 413, 422].includes((e as { status: number }).status)) throw e;
      const db = await connect();
      try {
        await db.put("pending", { ...entry, rejected: true });
      } finally {
        db.close();
      }
      continue;
    }
    await drop(entry.id);
  }
}
export function watch(owner: string) {
  refill(owner);
  const retry = () => {
    if (navigator.onLine && !document.hidden) void flush(owner).catch(() => {});
  };
  retry();
  const timer = setInterval(retry, 60000);
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", retry);
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", retry);
    document.removeEventListener("visibilitychange", retry);
  };
}
export async function persist(
  row: Result,
  owner: string | undefined,
  ticket: Promise<string | undefined> | undefined,
  strokes: Stroke[],
) {
  if (!owner) {
    try {
      if (localStorage.getItem("mantis.guest") !== "yes") return "";
    } catch {
      return "";
    }
  }
  const key = owner ?? "guest",
    id = key + ":" + row.id;
  let queued = false;
  try {
    const db = await connect();
    try {
      await db.put("pending", { id, owner: key, row, created: Date.now() });
      queued = true;
    } finally {
      db.close();
    }
  } catch {
    /* still try a live save */
  }
  if (!owner) {
    if (queued)
      for (const old of (await pending(key)).sort((a, b) => b.created - a.created).slice(60))
        await drop(old.id);
    return queued ? "" : "Local storage unavailable.";
  }
  try {
    const token = await ticket;
    const timing = token
      ? strokes.map((v) => [
          Math.floor(v.down),
          v.up === undefined ? -1 : Math.round(v.up - v.down),
          v.position,
          +v.wrong,
          v.wrong || v.erasedAt === undefined ? -1 : Math.floor(v.erasedAt),
          v.wrong && v.actual === " " ? 1 : v.wrong && v.actual === "\n" ? 2 : 0,
        ])
      : undefined;
    const personal = row.elapsed < 1000 || !token || row.elapsed > 3600000;
    if (personal) await privateRequest("imports", [row], "POST", owner);
    else {
      const status = await privateRequest<{ ranked: boolean }>(
        "results",
        { rows: [row], ticket: token, timing },
        "POST",
        owner,
      );
      if (!status.ranked) {
        if (queued) await drop(id);
        return "Saved in personal history · unranked";
      }
    }
    if (queued) await drop(id);
    return personal ? "Saved in personal history · unranked" : "";
  } catch (e) {
    if (queued && [400, 413, 422].includes((e as { status?: number })?.status ?? 0)) {
      const db = await connect();
      try {
        await db.put("pending", { id, owner: key, row, created: Date.now(), rejected: true });
      } finally {
        db.close();
      }
      return "Account rejected this score · retained in your local account download";
    }
    if (!queued) return "Couldn’t save to this device or your account.";
    void navigator.serviceWorker?.ready
      .then((reg) =>
        (reg as ServiceWorkerRegistration & { sync?: { register(s: string): Promise<void> } }).sync?.register(
          "mantis-uploads",
        ),
      )
      .catch(() => {});
    return "Saved locally · offline sync is unranked";
  }
}

type Prompt = { seed: number; id: string; expires: number };
let loading = false;
function pool(owner: string): Prompt[] {
  try {
    return JSON.parse(sessionStorage.getItem("mt.prompts." + owner) ?? "[]").filter(
      (v: Prompt) => v.expires > Date.now() + 30000,
    );
  } catch {
    return [];
  }
}
export function lastOwner() {
  try {
    return sessionStorage.getItem("mt.promptOwner") ?? undefined;
  } catch {
    return;
  }
}
export function reserve(owner: string) {
  const list = pool(owner);
  const next = list.shift();
  try {
    sessionStorage.setItem("mt.prompts." + owner, JSON.stringify(list));
  } catch {
    return;
  }
  refill(owner);
  return next;
}
function refill(owner: string) {
  if (loading || pool(owner).length > 1 || !navigator.onLine) return;
  loading = true;
  void privateRequest<Prompt[]>("prompts", {}, "POST", owner)
    .then((items) => {
      if (owner === account()?.id) {
        sessionStorage.setItem("mt.promptOwner", owner);
        sessionStorage.setItem("mt.prompts." + owner, JSON.stringify([...pool(owner), ...items]));
      }
    })
    .catch(() => {})
    .finally(() => {
      loading = false;
    });
}
