import { available } from "../src/learn/availability.ts";
import { ObjectId } from "mongodb";
import type { createStorage } from "./database.ts";
const safe = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function socialPage(
  storage: ReturnType<typeof createStorage>,
  origin: string,
  path: string,
  html: string,
) {
  const [, route, id] = path.split("/");
  if (route === "cert" && !available("Exams")) return html;
  if (!id || !/^[a-z0-9_-]{3,64}$/.test(id)) return html;
  const { users, studio, results } = await storage.ready();
  const shared = route === "r" || route === "cert";
  const share = shared ? await studio.findOne({ _id: "share:" + id, kind: "share" }) : null;
  if (shared && !share) return html;
  const user = await users.findOne(
    {
      ...(share || /^[a-f0-9]{24}$/.test(id) ? { _id: new ObjectId(share?.owner ?? id) } : { handle: id }),
      private: { $ne: true },
      banned: { $ne: true },
    },
    { projection: { displayName: 1 } },
  );
  if (!user) return html;
  const row = share
    ? await results.findOne(
        { owner: share.owner, id: share.result, ranked: true },
        { projection: { wpm: 1, detail: 1, accuracy: 1 } },
      )
    : null;
  if (share && !row) return html;
  const title = safe(user.displayName + " · " + (row ? row.wpm.toFixed(1) + " WPM · " : "") + "mantistype");
  const description = safe(
    row
      ? row.detail + " · " + row.accuracy.toFixed(1) + "% accuracy"
      : "See this player’s typing records by mode and format.",
  );
  const url = safe(origin + path);
  return html
    .replace(/<meta [^>]*property="og:(title|description|url)"[^>]*>|<link [^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + title + "</title>")
    .replace(
      "</head>",
      () =>
        '<meta property="og:title" content="' +
        title +
        '"><meta property="og:description" content="' +
        description +
        '"><meta property="og:url" content="' +
        url +
        '"><link rel="canonical" href="' +
        url +
        '"></head>',
    );
}
