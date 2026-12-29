export function vercelOrigin(env: NodeJS.ProcessEnv) {
  const host = env.VERCEL_ENV === "preview" ? env.VERCEL_URL : env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = env.PUBLIC_ORIGIN || (host && "https://" + host);
  if (!url || !URL.canParse(url)) return undefined;
  const parsed = new URL(url);
  return parsed.protocol === "https:" ? parsed.origin : undefined;
}
