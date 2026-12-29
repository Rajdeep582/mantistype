import { registerTestUser } from "./account";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("export, reset, reject an invalid backup and restore data", async ({ page: p }) => {
  await p.goto("/");
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await registerTestUser(p);
  await button("More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("sample");
  await button("Start practice").click();
  await p.keyboard.type("sample", { delay: 30 });
  await expect(p.locator(".results")).toBeVisible();
  await button("Settings").click();
  const done = p.waitForEvent("download");
  await button("Export backup").click();
  const bytes = await readFile(await (await done).path());
  const json = JSON.parse(bytes.toString());
  expect(json.history.length).toBe(1);
  expect(bytes.toString()).not.toContain("sample");
  await button("Reset history").click();
  await button("Delete history").click();
  await button("Stats").click();
  await expect(p.locator("dialog")).toContainText("completed sessions");
  await button("Close").click();
  await button("Settings").click();
  const input = p.locator("input[type=file]:not([accept^=audio])");
  await input.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":99}'),
  });
  await expect(p.getByRole("alert")).toContainText("Invalid");
  await input.setInputFiles({ name: "valid.json", mimeType: "application/json", buffer: bytes });
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await expect(p).toHaveURL(/\/$/);
  await p.reload();
  await button("Stats").click();
  await expect(p.locator(".past button")).toHaveCount(1);
});
test("a timed test starts on input and pauses in settings", async ({ page: p }) => {
  await p.clock.install();
  await p.goto("/");
  await p.getByRole("button", { name: "15s", exact: true }).click();
  await p.clock.fastForward(3000);
  await expect(p.locator("[data-progress]")).toHaveText("15s");
  await p.keyboard.type("time");
  await p.clock.fastForward(3000);
  await expect(p.locator("[data-progress]")).toHaveText("12s");
  await p.keyboard.press("Alt+s");
  await expect(p.locator(".settings-page")).toBeVisible();
  await p.clock.fastForward(20000);
  await expect(p.locator("[data-progress]")).toHaveText("12s");
  await p.keyboard.press("Escape");
  await p.clock.fastForward(12500);
  await expect(p.locator(".results")).toBeVisible();
  await expect(p.locator("dd").last()).toHaveText("15.0s");
});
