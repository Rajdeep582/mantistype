import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { registerTestUser } from "./account";
// Route-based fault injection must reach Playwright. The PWA has separate offline tests.
test.use({ serviceWorkers: "block" });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function custom(p: Page) {
  await button(p, "More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("blue river");
  await button(p, "Start practice").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  await p.keyboard.type("blue river");
  await expect(p.locator(".results")).toBeVisible();
}
test("failed saves show feedback, never duplicate and leave practice available", async ({ page: p }) => {
  await p.goto("/");
  await registerTestUser(p);
  let writes = 0;
  await p.route("**/api/imports", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    writes++;
    await route.fulfill({ status: 503, json: { error: "Offline" } });
  });
  await custom(p);
  await expect.poll(() => writes).toBe(1);
  await expect(p.locator(".toast")).toContainText("offline sync is unranked");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
  await button(p, "Next test").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect(writes).toBe(1);
});
test("an expired cookie closes private stats on the next session refresh", async ({ page: p, context }) => {
  await p.goto("/");
  await registerTestUser(p);
  await button(p, "Stats").click();
  await expect(p.locator(".identity")).toBeVisible();
  await context.clearCookies();
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(p.locator(".identity")).toHaveCount(0);
  await expect(button(p, "Sign in")).toBeVisible();
  await button(p, "Stats").click();
  await expect(p.locator(".auth")).toBeVisible();
});
test("invalid browser settings recover and blocked workers fall back to accurate results", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    localStorage.setItem("keyflow.settings", "{corrupt");
    Object.defineProperty(window, "Worker", {
      value: class {
        constructor() {
          throw Error("No workers");
        }
      },
    });
  });
  await p.goto("/");
  await expect(p.locator(".options [aria-pressed=true]")).toHaveText("30s");
  await custom(p);
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
  await button(p, "Practice weak keys").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
});
test("an unavailable account service still permits anonymous practice and retry", async ({ page: p }) => {
  await p.route("**/api/**", (route) =>
    route.fulfill({ status: 503, json: { error: "Service unavailable" } }),
  );
  await p.goto("/");
  await button(p, "Sign in").click();
  await p.getByLabel("Email").fill("test@example.test");
  await p.getByLabel("Password", { exact: true }).fill("some test passphrase");
  await p.locator(".auth form .primary").click();
  await expect(p.getByRole("alert")).toContainText("unavailable");
  await button(p, "Continue as guest").click();
  await custom(p);
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("keyboard accessible pages and dialogs have no automated WCAG A/AA violations", async ({ page: p }) => {
  test.setTimeout(80000);
  await p.emulateMedia({ reducedMotion: "reduce" });
  const scan = async (label: string) => {
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const issues = result.violations.map((v) => [
      v.id,
      v.nodes.length,
      v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
    ]);
    expect.soft(issues, label).toEqual([]);
  };
  await p.goto("/");
  await expect(p.locator(".belt span").first()).toBeVisible();
  await scan("practice");
  await button(p, "Settings").click();
  await expect(p.locator(".type-sample")).toBeVisible();
  await scan("settings");
  await button(p, "Back to practice").click();
  await button(p, "Stats").click();
  await expect(p.locator(".auth")).toBeVisible();
  await scan("login");
  await button(p, "Register").click();
  await scan("registration");
  await button(p, "Continue as guest").click();
  await custom(p);
  await scan("results");
  await button(p, "Key heatmap").click();
  await scan("heatmap");
  await registerTestUser(p);
  await button(p, "Stats").click();
  await expect(p.locator(".identity")).toBeVisible();
  await scan("profile");
  await button(p, "Public profile").click();
  await expect(p.locator(".rank-totals")).toBeVisible();
  await scan("public profile");
  await button(p, "Close").click();
  await button(p, "Leaderboard").click();
  await expect(p.locator(".rank-caption")).toBeVisible();
  await scan("leaderboard");
});
