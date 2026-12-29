import { randomUUID, randomInt } from "node:crypto";
import express, { type Router } from "express";
import { schema, type Settings } from "../src/settings.ts";
import { detail } from "../src/engine/format.ts";
import { corpus } from "../src/engine/corpus.ts";
import { accuracy, consistency, rate } from "../src/engine/metrics.ts";
import type { createStorage } from "./database.ts";
import { Session } from "../src/engine/session.ts";
import { processJob, type Result } from "../src/history/analyze.ts";
type Storage = ReturnType<typeof createStorage>;
type DB = Awaited<ReturnType<Storage["ready"]>>;
export function challenges(router: Router, storage: Storage) {
  router.post("/prompts", async (_req, res) => {
    const { actions } = await storage.ready();
    const owner = res.locals.owner;
    const active = await actions.countDocuments(
      { owner, kind: "prompt", expires: { $gt: new Date() } },
      { limit: 8 },
    );
    if (active >= 8) return res.json([]);
    const batch = Array.from({ length: Math.min(4, 8 - active) }, () => ({
      _id: randomUUID(),
      kind: "prompt",
      owner,
      seed: randomInt(2 ** 32),
      expires: new Date(Date.now() + 300000),
    }));
    await actions.insertMany(batch);
    res.json(batch.map(({ _id, seed, expires }) => ({ id: _id, seed, expires: expires.getTime() })));
  });
  router.post("/start", express.json({ limit: "12kb" }), async (req, res) => {
    const p = schema.safeParse(req.body?.settings);
    const seed = req.body?.seed;
    if (!p.success || !Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32 || p.data.mode === "Custom")
      return res.status(400).json({ error: "Invalid format." });
    const now = Date.now(),
      _id = randomUUID();
    const { actions, results } = await storage.ready();
    const issued = await actions.findOneAndDelete({
      _id: String(req.body.prompt),
      owner: res.locals.owner,
      kind: "prompt",
      seed,
      expires: { $gt: new Date() },
    });
    if (!issued) return res.status(400).json({ error: "A fresh prompt is required." });
    const previous = typeof req.body.previous === "string" ? req.body.previous.slice(0, 8000) : "";
    const adaptive =
      p.data.mode === "Adaptive"
        ? processJob({
            settings: p.data,
            seed,
            rows: await results
              .find({ owner: res.locals.owner }, { projection: { stats: 1, recall: 1 } })
              .sort({ date: -1 })
              .limit(30)
              .toArray(),
          })
        : undefined;
    await actions.insertOne({
      adaptive,
      _id,
      previous,
      kind: "test",
      owner: res.locals.owner,
      now,
      expires: new Date(now + 3900000),
      seed,
      settings: { ...p.data, displayName: "" },
    });
    res.json({ id: _id });
  });
}
export function normalize(row: Result) {
  const { elapsed, buckets } = row;
  if (elapsed > 86400000 || buckets.length !== Math.max(1, Math.ceil(elapsed / 1000))) return;
  let errors = 0,
    total = 0,
    net = 0;
  for (const b of buckets) {
    if (b.net === undefined || b.raw > 100) return;
    errors += b.errors;
    total += b.raw;
    net += b.net;
    if (net < 0 || net > total - errors) return;
  }
  if (!total || errors !== row.errors) return;
  const singles = row.stats.filter((s) => [...s.name].length === 1);
  if (
    singles.reduce((n, s) => n + s.hits, 0) !== total ||
    singles.reduce((n, s) => n + s.errors, 0) !== errors
  )
    return;
  const calc = {
    wpm: rate(net, elapsed),
    raw: rate(total, elapsed),
    accuracy: accuracy(total, errors),
    consistency: consistency(buckets.slice(0, Math.max(1, Math.floor(elapsed / 1000))).map((b) => b.raw)),
  };
  for (const k of Object.keys(calc) as (keyof typeof calc)[]) if (Math.abs(calc[k] - row[k]) > 0.5) return;
  return { ...row, ...calc };
}
// No characters typed by the user are transmitted. Check the schedule against every submitted bucket.
export async function grade(db: DB, owner: string, row: Result, id: unknown, timing: unknown) {
  const personal = { ranked: false, review: false };
  if (
    typeof id !== "string" ||
    !Array.isArray(timing) ||
    timing.length > 60000 ||
    row.elapsed < 1000 ||
    row.mode === "Custom"
  )
    return personal;
  const now = Date.now();
  const ticket = await db.actions.findOneAndDelete({
    _id: id,
    kind: "test",
    owner,
    expires: { $gt: new Date() },
  });
  if (!ticket) return personal;
  const s = ticket.settings as Settings;
  if (
    (s.mix !== "Off" && (s.mode === "Time" || s.mode === "Zen")) ||
    s.mode !== row.mode ||
    detail(s) !== row.detail ||
    Math.abs(now - ticket.now - row.elapsed) > Math.min(8000, 3500 + row.elapsed * 0.05)
  )
    return personal;
  if (s.mode === "Time" && row.elapsed !== s.duration * 1000) return personal;
  const text = s.mode === "Adaptive" ? ticket.adaptive : corpus(s, ticket.seed, "", [], ticket.previous);
  if (typeof text !== "string" || !text) return personal;
  let batch = 0;
  const endless = s.mode === "Time" || s.mode === "Zen";
  const replay = new Session(
    text,
    s.mode === "Time" ? row.elapsed : 0,
    s.mode === "Zen",
    s.strict,
    endless ? () => corpus(s, (ticket.seed + ++batch * 2654435761) >>> 0) : undefined,
  );
  replay.difficulty = replay.zen ? "Normal" : s.difficulty;
  replay.lockWord = s.lockWord;
  const hits = new Map(row.stats.map((st) => [st.name, { ...st }]));
  if (hits.size !== row.stats.length) return personal;
  const bins = row.buckets.map(() => ({ raw: 0, errors: 0, net: 0 }));
  let prev = 0,
    sum = 0,
    sq = 0,
    released = 0;
  for (const entry of timing) {
    if (!Array.isArray(entry) || (entry.length !== 5 && entry.length !== 6) || !entry.every(Number.isInteger))
      return personal;
    const [ms, hold, pos, error, erase, boundary = 0] = entry as [
      number,
      number,
      number,
      number,
      number,
      number?,
    ];
    if (
      ms < prev ||
      ms > row.elapsed ||
      pos < 0 ||
      pos > replay.index ||
      replay.finished ||
      (!replay.strokes.length && ms !== 0) ||
      boundary < 0 ||
      boundary > 2 ||
      (!error && boundary !== 0) ||
      hold < -1 ||
      hold > row.elapsed - ms + 1 ||
      (error !== 0 && error !== 1) ||
      erase < -1 ||
      erase > row.elapsed
    )
      return personal;
    while (replay.index > pos) replay.erase(false, ms);
    if (replay.index !== pos || !replay.next) return personal;
    const stat = hits.get(replay.next);
    if (!stat || --stat.hits < 0 || (error && --stat.errors < 0)) return personal;
    // Only boundary categories are needed. A sentinel stands in for all other wrong keys.
    const actual = error ? (boundary === 1 ? " " : boundary === 2 ? "\n" : "\0") : replay.next;
    const length = replay.strokes.length;
    if (+replay.type(actual, "", ms) !== error || replay.failed || replay.strokes.length === length)
      return personal;
    if (hold >= 0) released++;
    const dt = ms - prev;
    prev = ms;
    sum += dt;
    sq += dt * dt;
    const bin = bins[Math.min(bins.length - 1, Math.floor(ms / 1000))]!;
    bin.raw++;
    bin.errors += error;
    bin.net += 1 - error;
    if (erase >= 0) {
      if (erase < ms || error) return personal;
      bins[Math.min(bins.length - 1, Math.floor(erase / 1000))]!.net--;
    }
  }
  if (!endless && !replay.finished) return personal;
  // A timed run can end immediately after corrections.
  const net = bins.reduce((n, b) => n + b.net, 0);
  while (!replay.finished && replay.index && replay.correct > net) replay.erase(false, row.elapsed);
  if (replay.correct !== net) return personal;
  for (const [i, stroke] of replay.strokes.entries()) {
    if (stroke.wrong) continue;
    const erased = timing[i][4];
    if (
      erased >= 0 !== (stroke.erasedAt !== undefined) ||
      (stroke.erasedAt !== undefined && erased > stroke.erasedAt)
    )
      return personal;
  }
  if (
    bins.some(
      (b, i) =>
        b.raw !== row.buckets[i]!.raw || b.errors !== row.buckets[i]!.errors || b.net !== row.buckets[i]!.net,
    )
  )
    return personal;
  const n = timing.length - 1;
  const review =
    row.wpm > 220 ||
    row.raw > 300 ||
    bins.some((b) => b.raw > 38) ||
    (row.wpm >= 100 && (released < timing.length * 0.4 || n < 8 || sq / n - (sum / n) ** 2 < 9));
  return { ranked: !review && row.wpm > 0, review };
}
