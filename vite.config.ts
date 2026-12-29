import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { vercelOrigin } from "./server/vercel-origin.ts";

// Allow only the tiny theme initializer to run inline before the first paint.
const theme = readFileSync("index.html", "utf8")
  .replace(/\r\n/g, "\n")
  .match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!theme) throw new Error("Missing theme initializer");
const hash = createHash("sha256").update(theme).digest("base64");
const site = process.env.VERCEL ? vercelOrigin(process.env) : process.env.PUBLIC_ORIGIN || process.env.URL;
const origin = site ? new URL(site).origin : "";
const structured = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "mantistype",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  url: origin || "/",
});
const jsonHash = createHash("sha256").update(structured).digest("base64");
const shot = readFileSync("docs/practice-obsidian.png");
const headers = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'sha256-" + hash + "' 'sha256-" + jsonHash + "'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https:",
    "img-src 'self' data:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; "),
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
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
      transformIndexHtml() {
        return [
          {
            tag: "script",
            attrs: { type: "application/ld+json" },
            children: structured,
            injectTo: "head" as const,
          },
          { tag: "meta", attrs: { property: "og:url", content: origin + "/" } },
          { tag: "meta", attrs: { property: "og:image", content: origin + "/practice.png" } },
          { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
          ...(origin ? [{ tag: "link", attrs: { rel: "canonical", href: origin + "/" } }] : []),
        ];
      },
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "practice.png", source: shot });
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source:
            "User-agent: *\nDisallow: /api/\nDisallow: /account\n" +
            (origin ? "Sitemap: " + origin + "/sitemap.xml" : ""),
        });
        if (origin)
          this.emitFile({
            type: "asset",
            fileName: "sitemap.xml",
            source:
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
              ["/", "/learn", "/settings", "/privacy", "/terms"]
                .map((v) => "<url><loc>" + origin + v + "</loc></url>")
                .join("") +
              "</urlset>",
          });

        const rules = Object.entries(headers).map(([name, value]) => "  " + name + ": " + value);
        rules.push("  Strict-Transport-Security: max-age=31536000");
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
        shortcuts: [
          { name: "Guided practice", url: "/learn" },
          { name: "30 seconds", url: "/?quick=30" },
          { name: "Code", url: "/?quick=code" },
        ],
        screenshots: [
          {
            src: "/practice.png",
            sizes: shot.readUInt32BE(16) + "x" + shot.readUInt32BE(20),
            type: "image/png",
            form_factor: "wide" as const,
          },
        ],
        icons: [
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "mark.svg", sizes: "any", type: "image/svg+xml" },
          ...[192, 512].map((n) => ({ src: "icon-" + n + ".png", sizes: n + "x" + n, type: "image/png" })),
        ],
      },
      workbox: {
        importScripts: ["/queue.js"],
        runtimeCaching: [
          {
            urlPattern: /\/library\/.*\.(?:json|txt)$/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "reading-room-v2",
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 32 },
            },
          },
        ],
        navigateFallbackDenylist: [/^\/(?:api|library)(?:\/|$)/, /\.[a-z0-9]+(?:\?|$)/i],
        globPatterns: ["**/*.{woff2,js,css,html,svg,png}"],
        globIgnores: ["practice.png"],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: "es2022" },
});
