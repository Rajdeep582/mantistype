import type { Router } from "express";
import { ObjectId } from "mongodb";
import { modes, layouts, limits } from "../src/settings.ts";
import { pageSize, periods, type FormatRecord } from "../src/history/leaderboard.ts";
import type { createStorage } from "./database.ts";

// Backups can contain arbitrary detail strings. Only publish recognized test labels.
const rules = "(?: · (?:Strict|Correct words|Expert|Master))?";
const words =
  "(?: · English [12]k)?(?: · punctuation)?(?: · numbers)?(?: · symbols)?(?: · (?:Title case|Mixed case))?";
const formats: Record<(typeof modes)[number], string> = {
  Time: "[0-9]{1,4}s" + words + rules,
  Words: "[0-9]{1,4} words" + words + rules,
  Adaptive: "[0-9]{1,4} words" + words + rules,
  Zen: "Guided" + words,
  Quotes: "(?:Short|Medium|Long)" + rules,
  Code: "(?:C|C\\+\\+|Java|Python|JavaScript|TypeScript|Rust|Bash)" + rules,
  Custom: "(?:Strict|Correct words|Expert|Master)?",
  Drills:
    "(?:(?:Home row|Top row|Bottom row) · [0-9]{1,4} groups · (?:" +
    layouts.join("|") +
    ")|(?:Shift|Digits|Symbols) · [0-9]{1,4} groups)" +
    rules,
};
const known = modes.map((mode) => ({ mode, detail: new RegExp("^" + formats[mode] + "$") }));
export function validFormat(mode: (typeof modes)[number], detail: string) {
  if (!known.find((v) => v.mode === mode)?.detail.test(detail)) return false;
  if (!["Time", "Words", "Adaptive", "Drills"].includes(mode)) return true;
  const digits = detail.match(/\d+/)?.[0] ?? "";
  const [lo, hi] = mode === "Time" ? limits.duration : limits.count;
  return !digits.startsWith("0") && Number(digits) >= lo && Number(digits) <= hi;
}
const eligible = { ranked: true, $or: known };

