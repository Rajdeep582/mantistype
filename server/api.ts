import express, { type Request, type Response, type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes, timingSafeEqual, scrypt, createHash } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import * as z from "zod/mini";
import type { Mode } from "../src/settings.ts";
import { result } from "../src/history/schema.ts";
import { type User, createStorage } from "./database.ts";

const name = z.string().check(z.trim(), z.minLength(1), z.maxLength(32), z.regex(/^[^\p{Cc}]+$/u));
const profile = z.object({ displayName: name, goal: z.int().check(z.minimum(0), z.maximum(500)) });
const credentials = {
  email: z.string().check(z.trim(), z.toLowerCase(), z.maxLength(254), z.email()),
  password: z.string().check(z.minLength(15), z.maxLength(128)),
};
const registration = z.object({ ...credentials, displayName: name });
const login = z.object(credentials);
const lifetime = 30 * 24 * 60 * 60 * 1000;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("hex");
const hash = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, key) =>
      e ? reject(e) : resolve(key),
    );
  });
const publicUser = (user: { _id: ObjectId; displayName: string; goal: number }) => ({
  id: user._id.toHexString(),
  displayName: user.displayName,
  goal: user.goal,
});
const fail = (res: Response, status: number, error: string) => {
  res.status(status).json({ error });
};
export function createApi(uri: string | undefined, publicOrigin?: string) {
  const storage = createStorage(uri);
  const api = express.Router();
  const secure = Boolean(publicOrigin);
  if (publicOrigin && (new URL(publicOrigin).origin !== publicOrigin || !publicOrigin.startsWith("https://")))
    throw new Error("Set PUBLIC_ORIGIN to the HTTPS origin without a trailing slash");
  const cookie = secure ? "__Host-mantistype" : "mantistype_session";
  const options = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };
  function token(req: Request) {
    const value = req.headers.cookie
      ?.split(/;\s*/)
      .find((v) => v.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    return value && /^[a-f0-9]{64}$/.test(value) ? digest(value) : undefined;
  }
  async function session(req: Request) {
    const id = token(req);
    if (!id) return;
    const { sessions } = await storage.ready();
    return sessions.findOne({ _id: id, expires: { $gt: new Date() } });
  }
  api.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const origin = req.get("origin");
    const allowed = publicOrigin ?? "http://" + req.get("host");
    if (
      (!publicOrigin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(allowed)) ||
      (origin && origin !== allowed) ||
      req.get("X-Mantistype") !== "1"
    )
      return fail(res, 403, "Open mantistype on its own site.");
    if (req.method !== "GET" && !req.is("application/json")) return fail(res, 415, "Expected JSON.");
    next();
  });
  const attempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Please try again in 15 minutes." },
  });
  api.get("/session", async (req, res) => {
    const active = await session(req);
    const user =
      active &&
      (await (
        await storage.ready()
      ).users.findOne({ _id: new ObjectId(active.owner) }, { projection: { displayName: 1, goal: 1 } }));
    if (user) res.set("X-Session-TTL", String(Math.max(0, active.expires.getTime() - Date.now())));
    res.json(user ? publicUser(user) : null);
  });
  api.post(["/register", "/login"], attempts, express.json({ limit: "4kb" }), async (req, res) => {
    const register = req.path === "/register";
    const parsed = (register ? registration : login).safeParse(req.body);
    if (!parsed.success)
      return fail(
        res,
        400,
        "Enter a valid email and a password of 15–128 characters. Registration also needs a display name.",
      );
    const { email, password } = parsed.data;
    const { users, sessions } = await storage.ready();
    let user: (User & { _id: ObjectId }) | null;
    if (register) {
      const salt = random();
      const data = {
        email,
        displayName: registration.parse(parsed.data).displayName,
        goal: 0,
        salt,
        passwordHash: (await hash(password, salt)).toString("hex"),
        createdAt: new Date(),
      };
      try {
        const saved = await users.insertOne(data);
        user = { ...data, _id: saved.insertedId };
      } catch (e) {
        if (e instanceof MongoServerError && e.code === 11000)
          return fail(res, 409, "Unable to register this email. Try signing in.");
        throw e;
      }
    } else {
      user = await users.findOne({ email });
      const candidate = await hash(password, user?.salt ?? random());
      if (!user || !timingSafeEqual(candidate, Buffer.from(user.passwordHash, "hex")))
        return fail(res, 401, "Email or password is incorrect.");
    }
    const old = token(req);
    const value = random();
    await sessions.insertOne({
      _id: digest(value),
      owner: user._id.toHexString(),
      expires: new Date(Date.now() + lifetime),
    });
    if (old) await sessions.deleteOne({ _id: old });
    res
      .set("X-Session-TTL", String(lifetime))
      .cookie(cookie, value, { ...options, maxAge: lifetime })
      .json(publicUser(user));
  });
  api.post("/logout", async (req, res) => {
    const id = token(req);
    if (id) await (await storage.ready()).sessions.deleteOne({ _id: id });
    res.clearCookie(cookie, options).json(null);
  });
  api.use(async (req, res, next) => {
    const id = (await session(req))?.owner;
    if (!id || req.get("X-Account") !== id) return fail(res, 401, "Sign in again to access your account.");
    res.locals.owner = id;
    next();
  });
  api.post("/profile", express.json({ limit: "4kb" }), async (req, res) => {
    const data = profile.safeParse(req.body);
    if (!data.success) return fail(res, 400, "Enter a name and a valid goal.");
    const { users } = await storage.ready();
    const user = await users.findOneAndUpdate(
      { _id: new ObjectId(res.locals.owner) },
      { $set: data.data },
      { returnDocument: "after" },
    );
    if (!user) return fail(res, 401, "Account not found.");
    res.json(publicUser(user));
  });
  api.post("/results", express.json({ limit: "5mb" }), async (req, res) => {
    const data = z.array(result).check(z.minLength(1), z.maxLength(50)).safeParse(req.body);
    if (!data.success) return fail(res, 400, "Invalid typing results.");
    const owner: string = res.locals.owner;
    const { results } = await storage.ready();
    await results.bulkWrite(
      data.data.map((row) => ({
        updateOne: {
          filter: { owner, id: row.id },
          update: { $setOnInsert: { ...row, owner } },
          upsert: true,
        },
      })),
    );
    res.json({ saved: true });
  });
  api.get("/results", async (req, res) => {
    const { results } = await storage.ready();
    const { mode, detail, before, view } = req.query;
    const filter: { owner: string; date?: { $lt: number }; mode?: Mode; detail?: string } = {
      owner: res.locals.owner,
    };
    if (view === "compare") {
      if (
        typeof mode !== "string" ||
        typeof detail !== "string" ||
        typeof before !== "string" ||
        !Number.isFinite(Number(before))
      )
        return fail(res, 400, "Invalid comparison.");
      Object.assign(filter, { mode, detail, date: { $lt: Number(before) } });
    }
    const projection: Record<string, number> =
      view === "recent" ? { id: 1, stats: 1, recall: 1, _id: 0 } : { owner: 0, _id: 0 };
    if (view === "summary" || view === "compare") {
      projection.recall = 0;
      projection.stats = 0;
      projection.buckets = 0;
    }
    const rows = await results
      .find(filter, { projection })
      .sort({ date: -1 })
      .limit(view === "compare" ? 3 : view === "recent" ? 30 : 0)
      .toArray();
    res.json(rows);
  });
  api.get("/results/:id", async (req, res) => {
    const { results } = await storage.ready();
    const row = await results.findOne(
      { owner: res.locals.owner, id: String(req.params.id) },
      { projection: { owner: 0, _id: 0 } },
    );
    if (!row) return fail(res, 404, "This session no longer exists.");
    res.json(row);
  });
  api.delete("/results", async (_req, res) => {
    await (await storage.ready()).results.deleteMany({ owner: res.locals.owner });
    res.json({ deleted: true });
  });
  api.use((_req, res) => fail(res, 404, "Unknown endpoint."));
  const errorHandler: ErrorRequestHandler = (e, _req, res, _next) => {
    if (e.status === 413) return fail(res, 413, "That upload is too large.");
    if (e.status === 400) return fail(res, 400, "Invalid request.");
    fail(res, 503, "Account service unavailable. Try again shortly.");
  };
  api.use(errorHandler);
  return { api, storage };
}
