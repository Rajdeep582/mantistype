import express, { type Router } from "express";
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { rate } from "../src/engine/metrics.ts";
import type { createStorage } from "./database.ts";
type Member = { name: string; position: number; finished?: number; phrase?: string };
export function mountRooms(api: Router, storage: ReturnType<typeof createStorage>) {
  api.use(["/rooms", "/daily"], express.json({ limit: "64kb" }));
  api.post("/daily", async (req, res) => {
    const { studio } = await storage.ready(),
      owner = res.locals.owner;
    const { challenge, elapsed, buckets } = req.body ?? {};
    const day = new Date().toISOString().slice(0, 10);
    if (
      challenge !== day ||
      !Number.isFinite(elapsed) ||
      elapsed < 12000 ||
      elapsed > 900000 ||
      !Array.isArray(buckets) ||
      buckets.length !== Math.ceil(elapsed / 1000) ||
      buckets.some(
        (b) =>
          !b ||
          !Number.isInteger(b.net) ||
          !Number.isInteger(b.raw) ||
          !Number.isInteger(b.errors) ||
          b.errors < 0 ||
          b.net > b.raw - b.errors ||
          b.raw > 35,
      )
    )
      return res.status(400).json({ error: "Invalid daily score." });
    const count = buckets.reduce((n, v) => n + v.net, 0);
    const speed = rate(count, elapsed);
    if (count < 1 || count > 600 || speed > 220)
      return res.status(400).json({ error: "Score outside practice limits." });
    await studio.updateOne(
      { _id: "daily:" + day + ":" + owner },
      {
        $setOnInsert: { owner, kind: "daily", day, expires: new Date(Date.now() + 172800000) },
        $max: { speed },
      },
      { upsert: true },
    );
    res.json(true);
  });
  api.get("/daily", async (_req, res) => {
    const { studio } = await storage.ready();
    const rows = await studio
      .aggregate([
        { $match: { kind: "daily", day: new Date().toISOString().slice(0, 10) } },
        { $sort: { speed: -1 } },
        { $limit: 100 },
        { $set: { player: { $toObjectId: "$owner" } } },
        { $lookup: { from: "users", localField: "player", foreignField: "_id", as: "user" } },
        { $unwind: "$user" },
        { $match: { "user.private": { $ne: true }, "user.banned": { $ne: true } } },
        { $project: { _id: 0, name: "$user.displayName", speed: 1 } },
      ])
      .toArray();
    res.json(rows);
  });
  api.post("/rooms/:code", async (req, res) => {
    const owner: string = res.locals.owner,
      { users, studio, results } = await storage.ready(),
      now = Date.now();
    const user = await users.findOne({ _id: new ObjectId(owner), banned: { $ne: true } });
    if (!user) return res.status(403).json({ error: "Account unavailable." });
    const { action, text, school, phrase, position, match } = req.body ?? {};
    const member: Member = { name: user.displayName, position: 0 };
    let code = String(req.params.code);
    let room: (import("mongodb").Document & {_id:string}) | null = null;
    if (action === "new") {
      const options = req.body?.rules;
      const rules =
        school && options
          ? {
              seconds: Math.min(3600, Math.max(0, Number(options.seconds) || 0)),
              extra: Math.min(100, Math.max(0, Number(options.extra) || 0)),
              zoom: Math.min(160, Math.max(100, Number(options.zoom) || 100)),
              noTimer: !options.seconds,
            }
          : undefined;
      let tier = -1;
      if (match && !school) {
        const best = await results
          .find({ owner, ranked: true, elapsed: { $gte: 15000 } })
          .sort({ wpm: -1 })
          .limit(1)
          .next();
        tier = Math.floor((best?.wpm ?? 0) / 30);
        room = await studio.findOne({
          kind: "room",
          tier,
          start: 0,
          expires: { $gt: new Date(now) },
          count: { $lt: 8 },
        });
      }
      if (!room) {
        if (typeof text !== "string" || !text.trim() || text.length > 6000)
          return res.status(400).json({ error: "Choose a shorter passage." });
        code = randomBytes(8).toString("hex");
        room = {
          _id: "room:" + code,
          owner,
          kind: "room",
          text,
          rules,
          school: !!school,
          start: 0,
          tier,
          count: 1,
          members: { [owner]: member },
          expires: new Date(now + (school ? 30 * 86400000 : 3600000)),
        };
        await studio.insertOne(room);
      } else code = room._id.slice(5);
    }
    const _id = "room:" + code;
    const filter = { _id, kind: "room", expires: { $gt: new Date(now) } };
    room ??= await studio.findOne(filter);
    if (!room) return res.status(404).json({ error: "Room unavailable." });
    const path = "members." + owner;
    const teacher = room.owner === owner;
    if (!room.members[owner] && ["join", "new"].includes(action)) {
      room = await studio.findOneAndUpdate(
        { ...filter, start: 0, count: { $lt: room.school ? 60 : 8 }, [path]: { $exists: false } },
        { $set: { [path]: member }, $inc: { count: 1 } },
        { returnDocument: "after" },
      );
    }
    if (!room?.members[owner]) return res.status(403).json({ error: "Join an open room with its code." });
    if (action === "start" && teacher && !room.school && room.count >= 2 && !room.start)
      await studio.updateOne({ ...filter, start: 0 }, { $set: { start: now + 5000 } });
    if (action === "reset" && teacher) {
      const reset: Record<string, number> = { start: 0 };
      for (const id of Object.keys(room.members)) {
        reset["members." + id + ".position"] = 0;
        reset["members." + id + ".finished"] = 0;
      }
      await studio.updateOne(filter, { $set: reset });
    }
    if (action === "say" && ["Ready", "Good luck", "Nice run", "Again?"].includes(phrase))
      await studio.updateOne(filter, { $set: { [path + ".phrase"]: phrase } });
    if (
      (action === "progress" || action === "finish") &&
      Number.isInteger(position) &&
      position >= 0 &&
      position <= room.text.length &&
      (room.school || (room.start && room.start <= now))
    ) {
      await studio.updateOne(filter, {
        $set: {
          [path + ".position"]: position,
          ...(action === "finish"
            ? {
                [path + ".finished"]: now,
                [path + ".accuracy"]: Math.min(100, Math.max(0, Number(req.body.accuracy) || 0)),
              }
            : {}),
        },
      });
    }
    const fresh = await studio.findOne(filter);
    if (!fresh) return res.status(404).json({ error: "Room expired." });
    const members = Object.values(
      fresh.school && !teacher ? { me: fresh.members[owner] } : fresh.members,
    ) as Member[];
    const line = members
      .map((v) => v.name + " " + Math.round((100 * v.position) / fresh.text.length) + "%")
      .join(" · ");
    res.json({
      line,
      code,
      teacher,
      rules: fresh.rules,
      members,
      school: fresh.school,
      start: fresh.start,
      now,
      text: fresh.text,
      tier: fresh.tier,
    });
  });
}
