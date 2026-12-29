import express from "express";
import { isIP } from "node:net";
import { createApi } from "./api.ts";
import { socialPage } from "./social.ts";

export function createVercelApp(uri: string | undefined, origin: string | undefined, index: () => string) {
  const app = express();
  const { api, storage } = createApi(uri, origin);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const host = req.headers.host?.toLowerCase();
    if (!origin || !host || "https://" + host !== origin) {
      res.status(403).json({ error: "Open mantistype on its primary site." });
      return;
    }
    // Only the platform-provided client address may feed the existing IP limits.
    const ip = (req.get("x-vercel-forwarded-for") || req.get("x-forwarded-for"))?.split(",")[0]?.trim();
    delete req.headers.forwarded;
    delete req.headers["x-forwarded-for"];
    if (ip && isIP(ip)) req.headers["x-forwarded-for"] = ip;
    next();
  });
  app.use("/api", api);
  app.get(/^\/(?:u|r|cert)\/[a-z0-9_-]+\/?$/i, async (req, res) => {
    const html = index();
    const page = await socialPage(storage, origin!, req.path, html).catch(() => html);
    res.type("html").send(page);
  });
  return { app, storage };
}
