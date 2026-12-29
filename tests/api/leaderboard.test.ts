import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { expect, it } from "vitest";
import { createNetlifyApi } from "../../server/netlify";
import { analyze } from "../../src/history/analyze";
import { detail } from "../../src/components/Toolbar";
import { defaults, languages, layouts, modes, type Mode } from "../../src/settings";

it("ranks once per account, filters before scoring and publishes only aggregate format records", async () => {
  const db = await MongoMemoryServer.create();
  const origin = "https://practice.netlify.app";
  const service = createNetlifyApi(db.getUri(), origin);
  const get = (path: string) =>
    service.handler(new Request(origin + "/api/" + path, { headers: { origin, "X-Mantistype": "1" } }), {
      ip: "192.0.2.1",
      requestId: randomUUID(),
    } as Parameters<typeof service.handler>[1]);
  try {
    const { users, results } = await service.storage.ready();
    expect(await (await get("leaderboard?period=Today")).json()).toMatchObject({
      players: [],
      me: null,
      total: 0,
      ranked: 0,
      matches: 0,
    });
    const inserted = await users.insertMany(
      Array.from({ length: 28 }, (_, i) => ({
        displayName: i === 0 ? "Mira [1]" : "Player " + i,
        email: i + "@example.test",
        goal: 90,
        createdAt: new Date(),
        salt: "salt",
        passwordHash: "hash",
      })),
    );
    const id = (n: number) => String(inserted.insertedIds[n]);
    const score = (i: number, wpm: number, mode: Mode = "Time", detail = "30s") => ({
      ...analyze({ strokes: [], correct: 0, elapsed: 30000, mode, detail, backspaces: 3 }),
      owner: id(i),ranked:true,
      wpm,
      raw: wpm + 2,
      accuracy: 98,
      consistency: 86,
      errors: 2,
    });
    await results.insertMany([
      score(0, 60), score(0,75),
      score(1,53),score(1,67),
      ...Array.from({length:2},()=>({...score(2,100),date:Date.now()-9*86400000})),
      score(0, 90),
      { ...score(1, 90), accuracy: 99 },
      { ...score(2, 120), date: Date.now() - 9 * 86400000 },
      score(0, 100, "Words", "25 words"),
      score(0, 75, "Code", "C++"),
      score(0, 80, "Time", "30s · Expert"),
      score(0, 80, "Drills", "Home row · 25 groups · QWERTY"),
      score(0, 40, "Adaptive", "10 words"),
      score(0, 65, "Quotes", "Short"),
      score(0, 50, "Zen", "Guided"),
      score(0, 77, "Custom", ""),
      score(0, 200, "Custom", "private passage"),
      score(0, 300, "Zen", ""),
    ]);
    const path = "leaderboard?mode=Time&format=30s&all=1";
    const response = await get(path);
    expect(response.status).toBe(200);
    const board = await response.json();
    expect(board).toMatchObject({
      total: 28,
      ranked: 3,
      matches: 28,
      me: null,
      formats: ["30s", "30s · Expert"],
    });
    expect(board.players).toHaveLength(25);
    expect(board.players.slice(0, 4).map((r: { rank: number | null }) => r.rank)).toEqual([1, 2, 3, null]);
    expect(board.players[2]).toMatchObject({ id: id(0), tests: 3, best: { wpm: 90 } });
    expect((await (await get(path + "&page=2")).json()).players).toHaveLength(3);
    expect((await (await get(path + "&q=%5B")).json()).players).toEqual([board.players[2]]);
    expect((await (await get(path + "&period=Last+7+days")).json()).players[0].id).toBe(id(1));
    expect((await (await get("leaderboard")).json()).players[1].best.mode).toBe("Words");
    const profile = await (await get("players/" + id(0))).json();
    expect(new Set(profile.records.map((r: { mode: string }) => r.mode))).toEqual(new Set(modes));
    expect(profile.records).toHaveLength(9);
    expect(profile.records).toContainEqual(
      expect.objectContaining({
        detail: "30s",
        tests: 3,
        avg: 75,
        low: 60,
        time: 90000,
        errors: 6,
        backspaces: 9,
      }),
    );
    expect(JSON.stringify({ profile, board })).not.toMatch(
      /owner|email|passwordHash|salt|goal|buckets|stats|recall|private passage/,
    );
    expect((await (await get("players/" + id(5))).json()).records).toEqual([]);
    for (const invalid of [
      "players/no",
      "leaderboard?mode=Unknown",
      path + "&page=0",
      path + "&period=bad",
      "leaderboard?format=30s",
    ])
      expect((await get(invalid)).status).toBe(400);
    expect((await get("players/" + "0".repeat(24))).status).toBe(404);
    expect((await get("results")).status).toBe(401);
    const variants = [
      ...modes.map((mode) => ({
        ...defaults,
        mode,
        duration: 3600,
        count: 1000,
        difficulty: "Master" as const,
        dictionary: "English 2k" as const,
        punctuation: true,
        numbers: true,
        symbols: true,
        capitals: "Mixed case" as const,
      })),
      ...languages.map((language) => ({ ...defaults, mode: "Code" as const, language })),
      ...layouts.map((layout) => ({ ...defaults, mode: "Drills" as const, layout, lockWord: true })),
    ];
    await results.insertMany(variants.map((s) => score(5, 45, s.mode, detail(s))));
    const records = (await (await get("players/" + id(5))).json()).records;
    expect(records).toHaveLength(variants.length);
    await results.deleteMany({ owner: id(0) });
    expect((await (await get(path + "&q=Mira")).json()).players[0]).toMatchObject({
      rank: null,
      best: null,
      tests: 0,
    });
    expect((await (await get("players/" + id(0))).json()).records).toEqual([]);
  } finally {
    await service.storage.close();
    await db.stop();
  }
}, 120000);
