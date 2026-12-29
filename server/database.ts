import { MongoClient } from "mongodb";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFile } from "node:process";
import type { Result } from "../src/history/analyze.ts";

export interface User {
  verified?: boolean;
  handle?: string;
  bio?: string;
  country?: string;
  avatar?: string;
  private?: boolean;
  banned?: boolean;
  recovery?: string;
  following?: string[];
  email: string;
  displayName: string;
  goal: number;
  createdAt: Date;
  salt: string;
  passwordHash: string;
}
interface Session {
  _id: string;
  owner: string;
  device?: string;
  created?: Date;
  expires: Date;
}

export function connectionString() {
  if (!process.env.MONGODB_URI && process.env.LOCALAPPDATA) {
    const file = join(process.env.LOCALAPPDATA, "mantistype", "server.env");
    if (existsSync(file)) {
      try {
        loadEnvFile(file);
      } catch {
        console.warn("Could not read local account configuration.");
      }
    }
  }
  return process.env.MONGODB_URI;
}

export function createStorage(uri: string | undefined) {
  let client: MongoClient | undefined;
  let initializing: ReturnType<typeof initialize> | undefined;
  async function initialize() {
    if (!uri) throw new Error("Database configuration missing");
    client ??= new MongoClient(uri, {
      appName: "mantistype",
      serverSelectionTimeoutMS: 6000,
      maxPoolSize: process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME ? 4 : 12,
      socketTimeoutMS: 12000,
    });
    const db = client.db(/^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]+/i.test(uri) ? undefined : "mantistype");
    const users = db.collection<User>("users");
    const sessions = db.collection<Session>("sessions");
    const results = db.collection<
      Result & {
        owner: string;
        ranked?: boolean;
        review?: boolean;
        note?: string;
        tags?: string;
        source?: string;
      }
    >("results");
    const actions = db.collection<import("mongodb").Document & { _id: string }>("actions");
    const studio = db.collection<import("mongodb").Document & { _id: string }>("studio");
    await Promise.all([
      actions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      actions.createIndex({ owner: 1, kind: 1, expires: 1 }),
      actions.createIndex({ kind: 1, email: 1, digest: 1 }),
      studio.createIndex({ kind: 1, player: 1 }),
      studio.createIndex({ owner: 1, kind: 1 }),
      studio.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      users.createIndex({ displayName: 1 }),
      users.createIndex({ handle: 1 }, { unique: true, sparse: true }),
      sessions.createIndex({ owner: 1 }),
      users.createIndex({ email: 1 }, { unique: true }),
      sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      results.createIndexes([
        { key: { mode: 1, detail: 1, date: -1, wpm: -1 } },
        { key: { mode: 1, detail: 1, ranked: 1, wpm: -1 } },
        { key: { review: 1, date: -1 }, partialFilterExpression: { review: true } },
        { key: { owner: 1, ranked: 1, date: -1 } },
        { key: { ranked: 1, date: -1, owner: 1 } },
        { key: { owner: 1, id: 1 }, unique: true },
        { key: { owner: 1, date: -1, id: -1 } },
        { key: { owner: 1, mode: 1, detail: 1, date: -1 } },
      ]),
    ]);
    return { users, sessions, results, actions, studio };
  }
  return {
    ready: () =>
      (initializing ??= initialize().catch((e) => {
        initializing = undefined;
        throw e;
      })),
    close: async () => {
      const pool = client;
      client = undefined;
      initializing = undefined;
      await pool?.close();
    },
  };
}
