import { registerTestUser } from "./account";
import { test, expect, type Page } from "@playwright/test";

async function chord(page: Page) {
  await page.keyboard.down("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Tab");
}
async function ready(page: Page) {
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(page.locator(".field textarea")).toBeFocused();
  await expect(page.locator(".toolbar")).toBeVisible();
  await expect(page.locator(".belt span").first()).toBeVisible();
  await expect(page.locator("[data-state=correct],[data-state=wrong]")).toHaveCount(0);
  await expect(page.locator("[data-wpm]")).toHaveText("0");
}

test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await expect(p.locator(".belt span").first()).toBeVisible();
});

test("Tab + Enter restarts mid-test and from controls and dialogs", async ({ page: p }) => {
  await p.getByRole("button", { name: "60s", exact: true }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  const first = await p.locator(".belt").textContent();
  await p.keyboard.type("time");
  await chord(p);
  await ready(p);
  expect(await p.locator(".belt").textContent()).not.toBe(first);
  await expect(p.locator("[data-progress]")).toHaveText("60s");
  await p.getByRole("button", { name: "Words", exact: true }).focus();
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await ready(p);
  await expect(p.locator("[data-progress]")).toHaveText("60s");
  await p.getByRole("button", { name: "Obsidian", exact: true }).focus();
  await chord(p);
  await ready(p);
  for (const shortcut of ["Alt+s", "Alt+h", "Escape"]) {
    await p.keyboard.type("a");
    await p.keyboard.press(shortcut);
    await expect(p.locator(shortcut==="Alt+s"?".settings-page":"dialog")).toBeVisible();
    await chord(p);
    await ready(p);
  }
});
test("Tab + Enter starts a fresh attempt after results and keeps the completed run", async ({ page: p }) => {
  await registerTestUser(p);
  await p.getByRole("button", { name: "More modes" }).click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("abc");
  await p.getByRole("button", { name: "Start practice" }).click();
  await p.keyboard.type("abc");
  await expect(p.locator(".results")).toBeVisible();
  await chord(p);
  await ready(p);
  await expect(p.locator(".belt")).toHaveText("abc");
  await p.keyboard.type("a");
  await expect(p.locator("[data-state=correct]")).toHaveCount(1);
  await p.keyboard.press("Alt+h");
  await expect(p.locator(".past button")).toHaveCount(1);
});
test("instant Tab does not restart twice or put a newline in the new test", async ({ page: p }) => {
  await p.keyboard.press("Alt+s");
  await p.getByLabel("Restart instantly with Tab").check();
  await p.keyboard.press("Escape");
  await p.keyboard.type("time");
  await p.keyboard.down("Tab");
  await ready(p);
  const target = await p.locator(".belt").textContent();
  await p.keyboard.down("Enter");
  await p.keyboard.down("Enter");
  await p.keyboard.up("Enter");
  await p.keyboard.up("Tab");
  await ready(p);
  expect(await p.locator(".belt").textContent()).toBe(target);
});
test("pressed keys follow the accent and mistakes still show red", async ({ page: p }) => {
  for (const theme of ["Obsidian", "Paper"]) {
    if (theme === "Paper") {
      await p.keyboard.press("Escape");
      await p.getByLabel("Search commands").fill("paper");
      await p.keyboard.press("Enter");
      await expect(p.locator("html")).toHaveAttribute("data-theme", theme);
    }
    const color = async () =>
      p.locator(".cap.down .face").evaluate((el) => {
        const style = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        const ctx = document.createElement("canvas").getContext("2d")!;
        function rgb(value: string) {
          ctx.fillStyle = value;
          ctx.fillRect(0, 0, 1, 1);
          return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
        }
        return {
          fill: rgb(style.fill),
          accent: rgb(root.getPropertyValue("--accent")),
          ink: rgb(root.getPropertyValue("--ink")),
          error: rgb(root.getPropertyValue("--error")),
        };
      });
    await p.keyboard.down("t");
    const hit = await color();
    for (let i = 0; i < 3; i++)
      expect(
        Math.abs(hit.fill[i]! - Math.round(0.6 * hit.accent[i]! + 0.4 * hit.ink[i]!)),
      ).toBeLessThanOrEqual(1);
    await p.keyboard.up("t");
    await expect(p.locator(".cap.down")).toHaveCount(0);
    await p.keyboard.down("z");
    const miss = await color();
    expect(miss.fill).toEqual(miss.error);
    await p.keyboard.up("z");
    await p.keyboard.press("Control+Backspace");
    await expect(p.locator(".cap.down")).toHaveCount(0);
  }
});
