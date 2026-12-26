import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { expect, it } from "vitest";
import { createNetlifyApi } from "../../server/netlify";

const origin = "https://practice.netlify.app";
type Handler = ReturnType<typeof createNetlifyApi>["handler"];
function client(handler: Handler) {
  return (path: string, body?: unknown, headers: Record<string, string> = {}, site = origin) =>
    handler(
      new Request(site + "/api/" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { origin, "X-Mantistype": "1", "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
      { ip: "192.0.2.1", requestId: randomUUID() } as Parameters<Handler>[1],
    );
}

it("serves guest sessions without MongoDB and rejects foreign origins and preview hosts", async () => {
  const call = client(createNetlifyApi(undefined, origin).handler);
  const guest = await call("session");
  expect(guest.headers.get("cache-control")).toContain("no-store");
  expect(await guest.json()).toBeNull();
  const other = "https://preview.netlify.app";
  expect((await call("session", undefined, { origin: other })).status).toBe(403);
  expect((await call("session", undefined, {}, other)).status).toBe(403);
});

it("passes secure sessions, JSON and query parameters through Netlify to Express", async () => {
  const mongo = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
  const service = createNetlifyApi(mongo.getUri(), origin);
  try {
    const call = client(service.handler);
    const credentials = { email: randomUUID() + "@example.test", password: randomUUID() };
    const registered = await call("register", { ...credentials, displayName: "Tester" });
    expect(registered.status).toBe(200);
    const user = await registered.json();
    const cookie = registered.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    const headers = { cookie: cookie.split(";")[0]!, "X-Account": user.id };
    expect(await (await call("session", undefined, headers)).json()).toEqual(user);
    expect(await (await call("results", undefined, headers)).json()).toEqual([]);
    expect((await call("results?view=compare", undefined, headers)).status).toBe(400);
    expect((await call("logout", {}, headers)).status).toBe(200);
    expect((await call("results", undefined, headers)).status).toBe(401);
    expect(await (await call("login", credentials)).json()).toEqual(user);
  } finally {
    await service.storage.close();
    await mongo.stop();
  }
}, 120000);
