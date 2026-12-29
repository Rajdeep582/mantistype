import { privateRequest, account } from "../account";
import type { Drill, Job, Result } from "./analyze";

// A tab can learn immediately, even as a guest or while a save is in flight.
type Sample = Pick<Result, "stats" | "recall" | "id">;
const samples: Sample[] = [];
export function forgetPractice() {
  samples.length = 0;
}
export function remember({ stats, recall, id }: Sample) {
  samples.unshift({ stats, recall, id });
  if (samples.length > 30) samples.pop();
}
export async function practiceRows() {
  const owner = account()?.id;
  if (samples.length >= 30) return samples.slice();
  const saved = owner
    ? await privateRequest<Sample[]>("results?view=recent", undefined, "GET", owner).catch(() => [])
    : await import("./outbox")
        .then((m) => m.pending("guest"))
        .then((entries) => entries.sort((a, b) => b.created - a.created).map((e) => e.row))
        .catch(() => []);
  if (account()?.id !== owner) return [];
  const ids = new Set(samples.map((row) => row.id));
  return [...samples, ...saved.filter((row) => !ids.has(row.id))].slice(0, 30);
}
const pending = new Set<Promise<unknown>>();
export async function trackSave<T>(promise: Promise<T>) {
  pending.add(promise);
  try {
    return await promise;
  } finally {
    pending.delete(promise);
  }
}
export async function saveAll(entries: Result[], owner = account()?.id) {
  if (!owner) return false;
  try {
    for (let start = 0; start < entries.length; start += 25) {
      const write = privateRequest("imports", entries.slice(start, start + 25), "POST", owner);
      pending.add(write);
      try {
        await write;
      } finally {
        pending.delete(write);
      }
    }
    return true;
  } catch {
    return false;
  }
}
export const waitForSaves = () => Promise.allSettled(pending);
export async function history(full = false): Promise<Result[]> {
  const user = account()?.id;
  if (!user) throw new Error("Sign in to access history.");
  await Promise.allSettled(pending);
  const rows: Result[] = [];
  for (;;) {
    const end = rows.at(-1);
    const list = await privateRequest<Result[]>(
      "history?limit=200" + (full ? "&full=1" : "") + (end ? "&before=" + end.date + "&id=" + end.id : ""),
      undefined,
      "GET",
      user,
    );
    rows.push(...list);
    if (!list.length || (!full && list.length < 200)) break;
  }
  return rows;
}
export function fetchResult(id: string) {
  return privateRequest<Result>("results/" + encodeURIComponent(id));
}
export async function recent(before: Result): Promise<Result[]> {
  if (!account()) return [];
  const query = new URLSearchParams({
    view: "compare",
    before: String(before.date),
    mode: before.mode,
    detail: before.detail,
  });
  return privateRequest<Result[]>("results?" + query).catch(() => []);
}
export async function reset() {
  const user = account()?.id;
  if (!user) return false;
  await Promise.allSettled(pending);
  try {
    await (await import("./outbox")).clear(user);
  } catch {
    /* unavailable storage */
  }
  return privateRequest("results", {}, "DELETE", user).then(
    () => {
      if (user === account()?.id) forgetPractice();

      return true;
    },
    () => false,
  );
}
export function run(data: Job): Promise<Result>;
export function run(data: Drill): Promise<string>;
export async function run(data: Job | Drill) {
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const thread = worker;
    return await new Promise<Result | string>((resolve, reject) => {
      thread.onmessage = (e) => resolve(e.data);
      thread.onerror = reject;
      thread.postMessage(data);
    });
  } catch {
    return (await import("./analyze")).processJob(data);
  } finally {
    worker?.terminate();
  }
}
