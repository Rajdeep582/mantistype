import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { finished } from "node:stream/promises";

const dir = "qa-runs/" + new Date().toISOString().replace(/[.:]/g, "-");
await mkdir(dir, { recursive: true });
console.log("Test reports in " + dir);
const tasks = [];
async function run(name, script, ...args) {
  const start = Date.now();
  const log = createWriteStream(dir + "/" + name + ".log");
  const child = spawn(process.execPath, [process.env.npm_execpath, "run", script, "--", ...args], {
    env: { ...process.env, QA_DIR: dir },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  console.log("Running " + script);
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      process.stdout.write(chunk);
      log.write(chunk);
    });
  const status = await new Promise((resolve) => child.on("close", resolve));
  log.end();
  await finished(log);
  tasks.push({ name, passed: status === 0, duration: Math.round((Date.now() - start) / 1000) });
  if (status !== 0) process.exitCode = 1;
  return status === 0;
}
await run("lint", "lint");
await run(
  "core",
  "test:core",
  "--coverage.reportOnFailure",
  "--coverage.reportsDirectory=" + dir + "/coverage",
  "--reporter=default",
  "--reporter=json",
  "--outputFile.json=" + dir + "/core.json",
);
if (await run("build", "build")) {
  await run("performance", "measure");
  await run("browser", "test:e2e", "--workers=3");
}
async function read(file) {
  try {
    return JSON.parse(await readFile(dir + "/" + file, "utf8"));
  } catch {
    return undefined;
  }
}
const core = await read("core.json"),
  browser = await read("browser.json"),
  timing = await read("measure.json");
const rows = [
  "# mantistype verification",
  "",
  "Run " + dir.split("/")[1],
  "",
  "| Check | Result | Time |",
  "|---|---|---|",
  ...tasks.map((t) => "| " + t.name + " | " + (t.passed ? "Passed" : "Failed") + " | " + t.duration + "s |"),
  "",
];
if (core)
  rows.push(
    "- Core and API tests passed " +
      core.numPassedTests +
      " of " +
      core.numTotalTests +
      ". [Detailed results](core.json) · [Coverage](coverage/index.html)",
  );
if (browser)
  rows.push(
    "- Browser checks passed " +
      browser.stats.expected +
      ", failed " +
      browser.stats.unexpected +
      ", flaky " +
      browser.stats.flaky +
      ", skipped " +
      browser.stats.skipped +
      ". [Playwright report](browser/index.html)",
  );
if (timing)
  rows.push(
    "- Synthetic keydown dispatch p99 was " +
      timing.burst.keydownP99ms.toFixed(2) +
      " ms at one key per frame and " +
      timing.sustained.p99ms.toFixed(2) +
      " ms at eight keys per frame. [Performance details](measure.json)",
  );
rows.push(
  "",
  "Each check has a log in this folder. The browser and API suites use disposable MongoDB databases. Coverage includes the engine, analysis, result validation and database API. Browser execution is measured separately.",
);
await writeFile(dir + "/summary.md", rows.join("\n") + "\n");
console.log(rows.join("\n"));
