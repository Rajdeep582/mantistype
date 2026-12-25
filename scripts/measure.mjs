import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const isolated = !!process.env.QA_DIR;
const browser = await chromium.launch();
let close;
try {
  if (isolated) {
    const { serve } = await import("../server/start.ts");
    close = serve(undefined, 4176);
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.addInitScript(() => {
    window.commits = 0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: () => window.commits++,
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
    };
    window.shifts = 0;
    new PerformanceObserver((list) => {
      for (const event of list.getEntries()) if (!event.hadRecentInput) window.shifts += event.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(isolated ? "http://127.0.0.1:4176/" : "http://127.0.0.1:4173/");
  await page.waitForSelector(".target");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await document.fonts.ready;
  });
  const measure = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    return Object.fromEntries(
      metrics
        .filter((x) => ["JSHeapUsedSize", "JSEventListeners", "Nodes", "LayoutCount"].includes(x.name))
        .map((x) => [x.name, x.value]),
    );
  };
  const requests = [];
  const record = (r) => requests.push(r.url());
  await page.waitForTimeout(250);
  const initial = await measure();
  page.on("request", record);
  const burst = await page.evaluate(async () => {
    const commits = window.commits;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const el = document.querySelector("textarea");
    const send = (type, key, code) =>
      el.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
    const durations = [],
      frameDelays = [];
    for (let i = 0; i < 50; i++) {
      const key = document.querySelector(".belt").textContent[i];
      const code = key === " " ? "Space" : "Key" + key.toUpperCase();
      const start = performance.now();
      send("keydown", key, code);
      durations.push(performance.now() - start);
      send("keyup", key, code);
      await frame();
      frameDelays.push(performance.now() - start);
    }
    const percentile = (list, q) => list.slice().sort((a, b) => a - b)[Math.ceil(q * list.length) - 1];
    return {
      count: durations.length,
      scored: document.querySelectorAll("[data-state=correct]").length,
      initialCommits: commits,
      reactCommits: window.commits - commits,
      keydownP99ms: percentile(durations, 0.99),
      nextFrameP50ms: percentile(frameDelays, 0.5),
      nextFrameP95ms: percentile(frameDelays, 0.95),
      cls: window.shifts,
    };
  });
  page.off("request", record);
  const afterTyping = await measure();
  // Measure the event path under repeated same-frame input separately from frame cadence.
  const sustained = await page.evaluate(async () => {
    const el = document.querySelector("textarea");
    const commits = window.commits;
    const times = [];
    let slowest = 0;
    const keys = ["a", "s", "d", "f", "j", "k", "l", " "];
    for (let group = 0; group < 100; group++) {
      for (const key of keys) {
        const code = key === " " ? "Space" : "Key" + key.toUpperCase();
        const down = new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true });
        const start = performance.now();
        el.dispatchEvent(down);
        const dt = performance.now() - start;
        times.push(dt);
        slowest = Math.max(slowest, dt);
        el.dispatchEvent(new KeyboardEvent("keyup", { key, code, bubbles: true }));
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    times.sort((a, b) => a - b);
    return {
      count: times.length,
      p99ms: times[Math.ceil(times.length * 0.99) - 1],
      slowest,
      reactCommits: window.commits - commits,
      visibleNodes: document.querySelectorAll(".belt span").length,
      cls: window.shifts,
    };
  });

  const restart = async (n) => {
    for (let i = 0; i < n; i++) {
      await page.keyboard.press("Alt+r");
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    }
    await page.waitForTimeout(200);
  };
  await restart(5);
  const before = await measure();
  await restart(50);
  const after = await measure();
  await restart(50);
  const after100 = await measure();
  await restart(50);
  const after150 = await measure();
  const summary = {
    after100,
    after150,
    burst,
    sustained,
    requests,
    layouts: afterTyping.LayoutCount - initial.LayoutCount,
    before,
    after,
  };
  console.log(JSON.stringify(summary, null, 2));
  const directory = process.env.QA_DIR ?? ".audit";
  await mkdir(directory, { recursive: true });
  await writeFile(directory + "/measure.json", JSON.stringify(summary, null, 2));
  assert.equal(sustained.reactCommits, 0);
  assert.equal(sustained.cls, 0);
  assert.ok(sustained.visibleNodes < 500);
  assert.ok(sustained.p99ms < 1);
  assert.ok(burst.initialCommits > 0);
  assert.equal(burst.reactCommits, 0);
  assert.equal(burst.scored, 50);
  assert.equal(requests.length, 0);
  assert.equal(burst.cls, 0);
  for (const m of [after, after100, after150]) {
    assert.ok(m.JSEventListeners <= before.JSEventListeners + 2);
    assert.ok(m.Nodes <= before.Nodes + 150);
  }
} finally {
  await browser.close();
  await close?.();
}
