import { MongoMemoryServer } from "mongodb-memory-server-core";
import { serve } from "../server/start.ts";
// Never point the automated suite at a real account database.
const db = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
const close = serve(db.getUri(), 4175);
const stop = async () => {
  await close();
  await db.stop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
