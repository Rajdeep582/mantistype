import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
await mkdir(".audit", { recursive: true });
const output = ".audit/lighthouse.json";
execFileSync(
  process.execPath,
  [
    "node_modules/lighthouse/cli/index.js",
    "http://127.0.0.1:4173",
    "--preset=desktop",
    "--chrome-flags=--headless --disable-gpu --no-first-run",
    "--output=json",
    "--output-path=" + output,
    "--only-categories=performance,accessibility",
    "--quiet",
  ],
  { stdio: "inherit", env: { ...process.env, CHROME_PATH: chromium.executablePath() } },
);
const report = JSON.parse(await readFile(output, "utf8"));
for (const c of Object.values(report.categories)) {
  console.log(c.title, c.score * 100);
  if (c.score < 0.95) process.exitCode = 1;
}
for (const id of [
  "first-contentful-paint",
  "largest-contentful-paint",
  "cumulative-layout-shift",
  "total-blocking-time",
])
  console.log(id, report.audits[id].displayValue);
