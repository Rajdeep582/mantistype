import { available } from "../src/learn/availability.ts";
import { access } from "./access.ts";
import { mountStudio, publicScores } from "./studio.ts";
import { mountRooms } from "./rooms.ts";
import express, { type Request, type Response, type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes, timingSafeEqual, scrypt, createHash } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import * as z from "zod/mini";
import type { Mode } from "../src/settings.ts";
import { result } from "../src/history/schema.ts";
import { type User, createStorage } from "./database.ts";
import { challenges, grade, normalize } from "./integrity.ts";
import { mountLeaderboard, validFormat } from "./leaderboard.ts";
import { passwordIssue, passwordMax, passwordMin } from "../src/password.ts";

const name = z.string().check(z.trim(), z.minLength(1), z.maxLength(32), z.regex(/^[^\p{Cc}]+$/u));
const profile = z.object({ displayName: name, goal: z.int().check(z.minimum(0), z.maximum(500)) });
const credentials = {
  email: z.string().check(z.trim(), z.toLowerCase(), z.maxLength(254), z.email()),
  password: z.string().check(
    z.minLength(passwordMin),
    z.maxLength(passwordMax * 2),
    z.refine((v) => Array.from(v).length <= passwordMax),
  ),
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
    const { sessions, users } = await storage.ready();
    const active = await sessions.findOne({ _id: id, expires: { $gt: new Date() } });
    if (!active) return;
    const user = await users.findOne(
      { _id: new ObjectId(active.owner), banned: { $ne: true } },
      { projection: { displayName: 1, goal: 1 } },
    );
    return user ? { ...active, user } : undefined;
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
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      !(
        req.method === "DELETE" &&
        !req.headers["transfer-encoding"] &&
        !Number(req.headers["content-length"])
      ) &&
      !req.is("application/json")
    )
      return fail(res, 415, "Expected JSON.");
    next();
  });
  api.use(async (req, res, next) => {
    if (req.path === "/access" || req.path === "/session" || req.path === "/logout") return next();
    const auth = /^\/(login|register|recover|security|confirm|mail|passkey\/\w+)\/?$/i.test(req.path);
    const ms = auth ? 900000 : 60000,
      now = Date.now();
    const group = auth
      ? "auth"
      : req.path === "/prompts"
        ? "prompt"
        : req.method === "GET" || req.path.startsWith("/rooms/")
          ? "read"
          : "write";
    const { actions } = await storage.ready();
    const count = await actions.findOneAndUpdate(
      { _id: group + ":" + digest(String(req.ip)) + ":" + Math.floor(now / ms) },
      { $inc: { hits: 1 }, $setOnInsert: { expires: new Date(now + 2 * ms) } },
      { upsert: true, returnDocument: "after" },
    );
    if ((count?.hits ?? 0) > (auth ? 60 : group === "read" ? 240 : group === "prompt" ? 12 : 90))
      return fail(res, 429, "Too many requests. Please wait.");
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
    const user = active?.user;
    if (active) res.set("X-Session-TTL", String(Math.max(0, active.expires.getTime() - Date.now())));
    res.json(user ? publicUser(user) : null);
  });
  api.post(["/register", "/login"], attempts, express.json({ limit: "4kb" }), async (req, res) => {
    const register = /^\/register\/?$/i.test(req.path);
    const parsed = (register ? registration : login).safeParse(req.body);
    if (!parsed.success) {
      if (parsed.error.issues.some((issue) => issue.path[0] === "password"))
        return fail(res, 400, `Use a password of ${passwordMin}–${passwordMax} characters.`);
      return fail(
        res,
        400,
        register ? "Enter a valid email and display name." : "Enter a valid email and password.",
      );
    }
    const { email, password } = parsed.data;
    const issue = register && passwordIssue(password);
    if (issue) return fail(res, 400, issue);
    const { users } = await storage.ready();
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
      if (!user || user.banned || !timingSafeEqual(candidate, Buffer.from(user.passwordHash, "hex")))
        return fail(res, 401, "Email or password is incorrect.");
    }
    await signIn(user._id.toHexString(), req, res);
  });
  async function signIn(id: string, req: Request, res: Response) {
    const { users, sessions } = await storage.ready();
    const user = await users.findOne({ _id: new ObjectId(id) });
    if (!user || user.banned) return fail(res, 401, "Account not found.");
    const old = token(req);
    const value = random();
    await sessions.insertOne({
      _id: digest(value),
      owner: user._id.toHexString(),
      device: req.get("user-agent")?.slice(0, 120),
      created: new Date(),
      expires: new Date(Date.now() + lifetime),
    });
    if (old) await sessions.deleteOne({ _id: old });
    res
      .set("X-Session-TTL", String(lifetime))
      .cookie(cookie, value, { ...options, maxAge: lifetime })
      .json(publicUser(user));
  }
  api.use(["/security", "/mail"], attempts);
  access(
    api,
    storage,
    publicOrigin,
    async (req) => (await session(req))?.owner,
    signIn,
    async (user, password) =>
      typeof password === "string" &&
      password.length <= passwordMax * 2 &&
      timingSafeEqual(await hash(password, user.salt), Buffer.from(user.passwordHash, "hex")),
  );
  api.post("/logout", async (req, res) => {
    const id = token(req);
    if (id) await (await storage.ready()).sessions.deleteOne({ _id: id });
    res.clearCookie(cookie, options).json(null);
  });
  publicScores(api, storage);
  api.post("/recover", attempts, express.json({ limit: "4kb" }), async (req, res) => {
    const parsed = login.safeParse(req.body);
    if (!parsed.success || passwordIssue(parsed.data.password) || typeof req.body.code !== "string")
      return fail(res, 400, "Enter an email, recovery code and valid new password.");
    const { users, sessions, actions, studio } = await storage.ready();
    const salt = random();
    const ticket = await actions.findOneAndDelete({
      kind: "reset",
      email: parsed.data.email,
      digest: digest(req.body.code),
      expires: { $gt: new Date() },
    });
    const user = await users.findOneAndUpdate(
      {
        banned: { $ne: true },
        email: parsed.data.email,
        ...(ticket ? { _id: new ObjectId(ticket.owner) } : { recovery: digest(req.body.code) }),
      },
      {
        $set: { salt, passwordHash: (await hash(parsed.data.password, salt)).toString("hex") },
        $unset: { recovery: 1 },
      },
    );
    if (!user) return fail(res, 400, "Could not reset the password.");
    const owner = user._id.toHexString();
    await Promise.all([
      sessions.deleteMany({ owner }),
      studio.deleteMany({ owner, kind: "pass" }),
      actions.deleteMany({ owner, kind: { $in: ["passkey", "reset"] } }),
    ]);
    res.json(true);
  });
  mountLeaderboard(api, storage, async (req) => (await session(req))?.owner);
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
  api.post("/security", express.json({ limit: "6kb" }), async (req, res) => {
    const owner: string = res.locals.owner;
    const { users, sessions, results, studio, actions } = await storage.ready();
    const _id = new ObjectId(owner);
    const user = await users.findOne({ _id });
    const { password, action, value, proof } = req.body ?? {};
    const verified =
      action === "delete" &&
      value === "DELETE" &&
      typeof proof === "string" &&
      (await actions.findOneAndDelete({
        _id: digest(proof),
        kind: "confirm-delete",
        owner,
        expires: { $gt: new Date() },
      }));
    if (
      !user ||
      (!verified &&
        (typeof password !== "string" ||
          password.length > passwordMax * 2 ||
          !timingSafeEqual(await hash(password, user.salt), Buffer.from(user.passwordHash, "hex"))))
    )
      return fail(res, 400, "Check your current password.");
    const filter = { _id, passwordHash: user.passwordHash, email: user.email };
    if (action === "delete") {
      if (value !== "DELETE") return fail(res, 400, "Type DELETE to confirm.");
      if (!(await users.deleteOne(filter)).deletedCount) return fail(res, 409, "Try again.");
      await Promise.all([
        sessions.deleteMany({ owner }),
        results.deleteMany({ owner }),
        studio.deleteMany({ $or: [{ owner }, { player: owner, kind: "flag" }] }),
        actions.deleteMany({ owner }),
        users.updateMany({ following: owner }, { $pull: { following: owner } }),
        studio.updateMany(
          { kind: "room", ["members." + owner]: { $exists: true } },
          { $unset: { ["members." + owner]: "" }, $inc: { count: -1 } },
        ),
      ]);
      return res.clearCookie(cookie, options).json(true);
    }
    if (action === "recovery") {
      const code = random();
      if (!(await users.updateOne(filter, { $set: { recovery: digest(code) } })).matchedCount)
        return fail(res, 409, "Sign in again.");
      return res.json(code);
    }
    if (action === "removeKey" && typeof value === "string") {
      const removed = await studio.deleteOne({ _id: value, owner, kind: "pass" });
      if (!removed.deletedCount) return fail(res, 404, "Passkey not found.");
      return res.json(true);
    }
    if (action === "removeKeys") {
      await studio.deleteMany({ owner, kind: "pass" });
      return res.json(true);
    }
    if (action === "password") {
      if (typeof value !== "string" || passwordIssue(value))
        return fail(res, 400, "Choose a valid new password.");
      const salt = random();
      const changed = await users.updateOne(filter, {
        $set: { salt, passwordHash: (await hash(value, salt)).toString("hex") },
        $unset: { recovery: 1 },
      });
      if (!changed.matchedCount) return fail(res, 409, "Sign in again.");
    } else if (action === "email") {
      const email = credentials.email.safeParse(value);
      if (!email.success) return fail(res, 400, "Enter a valid email.");
      try {
        const changed = await users.updateOne(filter, {
          $set: { email: email.data, verified: false },
          $unset: { recovery: 1 },
        });
        if (!changed.matchedCount) return fail(res, 409, "Sign in again.");
      } catch {
        return fail(res, 409, "Email unavailable.");
      }
    } else if (action !== "revoke") return fail(res, 400, "Unknown action.");
    if (action === "password" || action === "email") await studio.deleteMany({ owner, kind: "pass" });
    await actions.deleteMany({ owner, kind: { $in: ["reset", "verify", "passkey", "confirm-delete"] } });
    await sessions.deleteMany({ owner, _id: { $ne: token(req) } });
    res.json(true);
  });
  mountStudio(api, storage);
  if (available("Together")) mountRooms(api, storage);
  challenges(api, storage);
  api.post(["/results", "/imports"], express.json({ limit: "5mb" }), async (req, res) => {
    const imported = req.path.startsWith("/imports");
    const input = imported ? req.body : (req.body?.rows ?? req.body);
    const data = z
      .array(result)
      .check(z.minLength(1), z.maxLength(imported ? 50 : 1))
      .safeParse(input);
    if (!data.success) return fail(res, 400, "Invalid typing results.");
    const owner: string = res.locals.owner;
    const db = await storage.ready();
    const docs = [];
    for (const value of data.data) {
      const row = imported ? value : normalize(value);
      if (
        !row ||
        row.date > Date.now() + 300000 ||
        row.elapsed > 86400000 ||
        (!imported &&
          (row.elapsed < 1000 ||
            !validFormat(row.mode, row.detail) ||
            Math.abs(row.date - Date.now()) > 300000))
      )
        return fail(res, 400, "Inconsistent result or test format.");
      const flags = imported
        ? { ranked: false, review: false }
        : await grade(db, owner, row, req.body?.ticket, req.body?.timing);
      docs.push({
        ...row,
        ...flags,
        owner,
        source: imported ? "private" : "live",
        date: flags.ranked ? Date.now() : row.date,
      });
    }
    await db.results.bulkWrite(
      docs.map((doc) => ({
        updateOne: { filter: { owner, id: doc.id }, update: { $setOnInsert: doc }, upsert: true },
      })),
    );
    res.json({ saved: true, ranked: docs[0]?.ranked });
  });
  api.get("/results", async (req, res) => {
    const { results } = await storage.ready();
    const { mode, detail, before, view } = req.query;
    const filter: { owner: string; date?: { $lt: number }; mode?: Mode; detail?: string } = {
      owner: res.locals.owner,
    };
    if (view === "keys") {
      const after = Math.max(Date.now() - 90 * 86400000, Number(req.query.after) || 0);
      return res.json(
        await results
          .find({ owner: res.locals.owner, date: { $gte: after } }, { projection: { stats: 1, _id: 0 } })
          .sort({ date: -1 })
          .limit(30)
          .toArray(),
      );
    }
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
      .limit(view === "compare" ? 3 : view === "recent" ? 30 : 200)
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
    const { results, studio, actions } = await storage.ready();
    const owner = res.locals.owner;
    await Promise.all([
      results.deleteMany({ owner }),
      studio.deleteMany({ owner, kind: "share" }),
      actions.deleteMany({ owner, kind: "test" }),
    ]);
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
