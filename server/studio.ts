import { isDeepStrictEqual } from "node:util";
import { validJournal } from "../src/learn/journal.ts";
import { available } from "../src/learn/availability.ts";
import express, { type Router } from "express";
import { ObjectId } from "mongodb";
import { randomUUID } from "node:crypto";
import type { createStorage } from "./database.ts";
import { schema } from "../src/settings.ts";
type Storage = ReturnType<typeof createStorage>;
const keys = ["progress", "settings", "library"];
export function publicScores(api: Router, storage: Storage) {
  api.get("/shared/:id", async (req, res) => {
    const { studio, users, results } = await storage.ready();
    const share = await studio.findOne({
      _id: "share:" + String(req.params.id),
      kind: "share",
    });
    if (share) {
      const player = await users.findOne(
        {
          _id: new ObjectId(share.owner),
          private: { $ne: true },
          banned: { $ne: true },
        },
        { projection: { displayName: 1 } },
      );
      const row = await results.findOne(
        { owner: share.owner, id: share.result, ranked: true },
        {
          projection: {
            _id: 0,
            wpm: 1,
            raw: 1,
            accuracy: 1,
            consistency: 1,
            date: 1,
            elapsed: 1,
            mode: 1,
            detail: 1,
          },
        },
      );
      if (player && row) return res.json({ ...row, displayName: player.displayName });
    }
    res.status(404).json({ error: "This score is private or no longer available." });
  });
}
export function mountStudio(api: Router, storage: Storage) {
  api.get("/following", async (_req, res) => {
    const user = await (await storage.ready()).users.findOne(
      { _id: new ObjectId(res.locals.owner) },
      { projection: { following: 1, _id: 0 } },
    );
    res.json({ following: user?.following ?? [] });
  });
  api.get("/account", async (_req, res) => {
    const { users, sessions, results, studio } = await storage.ready(),
      owner = res.locals.owner;
    const user = await users.findOne(
      { _id: new ObjectId(owner) },
      {
        projection: {
          _id: 0,
          email: 1,
          verified: 1,
          private: 1,
          handle: 1,
          bio: 1,
          country: 1,
          avatar: 1,
          createdAt: 1,
          following: 1,
        },
      },
    );
    const devices = await sessions
      .find(
        { owner, expires: { $gt: new Date() } },
        { projection: { _id: 0, created: 1, device: 1, expires: 1 } },
      )
      .toArray();
    const best = await results
      .find({ owner, ranked: true, elapsed: { $gte: 30000 } }, { projection: { wpm: 1 } })
      .sort({ wpm: -1 })
      .limit(1)
      .next();
    res.json({
      ...user,
      admin: !!process.env.MANTIS_ADMIN_ID && process.env.MANTIS_ADMIN_ID === owner,
      devices,
      keys: await studio.find({ owner, kind: "pass" }, { projection: { _id: 1, created: 1 } }).toArray(),
      best: best?.wpm ?? 0,
    });
  });
  api.post("/report", express.json({ limit: "1kb" }), async (req, res) => {
    const { studio } = await storage.ready(),
      owner = res.locals.owner,
      player = req.body?.id;
    if (typeof player !== "string" || !/^[a-f0-9]{24}$/.test(player) || owner === player)
      return res.status(400).json({ error: "Invalid player." });
    await studio.updateOne(
      { _id: "flag:" + owner + ":" + player },
      {
        $set: {
          kind: "flag",
          owner,
          player,
          expires: new Date(Date.now() + 30 * 86400000),
        },
      },
      { upsert: true },
    );
    res.json(true);
  });
  api.post("/contribute", express.json({ limit: "6kb" }), async (req, res) => {
    const note = req.body?.note;
    if (typeof note !== "string" || note.trim().length < 8 || note.length > 1200)
      return res.status(400).json({ error: "Add the excerpt ID or a passage and its source." });
    const { studio } = await storage.ready();
    await studio.insertOne({
      _id: randomUUID(),
      owner: res.locals.owner,
      note,
      kind: "contribution",
      expires: new Date(Date.now() + 30 * 86400000),
    });
    res.json(true);
  });
  api.use("/moderation", (_req, res, next) => {
    if (process.env.MANTIS_ADMIN_ID !== res.locals.owner)
      return res.status(403).json({ error: "Administrator access required." });
    next();
  });
  api.get("/moderation", async (_req, res) => {
    const { studio, results } = await storage.ready();
    const [flags, review] = await Promise.all([
      studio
        .aggregate([
          { $match: { kind: "flag" } },
          { $group: { _id: "$player", reports: { $sum: 1 } } },
          { $limit: 100 },
        ])
        .toArray(),
      results
        .find(
          { review: true },
          {
            projection: { owner: 1, id: 1, wpm: 1, mode: 1, detail: 1, _id: 0 },
          },
        )
        .limit(50)
        .toArray(),
    ]);
    const notes = await studio
      .find({ kind: "contribution" }, { projection: { note: 1 } })
      .limit(50)
      .toArray();
    res.json({ flags, review, notes });
  });
  api.post("/moderation", express.json({ limit: "1kb" }), async (req, res) => {
    const { studio, users, results } = await storage.ready(),
      { player, action, id } = req.body ?? {};
    if (typeof player !== "string" || !/^[a-f0-9]{24}$/.test(player))
      return res.status(400).json({ error: "Invalid player." });
    if (action === "close") await studio.deleteOne({ _id: String(id), kind: "contribution" });
    if (action === "hide" || action === "restore")
      await users.updateOne({ _id: new ObjectId(player) }, { $set: { banned: action === "hide" } });
    if (action === "approve" || action === "reject")
      await results.updateOne(
        { owner: player, id: String(id), review: true, source: "live" },
        { $set: { ranked: action === "approve", review: false } },
      );
    if (action === "hide" || action === "dismiss") await studio.deleteMany({ kind: "flag", player });
    res.json(true);
  });
  api.post("/identity", express.json({ limit: "4kb" }), async (req, res) => {
    const { handle, bio, country, avatar, hidden } = req.body ?? {};
    if (
      typeof handle !== "string" ||
      (handle !== "" && !/^[a-z0-9_-]{3,22}$/.test(handle)) ||
      typeof bio !== "string" ||
      bio.length > 180 ||
      typeof country !== "string" ||
      country.length > 40 ||
      typeof avatar !== "string" ||
      avatar.length > 8 ||
      typeof hidden !== "boolean"
    )
      return res.status(400).json({ error: "Use a unique 3–22 character lowercase handle." });
    const { users } = await storage.ready();
    try {
      await users.updateOne(
        { _id: new ObjectId(res.locals.owner) },
        {
          $set: {
            ...(handle ? { handle } : {}),
            bio,
            country,
            avatar,
            private: hidden,
          },
          ...(!handle ? { $unset: { handle: 1 } } : {}),
        },
      );
      res.json(true);
    } catch {
      res.status(409).json({ error: "That handle is unavailable." });
    }
  });
  api.post("/follow", express.json({ limit: "1kb" }), async (req, res) => {
    const id = req.body?.id;
    if (
      typeof req.body?.follow !== "boolean" ||
      typeof id !== "string" ||
      !/^[a-f0-9]{24}$/.test(id) ||
      id === res.locals.owner
    )
      return res.status(400).json({ error: "Invalid player." });
    const { users } = await storage.ready();
    if (req.body.follow) {
      const player = await users.findOne(
        {
          _id: new ObjectId(id),
          private: { $ne: true },
          banned: { $ne: true },
        },
        { projection: { _id: 1 } },
      );
      if (!player) return res.status(404).json({ error: "Player is unavailable." });
      const saved = await users.updateOne(
        {
          _id: new ObjectId(res.locals.owner),
          $or: [{ "following.199": { $exists: false } }, { following: id }],
        },
        { $addToSet: { following: id } },
      );
      if (!saved.matchedCount)
        return res.status(409).json({ error: "Following limit reached (200 players)." });
    } else await users.updateOne({ _id: new ObjectId(res.locals.owner) }, { $pull: { following: id } });
    res.json(true);
  });
  if (!available("Library")) {
    api.use("/vault/library", (_req, res) => res.status(404).json({ error: "Library is coming soon." }));
  }
  api.get("/vault/:key", async (req, res) => {
    const { studio } = await storage.ready();
    res.json(
      (
        await studio.findOne({
          _id: res.locals.owner + ":" + String(req.params.key),
          kind: "vault",
          owner: res.locals.owner,
        })
      )?.value ?? null,
    );
  });
  api.post("/vault/:key", express.json({ limit: "1mb" }), async (req, res) => {
    const key = String(req.params.key),
      { value } = req.body ?? {},
      owner = res.locals.owner;
    if (
      !keys.includes(key) ||
      !value ||
      typeof value !== "object" ||
      (key === "progress" && !validJournal(value)) ||
      (key === "library" &&
        (!Array.isArray(value) ||
          value.some(
            (v) => !v || !["folder", "text", "name", "tags"].every((k) => typeof v[k] === "string"),
          ))) ||
      (key === "settings" && !schema.safeParse(value).success)
    )
      return res.status(400).json({ error: "Invalid backup." });
    const { studio } = await storage.ready();
    try {
      await studio.updateOne(
        {
          _id: owner + ":" + key,
          ...(key === "progress" ? { "value.updated": { $lt: value.updated } } : {}),
        },
        { $set: { owner, value, kind: "vault" } },
        { upsert: true },
      );
    } catch (e) {
      if (key === "progress" && (e as { code?: number }).code === 11000) {
        const current = await studio.findOne({
          _id: owner + ":" + key,
          owner,
          kind: "vault",
        });
        if (isDeepStrictEqual(current?.value, value)) return res.json(true);
        return res.status(409).json({
          error: "Progress conflicts with a saved copy. Reopen Learn to review your local progress.",
        });
      }
      throw e;
    }
    res.json(true);
  });
  api.post("/share", express.json({ limit: "1kb" }), async (req, res) => {
    const { studio, results, users } = await storage.ready(),
      owner = res.locals.owner;
    const row = await results.findOne({
      owner,
      id: String(req.body?.id),
      ranked: true,
    });
    if (
      !row ||
      !(await users.findOne({
        _id: new ObjectId(owner),
        private: { $ne: true },
        banned: { $ne: true },
      }))
    )
      return res.status(400).json({
        error: "Only eligible scores on visible accounts can be shared.",
      });
    const id = randomUUID();
    const entry = await studio.findOneAndUpdate(
      { owner, kind: "share", result: row.id },
      { $setOnInsert: { _id: "share:" + id } },
      { upsert: true, returnDocument: "after" },
    );
    res.json({ url: "/r/" + entry!._id.slice(6) });
  });
  api.delete("/shares", async (_req, res) => {
    await (await storage.ready()).studio.deleteMany({ owner: res.locals.owner, kind: "share" });
    res.json(true);
  });
  api.post("/results/:id", express.json({ limit: "4kb" }), async (req, res) => {
    const { results } = await storage.ready();
    const updated = await results.updateOne(
      { owner: res.locals.owner, id: String(req.params.id) },
      {
        $set: {
          tags: String(req.body?.tags ?? "").slice(0, 100),
          note: String(req.body?.note ?? "").slice(0, 500),
        },
      },
    );
    if (!updated.matchedCount) return res.status(404).json({ error: "Result no longer available." });
    res.json(true);
  });
  api.delete("/results/:id", async (req, res) => {
    const { results, studio } = await storage.ready(),
      owner = res.locals.owner,
      id = String(req.params.id);
    await results.deleteOne({ owner, id });
    await studio.deleteMany({ owner, kind: "share", result: id });
    res.json(true);
  });
  api.get("/benchmark", async (req, res) => {
    const { results } = await storage.ready();
    const mode = String(req.query.mode) as import("../src/settings.ts").Mode,
      detail = String(req.query.detail),
      owner = res.locals.owner;
    const filter = { mode, detail, ranked: true };
    const score = Number(req.query.score);
    const [eligible, prior, total, lower] = await Promise.all([
      results.findOne({ ...filter, owner, id: String(req.query.id) }, { projection: { _id: 1 } }),
      results
        .find({
          ...filter,
          owner,
          id: { $ne: String(req.query.id) },
          date: { $lt: Number(req.query.date) },
        })
        .sort({ wpm: -1 })
        .limit(1)
        .next(),
      results.countDocuments(filter),
      results.countDocuments({ ...filter, wpm: { $lt: score } }),
    ]);
    res.json({
      eligible: !!eligible,
      prior: prior?.wpm,
      total,
      percentile: total >= 10 ? Math.round((lower / total) * 100) : null,
    });
  });
  api.get("/ghost", async (req, res) => {
    const { results } = await storage.ready();
    const mode = String(req.query.mode) as import("../src/settings.ts").Mode,
      detail = String(req.query.detail);
    const row = await results
      .aggregate([
        { $match: { mode, detail, ranked: true } },
        { $sort: { wpm: -1 } },
        { $limit: 50 },
        { $set: { id: { $toObjectId: "$owner" } } },
        {
          $lookup: {
            from: "users",
            localField: "id",
            foreignField: "_id",
            as: "person",
          },
        },
        { $unwind: "$person" },
        {
          $match: {
            "person.private": { $ne: true },
            "person.banned": { $ne: true },
          },
        },
        { $limit: 1 },
        { $project: { buckets: 1 } },
      ])
      .next();
    res.json(row?.buckets.map((v: { net: number }) => v.net) ?? []);
  });
  api.get("/history", async (req, res) => {
    const { results } = await storage.ready(),
      owner = res.locals.owner;
    const { before, id, after, limit } = req.query;
    const size = Math.min(200, Math.max(1, Math.floor(Number(limit) || 50)));
    const date = before === undefined ? 8640000000000000 : Number(before);
    if (!Number.isFinite(date)) return res.status(400).json({ error: "Invalid history cursor." });
    const rows = await results
      .find(
        {
          owner,
          date: { $gte: Number(after) || 0 },
          $or: [{ date: { $lt: date } }, { date, id: { $lt: String(id ?? "~") } }],
        },
        {
          projection:
            req.query.full === "1"
              ? { owner: 0, _id: 0 }
              : { owner: 0, _id: 0, stats: 0, buckets: 0, recall: 0 },
        },
      )
      .sort({ date: -1, id: -1 })
      .limit(size);
    const page = [];
    let bytes = 0;
    for await (const row of rows) {
      const length = Buffer.byteLength(JSON.stringify(row));
      if (page.length && bytes + length > 4500000) break;
      page.push(row);
      bytes += length;
    }
    res.json(page);
  });
}