const best = {
  mode: "$mode",
  detail: "$detail",
  wpm: "$wpm",
  accuracy: "$accuracy",
  raw: "$raw",
  consistency: "$consistency",
  date: "$date",
  elapsed: "$elapsed",
};
const order = { wpm: -1, accuracy: -1, consistency: -1, date: 1, _id: 1 };
const highest = { $top: { sortBy: order, output: best } };
type Store = ReturnType<typeof createStorage>;
type Owner = (req: import("express").Request) => Promise<string | undefined>;
export function mountLeaderboard(api: Router, storage: Store, owner: Owner) {
  api.get("/leaderboard", async (req, res) => {
    const { mode = "", format, period = "All time", q = "", page = "1" } = req.query;
    if (
      typeof mode !== "string" ||
      ![...modes, ""].includes(mode) ||
      !periods.some((p) => p === period) ||
      typeof q !== "string" ||
      q.length > 64 ||
      q.includes("\0") ||
      typeof page !== "string" ||
      !/^[1-9]\d{0,6}$/.test(page) ||
      (format !== undefined && (!mode || typeof format !== "string" || format.length > 120))
    ) {
      return res.status(400).json({ error: "Invalid leaderboard filters." });
    }
    const { users, results } = await storage.ready();
    const now = Date.now();
    const from =
      period === "Today"
        ? Math.floor(now / 86400000) * 86400000
        : period === "This season"
          ? Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1)
          : period === "Last 7 days"
            ? now - 7 * 86400000
            : 0;
    const filter = {
      ...eligible,
      date: { $gte: from, $lte: now },
      ...(mode ? { mode } : {}),
      ...(format !== undefined ? { detail: format } : {}),
    };
    const self = await owner(req);
    const following =
      req.query.friends === "1" && self
        ? ((await users.findOne({ _id: new ObjectId(self) }, { projection: { following: 1 } }))?.following ??
          [])
        : null;
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = {
      ...(req.query.all === "1" ? {} : { best: { $ne: null } }),
      ...(following ? { id: { $in: [self, ...following] } } : {}),
      ...(escaped ? { displayName: { $regex: escaped, $options: "i" } } : {}),
    };
    // Rank globally, then search and paginate. Never cache a private or deleted player.
    const [board, formats] = await Promise.all([
      users
        .aggregate(
          [
            { $match: { private: { $ne: true }, banned: { $ne: true } } },
            { $project: { id: { $toString: "$_id" }, displayName: 1, verified: 1, _id: 0 } },
            {
              $lookup: {
                from: "results",
                localField: "id",
                foreignField: "owner",
                pipeline: [{ $match: filter }, { $group: { _id: null, best: highest, tests: { $sum: 1 } } }],
                as: "scores",
              },
            },
            { $set: { tests: { $ifNull: [{ $first: "$scores.tests" }, 0] } } },
            { $set: { best: { $cond: [{ $gte: ["$tests", 3] }, { $first: "$scores.best" }, null] } } },
            {
              $set: {
                score: { speed: "$best.wpm", accuracy: "$best.accuracy", consistency: "$best.consistency" },
              },
            },
            { $setWindowFields: { sortBy: { score: -1 }, output: { place: { $rank: {} } } } },
            { $set: { rank: { $cond: ["$best", "$place", null] } } },
            { $unset: ["score", "scores", "place"] },
            {
              $facet: {
                players: [
                  { $match: match },
                  {
                    $sort: {
                      "best.wpm": -1,
                      "best.accuracy": -1,
                      "best.consistency": -1,
                      displayName: 1,
                      id: 1,
                    },
                  },
                  { $skip: (Number(page) - 1) * pageSize },
                  { $limit: pageSize },
                ],
                matches: [{ $match: match }, { $count: "n" }],
                me: [{ $match: { id: self ?? "" } }],
                totals: [
                  ...(following ? [{ $match: { id: { $in: [self, ...following] } } }] : []),
                  { $group: { _id: null, total: { $sum: 1 }, ranked: { $sum: { $cond: ["$best", 1, 0] } } } },
                ],
              },
            },
          ],
          { maxTimeMS: 8000, allowDiskUse: true },
        )
        .next(),
      mode ? results.distinct("detail", { ...eligible, mode: mode as (typeof modes)[number] }) : [],
    ]);
    res.json({
      players: board?.players ?? [],
      me: board?.me[0] ?? null,
      total: board?.totals[0]?.total ?? 0,
      ranked: board?.totals[0]?.ranked ?? 0,
      matches: board?.matches[0]?.n ?? 0,
      formats: formats.sort(),
    });
  });
  api.get("/players/:id", async (req, res) => {
    const id = String(req.params.id);
    if (!/^[a-z0-9_-]{3,24}$/.test(id)) return res.status(400).json({ error: "Invalid player." });
    const { users, results } = await storage.ready();
    const user = await users.findOne(
      {
        ...(/^[a-f0-9]{24}$/.test(id) ? { _id: new ObjectId(id) } : { handle: id }),
        private: { $ne: true },
        banned: { $ne: true },
      },
      { projection: { displayName: 1, verified: 1, handle: 1, avatar: 1, bio: 1, country: 1, createdAt: 1 } },
    );
    if (!user) return res.status(404).json({ error: "Player not found." });
    const records = await results
      .aggregate<FormatRecord>(
        [
          { $match: { ...eligible, owner: user._id.toHexString(), date: { $lte: Date.now() } } },
          {
            $group: {
              _id: { mode: "$mode", detail: "$detail" },
              tests: { $sum: 1 },
              time: { $sum: "$elapsed" },
              best: highest,
              avg: { $avg: "$wpm" },
              low: { $min: "$wpm" },
              accuracy: { $avg: "$accuracy" },
              raw: { $avg: "$raw" },
              consistency: { $avg: "$consistency" },
              errors: { $sum: "$errors" },
              backspaces: { $sum: "$backspaces" },
            },
          },
          { $set: { mode: "$_id.mode", detail: "$_id.detail" } },
          { $unset: "_id" },
        ],
        { maxTimeMS: 8000 },
      )
      .toArray();
    res.json({ ...user, id: user._id.toHexString(), records });
  });
}
