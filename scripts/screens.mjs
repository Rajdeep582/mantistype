import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const key = (k) => page.keyboard.press(k);
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await mkdir(".audit/screens", { recursive: true });
  const shot = async (name) => {
    await page.waitForTimeout(370);
    await page.screenshot({ path: ".audit/screens/" + name + ".png", fullPage: true });
  };
  await page.goto("http://127.0.0.1:4173/");
  await page.waitForSelector(".target");
  await shot("obsidian");
  await click("Settings");
  await page.waitForSelector("dialog[open] .scale-control");
  await shot("settings");
  await click("Close");
  await page.keyboard.type("time door first", { delay: 125 });
  await page.keyboard.down("Space");
  await shot("typing");
  await page.keyboard.up("Space");
  await key("Escape");
  await shot("commands");
  await page.getByLabel("Search commands").fill("paper");
  await key("Enter");
  await key("Alt+r");
  await shot("paper");
  await click("Paper");
  await click("Obsidian");
  await click("Quotes");
  await click("Short");
  await shot("shift");
  await page.waitForSelector(".belt span");
  const text = await page.locator(".belt").textContent();
  for (let i = 0; i < text.length; i++) {
    await page.keyboard.type(i === 12 ? "x" : text[i], { delay: 60 + Math.random() * 52 });
  }
  await page.waitForSelector(".results");
  await shot("results");
  await click("Next test");
  await click("Time");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
} finally {
  await browser.close();
}
