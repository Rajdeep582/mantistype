import { registerTestUser } from "./account";
import { test, expect } from "@playwright/test";

test("account profile, records, format filters, historical comparisons and graph inspection", async ({
  page: p,
}) => {
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/");
  await registerTestUser(p);
  await button("Profile").click();
  await button("Edit profile").click();
  await p.getByLabel("Display name").fill("Ada");
  await p.getByLabel("WPM goal").fill("90");
  await button("Save").click();
  await expect(p.locator(".identity")).toContainText("Ada");
  await p.reload();
  await button("Profile").click();
  await expect(p.locator(".identity")).toContainText("Goal 90 WPM");
  await expect(p.locator(".identity")).toContainText("Ada");
  await button("Close").click();
  const fixture = await p.evaluate(() => {
    const settings = JSON.parse(localStorage.getItem("keyflow.settings")!);
    const history = [7, 10, 6, 4, 5, 3].map((net, i) => ({
      id: crypto.randomUUID(),
      mode: "Time",
      detail: i === 1 ? "60s" : "15s",
      date: Date.now() - 10000 * i,
      elapsed: i === 1 ? 60000 : 15000,
      raw: net * 12,
      wpm: net * 12,
      accuracy: 100,
      consistency: 100,
      errors: 0,
      backspaces: 0,
      stats: [],
      buckets: Array.from({ length: i === 1 ? 60 : 15 }, () => ({ raw: net, net, errors: 0 })),
    }));
    return JSON.stringify({ version: 1, settings, history });
  });
  await button("Settings").click();
  await p
    .locator('input[accept="application/json,.json"]')
    .setInputFiles({ name: "data.json", mimeType: "application/json", buffer: Buffer.from(fixture) });
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await button("Profile").click();
  await expect(p.locator(".records button")).toHaveCount(2);
  await expect(p.locator(".records button").first().locator("b")).toHaveText("84");
  await p.locator(".records button").first().click();
  await expect(p.locator(".past button")).toHaveCount(5);
  await expect(p.locator(".totals strong")).toHaveText(["84", "60", "36", "100%", "5", "1m 15s"]);
  await p.getByLabel("Filter format").selectOption("Time 60s");
  await expect(p.locator(".past button")).toHaveCount(1);
  await p.getByLabel("Filter mode").selectOption("Words");
  await expect(p.locator("dialog")).toContainText("No saved sessions");
  await p.getByLabel("Filter mode").selectOption("");
  await p.locator(".past button").first().click();
  await expect(p.locator(".comparison b")).toHaveText("+24 WPM");
  await expect(p.locator(".legend")).toContainText("60");
  const slider = p.getByRole("slider");
  await slider.focus();
  await slider.press("Home");
  await expect(p.locator(".plot output")).toContainText("1.0s · 84.0 WPM");
  await slider.press("End");
  await expect(p.locator(".plot output")).toContainText("15.0s · 84.0 WPM");
  await button("View stats").click();
  await p.locator(".past button").last().click();
  await expect(p.locator(".headline dd")).toHaveText("36");
  await expect(p.locator(".comparison")).toHaveCount(0);
  await p.setViewportSize({ width: 320, height: 650 });
  await button("Profile").click();
  expect(await p.locator("dialog").evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
});
