import { socialPage } from "../../server/social.ts";
import { createNetlifyApi } from "../../server/netlify.ts";

export const config = { path: ["/api", "/api/*", "/r/*", "/u/*", "/cert/*"] };

// Reuse the MongoDB connection pool across requests to a warm function.
const url = process.env.PUBLIC_ORIGIN || process.env.URL;
const site = url && URL.canParse(url) && new URL(url).protocol === "https:" ? new URL(url).origin : undefined;
const service = createNetlifyApi(process.env.MONGODB_URI, site);
const handler: typeof service.handler = async (request, context) => {
  const { pathname, origin } = new URL(request.url);
  if (pathname === "/api" || pathname.startsWith("/api/")) return service.handler(request, context);
  if (!site || origin !== site) return new Response("Open the primary site.", { status: 403 });
  const page = await fetch(site + "/index.html", { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!page?.ok) return new Response("Site temporarily unavailable.", { status: 503 });
  const html = await page.text();
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
  });
  for (const key of [
    "Content-Security-Policy",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Cross-Origin-Opener-Policy",
    "Cross-Origin-Resource-Policy",
    "Strict-Transport-Security",
  ]) {
    const value = page.headers.get(key);
    if (value) headers.set(key, value);
  }
  return new Response(await socialPage(service.storage, site, pathname, html).catch(() => html), { headers });
};
export default handler;
