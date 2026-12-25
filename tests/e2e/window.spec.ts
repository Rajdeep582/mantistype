import { expect, test } from "@playwright/test";
test("scroll long custom text in both directions and handle resize", async ({ page: p }) => {
  await p.goto("/");
  await p.getByRole("button", { name: "More modes" }).click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("alpha beta gamma ".repeat(1200));
  await p.getByRole("button", { name: "Start practice" }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect(await p.locator(".belt span").count()).toBeLessThan(500);
  await p.keyboard.insertText("alpha beta gamma ".repeat(40));
  await expect(p.locator("[data-code=KeyA] .cap")).toHaveClass(/target/);
  await expect(p.locator(".track")).not.toHaveCSS("transform", "none");
  await p.setViewportSize({ width: 768, height: 820 });
  await p.keyboard.press("Control+Backspace");
  await expect(p.locator("[data-code=KeyG] .cap")).toHaveClass(/target/);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await expect(p.locator(".belt span[data-state=current]").first()).toHaveText("g");
  const caret = await p.locator(".caret").boundingBox();
  const stream = await p.locator(".stream").boundingBox();
  expect(caret!.y).toBeGreaterThanOrEqual(stream!.y);
  expect(caret!.y + caret!.height).toBeLessThanOrEqual(stream!.y + stream!.height);
});
test("unavailable storage and audio do not block practice", async ({ page: p }) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new Error("Blocked");
      },
    });
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Blocked");
      },
    });
    Object.defineProperty(window, "AudioContext", { value: undefined });
  });
  await p.goto("/");
  await p.getByRole("button", { name: "Enable sound" }).click();
  await p.getByRole("button", { name: "Words" }).click();
  await p.getByRole("button", { name: "10", exact: true }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  await p.keyboard.type((await p.locator(".belt").textContent())!);
  await expect(p.locator(".results")).toBeVisible();
  await p.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(p.locator("dialog")).toContainText("Sign in to mantistype");
});
