import express from "express";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createApi } from "./api.ts";
import { connectionString } from "./database.ts";

export function serve(uri: string | undefined, port: number, publicOrigin?: string) {
  const app = express();
  const { api, storage } = createApi(uri, publicOrigin);
  const headers = Object.fromEntries(
    readFileSync("dist/_headers", "utf8")
      .split(/\r?\n/)
      .slice(1, 5)
      .map((line) => {
        const split = line.indexOf(":");
        return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
      }),
  );
  app.disable("x-powered-by");
  // Production terminates TLS at a local proxy that overwrites forwarding headers.
  if (publicOrigin) app.set("trust proxy", "loopback");
  app.use((_req, res, next) => {
    res.set(headers);
    next();
  });
  app.use("/api", api);
  app.use("/assets", express.static("dist/assets", { immutable: true, maxAge: "1y" }));
  app.use(express.static("dist", { maxAge: 0 }));
  const server = app.listen(port, "127.0.0.1", () => {
    const url = "http://127.0.0.1:" + port + "/";
    console.log("mantistype listening on " + url);
    if (process.platform === "win32" && process.argv.includes("--open"))
      execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true });
  });
  storage
    .ready()
    .then(() => console.log("MongoDB ready"))
    .catch(() => console.warn("Account storage unavailable. Guest practice is available."));
  return async () => {
    server.close();
    await storage.close();
  };
}

if (import.meta.main) {
  const close = serve(connectionString(), Number(process.env.PORT ?? 4173), process.env.PUBLIC_ORIGIN);
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
}
