import { test, expect } from "@playwright/test";
import { registerTestUser } from "./account";
import { themes } from "../../src/settings";

test("About is beside Sign in and preserves the current passage and timer", async ({ page: p }) => {
  await p.clock.install();
  await p.goto("/");
  const about = p.getByRole("button", { name: "About", exact: true });
  await expect(p.locator(".about-toggle + .account-toggle")).toHaveAccessibleName("Sign in");
  await expect(p.locator(".belt span").first()).toBeVisible();
  const text = await p.locator(".belt").textContent();
  await p.keyboard.type(text!.slice(0, 3));
  await p.mouse.move(90, 90);
  await about.click();
  const dialog = p.getByRole("dialog", { name: "About" });
  await expect(dialog).toContainText("Rajdeep Biswas");
  await expect(dialog.getByRole("heading")).toHaveAccessibleName("About mantistype");
  await expect(dialog.getByRole("button")).toHaveCount(1);
  const remaining = await p.locator("[data-progress]").textContent();
  await p.clock.fastForward(40000);
  await p.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(p.locator("[data-progress]")).toHaveText(remaining!);
  await expect(p.locator("[data-state=correct]")).toHaveCount(3);
  await expect(p.locator(".belt")).toHaveText(text!);
});
test("About fits the signed-in header, follows all themes and respects reduced motion", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("/");
  await registerTestUser(p);
  const click = (name: string) => p.getByRole("button", { name, exact: true }).click();
  await click("Profile");
  await click("Edit profile");
  await p.getByLabel("Display name").fill("W".repeat(32));
  await click("Save");
  await expect(p.locator(".identity")).toContainText("W".repeat(32));
  await click("Close");
  await p.locator(".lang-toggle").click();
  await p.locator(".picker button").filter({ hasText: "English 2k" }).click();
  await expect(p.locator(".about-toggle + .account-toggle")).toHaveAccessibleName("Profile");
  for (const width of [320, 375, 381, 390, 421, 481, 521, 641, 761, 851, 941, 1061, 1366]) {
    await p.setViewportSize({ width, height: 740 });
    const gap = await p.locator("header").evaluate((el) => {
      const rect = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
      return Math.min(
        Math.max(rect(".tools").left - rect(".brand").right, rect(".tools").top - rect(".brand").bottom),
        innerWidth - rect(".tools").right,
      );
    });
    expect(gap, "header at " + width).toBeGreaterThan(0);
  }
  await p.setViewportSize({ width: 320, height: 640 });
  for (const theme of themes) {
    await click("Settings");
    await p.locator(".theme-grid").getByRole("button", { name: theme }).click();
    await click("Back to practice");
    await click("About");
    await expect(p.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(p.locator(".signature")).toBeInViewport();
    expect(
      await p.locator(".about-panel .brand").evaluate((el) => getComputedStyle(el, "::after").animationName),
    ).toBe("none");
    await click("Close");
  }
});
