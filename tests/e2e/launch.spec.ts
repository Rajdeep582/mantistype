import { registerTestUser } from "./account";
import { expect, test } from "@playwright/test";

test("mantistype identity and deployment headers are present", async ({ page, request }) => {
  const response = await page.goto("/");
  await expect(page).toHaveTitle(/mantistype/);
  await expect(page.getByRole("button", { name: "mantistype", exact: true })).toBeVisible();
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toEqual("nosniff");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "mantistype", short_name: "mantistype", start_url: "/" });
});

test("centers every practice line, keeps the caret aligned and preserves space on short screens", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("/");
  await p.waitForSelector(".belt span");
  await p.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of [
    [1279, 535],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [390, 844],
    [320, 640],
  ] as const) {
    await p.setViewportSize({ width, height });
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    const result = await p.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      const rows = new Map<number, number[]>();
      const field = rect(".stream");
      for (const glyph of document.querySelectorAll(".belt span")) {
        if (!glyph.textContent?.trim()) continue;
        const { top, left, right } = glyph.getBoundingClientRect();
        if (top >= field.bottom - 1 || top < field.top - 1) continue;
        if (!rows.has(top)) rows.set(top, []);
        rows.get(top)!.push(left, right);
      }
      return {
        centered: [...rows.values()].map((bounds) =>
          Math.abs((Math.min(...bounds) + Math.max(...bounds) - innerWidth) / 2),
        ),
        caret: Math.abs(rect(".caret").left + 1 - rect(".belt span").left),
        upper: field.top - rect(".toolbar").bottom,
        lower: rect(".keyboard").top - field.bottom,
        top: rect(".brand-mark").top,
        headerWidth: rect("header").width,
        stacked:rect(".tools").top>rect(".brand").bottom,
        aligned: Math.abs(
          rect(".brand").top + rect(".brand").height / 2 - rect(".tools").top - rect(".tools").height / 2,
        ),
        overlap: rect(".brand").right - rect(".tools").left,
      };
    });
    expect(result.centered).toHaveLength(3);
    expect(Math.max(...result.centered)).toBeLessThan(1);
    expect(result.caret).toBeLessThan(1);
    expect(result.upper).toBeGreaterThan(40);
    expect(result.lower).toBeGreaterThan(25);
    expect(result.headerWidth).toBeLessThanOrEqual(1320);
    if(!result.stacked)expect(result.aligned).toBeLessThan(1);
    else expect(width).toBeLessThanOrEqual(940);
    if (width > 640) expect(result.top).toBeGreaterThanOrEqual(height >= 768 ? 30 : 16);
    if(!result.stacked)expect(result.overlap).toBeLessThan(0);
  }
});

test("turning off history during an attempt preserves old scores and skips the new result", async ({
  page: p,
}) => {
  await p.goto("/");
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await registerTestUser(p);
  await button("More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("abc");
  await button("Start practice").click();
  await p.keyboard.type("abc");
  await button("Next test").click();
  await p.keyboard.type("a");
  await p.keyboard.press("Alt+s");
  await p.getByLabel("Save new results").uncheck();
  await button("Back to practice").click();
  await p.keyboard.type("xz");
  await expect(p.locator("dd").nth(2)).toHaveText("33%");
  await p.reload();
  await button("Stats").click();
  await expect(p.locator(".past button")).toHaveCount(1);
  await expect(p.locator(".past button")).toContainText("100%");
  await button("Close").click();
  await button("Settings").click();
  await expect(p.getByLabel("Save new results")).not.toBeChecked();
  const file = p.waitForEvent("download");
  await button("Export backup").click();
  expect((await file).suggestedFilename()).toMatch(/^mantistype-.*\.json$/);
});

test("a failed panel download offers a working recovery action", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ serviceWorkers: "block", baseURL });
  try {
    const p = await context.newPage();
    await p.route("**/Panels-*.js", (route) => route.abort());
    await p.goto("/");
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    const reload = p.getByRole("button", { name: "Reload mantistype" });
    await expect(reload).toBeVisible();
    await p.unroute("**/Panels-*.js");
    await reload.click();
    await expect(p).toHaveURL(/\/settings/);
    await expect(p.getByLabel("Save new results")).toBeVisible();
  } finally {
    await context.close();
  }
});
