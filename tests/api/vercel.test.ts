import { once } from "node:events";
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { expect, it } from "vitest";
import { createVercelApp } from "../../server/vercel";
import { vercelOrigin } from "../../server/vercel-origin";

it("uses a configured primary domain or the Vercel domain for this environment", () => {
  const env = { VERCEL_PROJECT_PRODUCTION_URL: "type.vercel.app", VERCEL_URL: "preview.vercel.app" };
  expect(vercelOrigin(env)).toBe("https://type.vercel.app");
  expect(vercelOrigin({ ...env, VERCEL_ENV: "preview" })).toBe("https://preview.vercel.app");
  expect(vercelOrigin({ ...env, PUBLIC_ORIGIN: "https://type.example/" })).toBe("https://type.example");
  expect(vercelOrigin({ PUBLIC_ORIGIN: "http://type.example" })).toBeUndefined();
});

it("allows the pre-paint theme initializer in the Vercel security policy", () => {
  const html = readFileSync("index.html", "utf8").replace(/\r\n/g, "\n");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
  const hash = createHash("sha256").update(script).digest("base64");
  expect(readFileSync("vercel.json", "utf8")).toContain("'sha256-" + hash + "'");
});

it("serves secure accounts and public profile metadata through the same function", async () => {
  const db = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
  const host = "type.vercel.app";
  const origin = "https://" + host;
  const { app, storage } = createVercelApp(db.getUri(), origin, () => "<head><title>test</title></head>");
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing test port");
    const call = (path: string, body?: object, headers: Record<string, string> = {}) =>
      new Promise<Response>((resolve, reject) => {
        const req = request(
          {
            hostname: "127.0.0.1",
            port: address.port,
            path,
            method: body ? "POST" : "GET",
            headers: {
              host,
              origin,
              "X-Mantistype": "1",
              "Content-Type": "application/json",
              "x-vercel-forwarded-for": "192.0.2.10",
              ...headers,
            },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () =>
              resolve(
                new Response(Buffer.concat(chunks), {
                  status: res.statusCode,
                  headers: res.headers as HeadersInit,
                }),
              ),
            );
          },
        );
        req.on("error", reject);
        req.end(JSON.stringify(body));
      });
    expect((await call("/api/session", undefined, { host: "alias.example" })).status).toBe(403);
    expect((await call("/api/session", undefined, { origin: "https://other.example" })).status).toBe(403);
    expect(
      (
        await call("/api/session", undefined, {
          host: "TYPE.VERCEL.APP",
          "x-vercel-forwarded-for": "192.0.2.10, 10.0.0.1",
        })
      ).status,
    ).toBe(200);
    const credentials = { email: "practice@example.test", password: "Test123!" };
    const registered = await call("/api/register", { ...credentials, displayName: "Typist" });
    expect(registered.status).toBe(200);
    const account = await registered.json();
    const cookie = registered.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^__Host-mantistype=.*HttpOnly.*Secure/);
    const auth = { cookie: cookie.split(";")[0]!, "X-Account": account.id };
    expect(await (await call("/api/session", undefined, auth)).json()).toEqual(account);
    expect((await call("/api/results?view=compare", undefined, auth)).status).toBe(400);
    const profile = await call("/u/" + account.id);
    expect(profile.headers.get("cache-control")).toContain("no-store");
    expect(await profile.text()).toContain("Typist · mantistype");
    expect((await call("/api/logout", {}, auth)).status).toBe(200);
    expect((await call("/api/results", undefined, auth)).status).toBe(401);
    expect(await (await call("/api/login", credentials)).json()).toEqual(account);
  } finally {
    server.close();
    await storage.close();
    await db.stop();
  }
}, 120000);
