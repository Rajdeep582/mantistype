import { test, expect } from "@playwright/test";
test("first paint and local fonts", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Obsidian");
  await page.evaluate(async () => {
    await Promise.all(["Inter", "Geist Mono"].map((f) => document.fonts.load('16px "' + f + '"')));
  });
  expect(errors).toEqual([]);
});
