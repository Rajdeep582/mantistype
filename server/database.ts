import { MongoClient } from "mongodb";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFile } from "node:process";
import type { Result } from "../src/history/analyze.ts";

export interface User {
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
  expires: Date;
}

export function connectionString() {
  if (!process.env.MONGODB_URI && process.env.LOCALAPPDATA) {
    const file = join(process.env.LOCALAPPDATA, "mantistype", "server.env");
    if (existsSync(file)) loadEnvFile(file);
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
      maxPoolSize: 12,
      socketTimeoutMS: 12000,
    });
    const db = client.db("mantistype");
    const users = db.collection<User>("users");
    const sessions = db.collection<Session>("sessions");
    const results = db.collection<Result & { owner: string }>("results");
    await Promise.all([
      users.createIndex({ email: 1 }, { unique: true }),
      sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      results.createIndexes([
        { key: { owner: 1, id: 1 }, unique: true },
        { key: { owner: 1, date: -1 } },
        { key: { owner: 1, mode: 1, detail: 1, date: -1 } },
      ]),
    ]);
    return { users, sessions, results };
  }
  return {
    ready: () =>
      (initializing ??= initialize().catch((e) => {
        initializing = undefined;
        throw e;
      })),
    close: async () => client?.close(),
  };
}
