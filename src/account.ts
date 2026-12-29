import { useSyncExternalStore } from "react";

export type Account = { id: string; displayName: string; goal: number };
let current: Account | null | undefined;
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
export const account = () => current;
export const useAccount = () => useSyncExternalStore(subscribe, account);
let revision = 0;
let expiryTimer = 0;
function scheduleExpiry(ttl: number) {
  window.clearTimeout(expiryTimer);
  // setTimeout cannot represent all 30 days in one call.
  const remaining = ttl - 2_000_000_000;
  expiryTimer = window.setTimeout(
    () => {
      if (remaining > 0) scheduleExpiry(remaining);
      else {
        update(null);
        void refresh();
      }
    },
    Math.min(ttl, 2_000_000_000),
  );
}
function update(next: Account | null, broadcast = false) {
  revision++;
  if (!next) window.clearTimeout(expiryTimer);
  if (
    current?.id !== next?.id ||
    current?.goal !== next?.goal ||
    current?.displayName !== next?.displayName ||
    current === undefined
  ) {
    current = next;
    for (const listener of listeners) listener();
  }
  if (broadcast) channel?.postMessage(next?.id ?? null);
}

export async function request<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  user?: string,
): Promise<T> {
  const at = revision;
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      "X-Mantistype": "1",
      ...(user ? { "X-Account": user } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Adaptive can fall back to the current tab on a slow connection.
    signal: AbortSignal.timeout(path === "results?view=recent" ? 3000 : 20000),
  }).catch(() => {
    throw new Error("Unable to connect. Check your connection and try again.");
  });
  if (user && user !== current?.id) throw new Error("Your account has changed.");
  if (user && response.status === 401 && at === revision) {
    update(null);
    void refresh();
  }
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Account service unavailable.");
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Please try again."), { status: response.status });
  if (user && user !== current?.id) throw new Error("Your account has changed.");
  const ttl = response.headers.get("X-Session-TTL");
  if (ttl && (path !== "session" || at === revision)) scheduleExpiry(Number(ttl));
  return data;
}
export function privateRequest<T>(path: string, body?: unknown, method?: string, owner = current?.id) {
  if (!owner || owner !== current?.id) return Promise.reject<T>(new Error("Sign in to view your account."));
  return request<T>(path, body, method, owner);
}
async function refresh() {
  const at = revision;
  try {
    const next = await request<Account | null>("session");
    if (at === revision) update(next);
  } catch {
    if (at === revision && current === undefined) update(null);
  }
}
let channel: BroadcastChannel | undefined;
export function startSession() {
  try {
    channel = new BroadcastChannel("mantistype.account");
    channel.onmessage = ({ data }) => {
      if (current?.id !== data) update(null);
      void refresh();
    };
  } catch {
    /* Storage may be disabled. */
  }
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) void refresh();
  });
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  });
  return refresh();
}
export async function signIn(
  register: boolean,
  data: { email: string; password: string; displayName?: string },
) {
  const user = await request<Account>(register ? "register" : "login", data);
  update(user, true);
  return user;
}
export function forgetAccount() {
  try {
    sessionStorage.removeItem("mt.prompts." + current?.id);
    sessionStorage.removeItem("mt.promptOwner");
  } catch {
    /* storage disabled */
  }
  update(null, true);
}
export async function signOut() {
  await request("logout", {});
  forgetAccount();
}
export async function editAccount(displayName: string, goal: number) {
  update(await privateRequest<Account>("profile", { displayName, goal }), true);
}
