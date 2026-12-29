import { socialPage } from "./social.ts";
import { fileURLToPath } from "node:url";
import express from "express";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createApi } from "./api.ts";
import { connectionString } from "./database.ts";

export function serve(uri: string | undefined, port: number, publicOrigin?: string) {
  const app = express();
  const { api, storage } = createApi(uri, publicOrigin);
  const root = fileURLToPath(new URL("../dist/", import.meta.url));
  const headers = Object.fromEntries(
    readFileSync(root + "_headers", "utf8")
      .split(/\r?\n/)
      .slice(1)
      .join("\n")
      .split(/\n(?=\S)/, 1)[0]!
      .split("\n")
      .filter((line) => /^\s+[\w-]+:/.test(line))
      .map((line) => {
        const split = line.indexOf(":");
        return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
      }),
  );
  app.disable("x-powered-by");
  // Production terminates TLS at a local proxy that overwrites forwarding headers.
  if (publicOrigin) app.set("trust proxy", "loopback");
  app.use((req, res, next) => {
    res.set(headers);
    if (!req.path.startsWith("/assets/")) res.set("Cache-Control", "no-cache");
    if (!publicOrigin) res.removeHeader("Strict-Transport-Security");
    next();
  });
  app.use("/api", api);
  const index = readFileSync(root + "index.html", "utf8");
  app.get(/^\/(?:r|cert|u)\/[a-z0-9_-]+\/?$/, async (req, res) => {
    const html = await socialPage(storage, publicOrigin ?? "http://localhost:" + port, req.path, index).catch(
      () => index,
    );
    res.set("Cache-Control", "private, no-store").type("html").send(html);
  });
  app.use("/assets", express.static(root + "assets", { immutable: true, maxAge: "1y" }));
  app.get(/^\/(?!api(?:\/|$)|assets\/|library\/)[^.]*$/, (_req, res) => res.sendFile("index.html", { root }));
  app.use(express.static(root, { maxAge: 0 }));
  const server = app.listen(port, "127.0.0.1", () => {
    const url = "http://127.0.0.1:" + port + "/";
    console.log("mantistype listening on " + url);
    if (process.platform === "win32" && process.argv.includes("--open"))
      execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true });
  });
  server.on("error", (e) => {
    console.error("Could not start mantistype", e.message);
    process.exitCode = 1;
    void storage.close();
  });
  storage
    .ready()
    .then(() => console.log("MongoDB ready"))
    .catch(() => console.warn("Account storage unavailable. Guest practice is available."));
  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await storage.close();
  };
}

if (import.meta.main) {
  const close = serve(connectionString(), Number(process.env.PORT ?? 4173), process.env.PUBLIC_ORIGIN);
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
}
