import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import { vi } from "vitest";
import { connectionString } from "../../server/database";
import { createApi } from "../../server/api";
import { analyze } from "../../src/history/analyze";

let mongo: MongoMemoryServer;
const services: { server: Server; storage: ReturnType<typeof createApi>["storage"] }[] = [];
async function launch(uri?: string, origin?: string) {
  const { api, storage } = createApi(uri, origin);
  const app = express();
  app.use("/api", api);
  const server = app.listen(0, "127.0.0.1");
  services.push({ server, storage });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No local port");
  const root = "http://127.0.0.1:" + address.port;
  const call = (
    route: string,
    body?: unknown,
    headers: Record<string, string> = {},
    method = body === undefined ? "GET" : "POST",
  ) =>
    fetch(root + "/api/" + route, {
      method,
      headers: {
        "X-Mantistype": "1",
        "Content-Type": "application/json",
        origin: origin ?? root,
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, storage };
}
type Service = Awaited<ReturnType<typeof launch>>;
const user = {
  email: "example-" + randomUUID() + "@example.test",
  password: randomUUID(),
  displayName: "Test Runner",
};
let main: Service, owner: string, auth: Record<string, string>;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
  main = await launch(mongo.getUri());
  const res = await main.call("register", user);
  expect(res.status).toBe(200);
  owner = (await res.json()).id;
  auth = { cookie: res.headers.get("set-cookie")!.split(";")[0]!, "X-Account": owner };
}, 60000);
afterAll(async () => {
  for (const { server, storage } of services) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await storage.close();
  }
  await mongo?.stop();
}, 20000);
const row = (date: number) => ({
  ...analyze({
    strokes: [{ position: 0, expected: "x", wrong: false, down: 0 }],
    correct: 1,
    elapsed: 3000,
    mode: "Time",
    detail: "30s",
    backspaces: 0,
  }),
  date,
});
describe("accounts and storage", () => {
  it("rejects untrusted origins, missing app headers, non-JSON and oversized account bodies", async () => {
    for (const [extra, status] of [
      [{ origin: "https://example.test" }, 403],
      [{ "X-Mantistype": "" }, 403],
      [{ "Content-Type": "text/plain" }, 415],
    ] as const)
      expect((await main.call("login", user, extra)).status).toBe(status);
    expect((await main.call("register", { ...user, displayName: "a".repeat(5000) })).status).toBe(413);
  });
  it.each([
    { email: "bad" },
    { password: "a".repeat(14) },
    { password: "a".repeat(129) },
    { displayName: "  " },
    { displayName: "a".repeat(33) },
    { displayName: "a\nb" },
  ])("rejects invalid account input %j", async (patch) => {
    expect((await main.call("register", { ...user, ...patch })).status).toBe(400);
  });
  it("normalizes identifiers and persists unique salted credentials, not passwords or session tokens", async () => {
    const { users, sessions } = await main.storage.ready();
    const duplicate = await main.call("register", { ...user, email: " " + user.email.toUpperCase() + " " });
    expect(duplicate.status).toBe(409);
    const email = randomUUID() + "@example.test";
    expect((await main.call("register", { ...user, email })).ok).toBe(true);
    const a = await users.findOne({ email: user.email }),
      b = await users.findOne({ email });
    expect(a?.salt).not.toBe(b?.salt);
    expect(a?.passwordHash).not.toBe(b?.passwordHash);
    expect(JSON.stringify(a)).not.toContain(user.password);
    expect((await sessions.findOne({ owner }))?._id).not.toBe(auth.cookie!.split("=")[1]);
    expect((await sessions.indexes()).some((index) => index.expireAfterSeconds === 0)).toBe(true);
  });
  it("keeps updates within limits and returns only public profile fields", async () => {
    for (const goal of [-1, 0.5, 501, "42"])
      expect((await main.call("profile", { displayName: "Test", goal }, auth)).status).toBe(400);
    const changes = { displayName: "  Zoë  ", goal: 500, email: "ignored@example.test" };
    expect(await (await main.call("profile", changes, auth)).json()).toEqual({
      displayName: "Zoë",
      goal: 500,
      id: owner,
    });
    const res = await main.call("session", undefined, auth);
    expect(await res.json()).toEqual({ displayName: "Zoë", goal: 500, id: owner });
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
  it("checks the session owner on every private route", async () => {
    for (const [method, path] of [
      ["GET", "results"],
      ["GET", "results/" + randomUUID()],
      ["DELETE", "results"],
      ["POST", "results"],
      ["POST", "profile"],
    ] as const) {
      expect(
        (
          await main.call(
            path,
            method === "GET" ? undefined : {},
            { ...auth, "X-Account": randomUUID() },
            method,
          )
        ).status,
      ).toBe(401);
    }
  });
  it("deduplicates imports and projects only requested fields in date order", async () => {
    const data = Array.from({ length: 35 }, (_, i) => row(i + 1));
    data[32]!.detail = "60s";
    for (let i = 0; i < 2; i++) expect((await main.call("results", data, auth)).ok).toBe(true);
    const read = async (query: string) => (await main.call("results" + query, undefined, auth)).json();
    const summary = await read("?view=summary");
    expect(summary).toHaveLength(35);
    expect(summary[0].date).toBe(35);
    for (const key of ["_id", "owner", "stats", "buckets", "recall"])
      expect(summary[0]).not.toHaveProperty(key);
    const recent = await read("?view=recent");
    expect(recent).toHaveLength(30);
    expect(recent[0]).toEqual({ id: data[34]!.id, stats: data[34]!.stats });
    const compare = await read("?view=compare&before=35&mode=Time&detail=30s");
    expect(compare.map((r: { date: number }) => r.date)).toEqual([34, 32, 31]);
    expect(await read("/" + data[0]!.id)).toEqual(data[0]);
    expect((await main.call("results?view=compare", undefined, auth)).status).toBe(400);
    expect((await main.call("results", {}, auth, "DELETE")).ok).toBe(true);
    expect(await read("")).toEqual([]);
  });
  it("validates the entire import before saving any record", async () => {
    for (const batch of [
      [],
      Array.from({ length: 51 }, (_, i) => row(i)),
      [row(40), { ...row(41), accuracy: 101 }],
    ]) {
      expect((await main.call("results", batch, auth)).status).toBe(400);
    }
    expect(await (await main.call("results", undefined, auth)).json()).toEqual([]);
  });
  it.each([
    { errors: 0.5 },
    { backspaces: 1.5 },
    { buckets: [{ errors: 2, raw: 1 }] },
    { recall: [{ text: "river", attempts: 1, misses: 2 }] },
    {
      stats: [
        {
          name: "r",
          hits: 1,
          errors: 2,
          latency: 0,
          dwell: 0,
          flight: 0,
          flights: 0,
          releases: 0,
          intervals: 0,
        },
      ],
    },
  ])("rejects impossible counters in saved data %j", async (patch) => {
    expect((await main.call("results", [{ ...row(101), ...patch }], auth)).status).toBe(400);
  });
  it("expires sessions without waiting for background database cleanup", async () => {
    const { sessions } = await main.storage.ready();
    await sessions.updateOne({ owner }, { $set: { expires: new Date(0) } });
    expect(await (await main.call("session", undefined, auth)).json()).toBeNull();
    expect((await main.call("results", undefined, auth)).status).toBe(401);
    expect((await main.call("logout", {}, auth)).headers.get("set-cookie")).toMatch(/1970/);
  });
  it("sets secure host cookies only for the configured HTTPS origin", async () => {
    expect(() => createApi(undefined, "http://example.test")).toThrow();
    const site = await launch(mongo.getUri(), "https://practice.example.test");
    const res = await site.call("login", user);
    expect(res.ok).toBe(true);
    for (const flag of ["__Host-mantistype=", "Secure", "HttpOnly", "SameSite=Strict", "Path=/"])
      expect(res.headers.get("set-cookie")).toContain(flag);
    expect((await site.call("session", undefined, { origin: "https://different.example.test" })).status).toBe(
      403,
    );
  });
  it("limits repeated invalid submissions in a separate test instance", async () => {
    const site = await launch();
    for (let i = 0; i < 15; i++) expect((await site.call("login", {})).status).toBe(400);
    expect((await site.call("login", {})).status).toBe(429);
  });
  it("keeps anonymous sessions available when storage is offline", async () => {
    const site = await launch();
    expect(await (await site.call("session")).json()).toBeNull();
    expect((await site.call("login", user)).status).toBe(503);
  });
});
it("uses explicit database configuration and stays unconfigured without an environment or local path", () => {
  try {
    vi.stubEnv("MONGODB_URI", "test-only-placeholder");
    vi.stubEnv("LOCALAPPDATA", undefined);
    expect(connectionString()).toBe("test-only-placeholder");
    vi.stubEnv("MONGODB_URI", undefined);
    expect(connectionString()).toBeUndefined();
  } finally {
    vi.unstubAllEnvs();
  }
});
it("signing in replaces the session and wrong credentials leave the valid session alone", async () => {
  const site = await launch(mongo.getUri());
  const one = await site.call("login", user);
  const cookie = one.headers.get("set-cookie")!.split(";")[0]!;
  const wrong = await site.call("login", { ...user, password: randomUUID() }, { cookie });
  expect(wrong.status).toBe(401);
  expect((await (await site.call("session", undefined, { cookie })).json()).id).toBe(owner);
  const two = await site.call("login", user, { cookie });
  expect(two.status).toBe(200);
  expect(await (await site.call("session", undefined, { cookie })).json()).toBeNull();
});
