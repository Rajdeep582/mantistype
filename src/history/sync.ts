import { account, privateRequest } from "../account";
import { schema, defaults, type Settings } from "../settings";
import { read } from "../learn/progress";
export function portable(s: Settings) {
  return {
    ...s,
    mode: s.mode === "Custom" ? "Time" : s.mode,
    layout: defaults.layout,
    iso: defaults.iso,
    sound: defaults.sound,
    volume: defaults.volume,
    muted: true,
    ambient: "Off",
    displayName: "",
    goal: 0,
    saveHistory: true,
  };
}
let timer = 0;
let pending = Promise.resolve();
export function mirror(s: Settings, owner: string) {
  if (!read("automatic", false, owner)) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    pending = pending.then(async () => {
      if (owner !== account()?.id || !read("automatic", false, owner)) return;
      try {
        await privateRequest("vault/settings", { value: portable(s) }, "POST", owner);
      } catch {
        if (owner === account()?.id) window.dispatchEvent(new Event("mantis-sync-error"));
      }
    });
  }, 800);
}
export async function retrieve(owner: string, s: Settings) {
  if (!read("automatic", false, owner)) return;
  const result = schema.safeParse(await privateRequest("vault/settings", undefined, "GET", owner));
  if (!result.success || account()?.id !== owner) return;
  const { layout, iso, muted, sound, volume, ambient, displayName, goal, saveHistory } = s;
  return {
    ...result.data,
    layout,
    iso,
    muted,
    sound,
    volume,
    ambient,
    displayName,
    goal,
    saveHistory,
  };
}
