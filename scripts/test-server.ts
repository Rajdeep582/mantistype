import { MongoMemoryServer } from "mongodb-memory-server-core";
import { serve } from "../server/start.ts";
// Never point the automated suite at a real account database.
const db = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
// Isolate browser projects, including their real per-IP rate limits.
const servers = ["chromium", "firefox", "webkit"].map((name, i) => serve(db.getUri(name), 4175 + i));
const stop = async () => {
  await Promise.all(servers.map((close) => close()));
  await db.stop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
