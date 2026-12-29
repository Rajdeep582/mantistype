import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createVercelApp } from "../server/vercel.ts";
import { vercelOrigin } from "../server/vercel-origin.ts";

// Reuse the Express router, database pool and generated page across warm requests.
let shell: string | undefined;
const { app } = createVercelApp(
  process.env.MONGODB_URI,
  vercelOrigin(process.env),
  () => (shell ??= readFileSync(join(process.cwd(), "dist/index.html"), "utf8")),
);
export default app;
