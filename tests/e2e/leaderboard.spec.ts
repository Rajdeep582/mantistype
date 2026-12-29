import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { headers } from "./account";

test("guest rankings, full format records and my profile share the same scores", async ({ page: p }) => {
  const displayName = "Runner " + randomUUID().slice(0, 8);
  const registration = await p.request.post("/api/register", {
    headers,
    data: { email: randomUUID() + "@example.test", displayName, password: "A1!" + randomUUID() },
  });
  expect(registration.ok()).toBe(true);
  test.setTimeout(90000);
  const prompts = p.waitForResponse((r) => r.url().endsWith("/api/prompts") && r.ok());
  await p.goto("/");
  await prompts;
  const click = (name: string) => p.getByRole("button", { name, exact: true }).click();
  const runs: number[] = [];
  for (const count of [5, 5, 5, 6]) {
    await p.keyboard.press("Escape");
    const search = p.getByLabel("Search commands");
    await search.fill("words " + count);
    await search.press("Enter");
    await expect(p.locator(".belt")).toHaveText(new RegExp("^\\S+( \\S+){" + (count - 1) + "}$"));
    const text = await p.locator(".belt").textContent();
    const saved = p.waitForResponse(
      (r) => r.url().endsWith("/api/results") && r.request().method() === "POST",
      { timeout: 13000 },
    );
    await p.keyboard.type(text!, { delay: 130 });
    const response = await saved;
    const { timing, rows } = response.request().postDataJSON();
    const row = rows[0];
    expect(
      await response.json(),
      JSON.stringify({ count, wpm: row.wpm, elapsed: row.elapsed, accuracy: row.accuracy, timing }),
    ).toMatchObject({ ranked: true });
    const wpm = p.locator(".results dd").first();
    await expect(wpm).toBeVisible();
    runs.push(Number(await wpm.getAttribute("title")));
    await click("Next test");
  }
  const best = Math.max(...runs).toFixed(2);
  const bestFive = Math.max(...runs.slice(0, 3)).toFixed(2);
  await expect(p.locator(".stats-toggle + .ranking-link")).toHaveAccessibleName("Leaderboard");
  await click("Profile");
  await click("Public profile");
  await expect(p.locator(".player-title")).toContainText("Your public profile");
  await expect(p.locator(".rank-totals")).toContainText(best);
  await click("My records");
  await expect(p.locator(".identity")).toContainText(displayName);
  await click("Close");
  await click("Leaderboard");
  await p.getByLabel("Leaderboard mode").selectOption("Words");
  await p.getByLabel("Find player").fill(displayName);
  await expect(p.locator("button.rank-line")).toHaveCount(1);
  await expect(p.locator("button.rank-line")).toHaveAttribute("data-mine", "true");
  await p.context().clearCookies();
  await p.reload();
  await expect(p.locator(".account-toggle")).toHaveAccessibleName("Sign in");
  await p.setViewportSize({ width: 320, height: 680 });
  await click("Leaderboard");
  await p.getByLabel("Leaderboard mode").selectOption("Words");
  const find = p.getByLabel("Find player");
  await find.fill(displayName);
  await expect(p.locator(".rank-caption")).toContainText("1 found");
  const row = p.locator("button.rank-line");
  await expect(row).toContainText(best);
  await expect(row).toHaveAttribute("data-mine", "false");
  await click("Last 7 days");
  await p.getByLabel("Leaderboard format").selectOption("5 words");
  await expect(row).toContainText(bestFive);
  const fits = () => p.locator("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(await fits()).toBe(true);
  await row.click();
  await expect(p.locator(".format-row")).toHaveCount(2);
  await p.getByLabel("Profile mode").selectOption("Words");
  await expect(p.locator(".rank-totals")).toContainText(best);
  await p.locator(".format-row summary").first().click();
  await expect(p.locator(".format-more").first()).toContainText("0 errors · 0 corrections");
  expect(await fits()).toBe(true);
  await click("Back to leaderboard");
  await expect(find).toHaveValue(displayName);
  await expect(row).toBeFocused();
  await expect(row).toContainText(bestFive);
  await p.getByLabel("Show unranked").check();
  await p.getByLabel("Leaderboard format").selectOption("6 words");
  await expect(row).toContainText("Unranked");
  const searchTop = await find.evaluate((el) => el.getBoundingClientRect().top);
  await find.fill("No player " + randomUUID());
  await expect(p.locator(".rank-empty")).toContainText("No players match");
  expect(await find.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(searchTop, 0);
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).toHaveCount(0);
});

test("leaderboard service failure is recoverable during practice", async ({ page: p }) => {
  await p.route(
    "**/api/leaderboard?**",
    (route) => route.fulfill({ status: 503, json: { error: "Offline" } }),
    { times: 1 },
  );
  await p.goto("/");
  await expect(p.locator(".belt span").first()).toBeVisible();
  const passage = await p.locator(".belt").textContent();
  await p.keyboard.type(passage!.slice(0, 3));
  await p.mouse.move(90, 90);
  await p.locator(".ranking-link").click();
  await expect(p.getByRole("alert")).toContainText("Offline");
  await p.getByRole("button", { name: "Try again" }).click();
  await expect(p.locator(".rank-caption")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(p.locator("[data-state=correct]")).toHaveCount(3);
  await expect(p.locator(".belt")).toHaveText(passage!);
});
