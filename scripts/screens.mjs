import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { serve } from "../server/start.ts";
import { MongoMemoryServer } from "mongodb-memory-server-core";

const browser = await chromium.launch();
const db = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
const close = serve(db.getUri("screens"), 4198);
try {
  const page = await browser.newPage({
    baseURL: "http://127.0.0.1:4198",
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error));
  page.setDefaultTimeout(10000);
  const key = (k) => page.keyboard.press(k);
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await mkdir(".audit/screens", { recursive: true });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.waitForTimeout(370);
    await page.screenshot({ path: ".audit/screens/" + name + ".png", fullPage: true });
  };
  await page.goto("/");
  await page.waitForSelector(".target");
  await shot("obsidian");
  await click("Settings");
  await page.waitForSelector(".settings-page .type-sample");
  await shot("settings");
  await click("Back to practice");
  await page.waitForSelector(".belt span");
  await page.keyboard.type("time door first", { delay: 125 });
  await page.keyboard.down("Space");
  await shot("typing");
  await page.keyboard.up("Space");
  await key("Escape");
  await shot("commands");
  await page.getByLabel("Search commands").fill("paper");
  await key("Enter");
  await page.waitForSelector('html[data-theme="Paper"]');
  await page.keyboard.press("Tab");
  await key("Enter");
  await shot("paper");
  await click("Settings");
  await page.locator(".settings-page").getByRole("button", { name: "Obsidian", exact: true }).click();
  await click("Back to practice");
  await click("Quotes");
  await click("Short");
  await shot("shift");
  await page.waitForSelector(".belt span");
  const text = await page.locator(".belt").textContent();
  for (let i = 0; i < text.length; i++) {
    await page.keyboard.type(i === 12 ? (text[i] === "x" ? "z" : "x") : text[i], { delay: 80 });
  }
  await page.waitForSelector(".results");
  await shot("results");
  await click("Next test");
  await click("Time");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  for (const [width, height] of [
    [390, 844],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    for (const name of ["course", "weak keys", "workouts", "code", "numpad", "books", "games", "progress"]) {
      await page.goto("/learn#" + encodeURIComponent(name));
      await page.waitForSelector(".workspace h2");
      await shot(name.replace(" ", "-") + "-" + width);
      if (name === "course") {
        await page.locator(".units .launch").first().click();
        await page.waitForSelector(".lesson-text span");
        await shot("lesson-" + width);
        await click("Keyboard");
        await shot("lesson-hidden-" + width);
        await key("Escape");
      }
      if (name === "workouts") {
        await page.locator(".controls summary").click();
        await shot("controls-" + width);
      }
    }
    for (const path of ["account", "privacy", "terms", "settings"]) {
      await page.goto("/" + path);
      await page.waitForSelector(path === "settings" ? ".settings-page" : ".single h2");
      await shot(path + "-" + width);
    }
  }
  if (errors.length) throw new AggregateError(errors, "Page errors during visual capture");
} finally {
  await browser.close();
  await close();
  await db.stop();
}
