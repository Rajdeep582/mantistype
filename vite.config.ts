import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Allow only the tiny theme initializer to run inline before the first paint.
const theme = readFileSync("index.html", "utf8")
  .replace(/\r\n/g, "\n")
  .match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!theme) throw new Error("Missing theme initializer");
const hash = createHash("sha256").update(theme).digest("base64");
const headers = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'sha256-" + hash + "'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; "),
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
async function attachApi(server: import("vite").ViteDevServer | import("vite").PreviewServer) {
  const { createApi } = await import("./server/api.ts");
  const { connectionString } = await import("./server/database.ts");
  const { api, storage } = createApi(connectionString());
  const router = (await import("express")).default();
  router.disable("x-powered-by");
  router.use("/api", api);
  server.middlewares.use(router);
  server.httpServer?.once("close", () => void storage.close());
}
export default defineConfig({
  preview: { headers },
  plugins: [
    {
      name: "mantistype-accounts",
      apply: "serve",
      configureServer: attachApi,
      configurePreviewServer: attachApi,
    },
    {
      name: "mantis-deployment-headers",
      apply: "build",
      generateBundle() {
        const rules = Object.entries(headers).map(([name, value]) => "  " + name + ": " + value);
        for (const path of ["/", "/index.html", "/sw.js", "/manifest.webmanifest"])
          rules.push(path, "  Cache-Control: no-cache");
        rules.push("/assets/*", "  Cache-Control: public, max-age=31536000, immutable");
        this.emitFile({ type: "asset", fileName: "_headers", source: ["/*", ...rules, ""].join("\n") });
      },
    },
    react(),
    tailwind(),
    VitePWA({
      registerType: "prompt",
      manifest: {
        name: "mantistype",
        short_name: "mantistype",
        description: "Offline typing practice with live finger guidance.",
        theme_color: "#111114",
        background_color: "#111114",
        display: "standalone",
        display_override: ["window-controls-overlay", "standalone"],
        start_url: "/",
        icons: [
          { src: "mark.svg", sizes: "any", type: "image/svg+xml" },
          ...[192, 512].map((n) => ({ src: "icon-" + n + ".png", sizes: n + "x" + n, type: "image/png" })),
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{woff2,js,css,html,svg,png}"],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: "es2022" },
});
