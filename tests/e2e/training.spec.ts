import { expect, test, type Page } from "@playwright/test";
import { registerTestUser } from "./account";
import { accents, drills, speedUnits } from "../../src/settings";
import { shortcuts, keyHint, type Shortcut } from "../../src/shortcuts";

const by = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const field = (p: Page, name: string) => p.locator("dialog, .settings-page").getByLabel(name, { exact: true });
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem("keyflow.settings")!));
async function command(p: Page, text: string) {
  await p.keyboard.press("Escape");
  await field(p, "Search commands").fill(text);
  await p.keyboard.press("Enter");
}
async function custom(p: Page, text: string) {
  await command(p, "custom text");
  await field(p, "Custom passage").fill(text);
  await by(p, "Start practice").click();
  await expect(p.locator(".belt")).toHaveText(text);
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => {
    throw err;
  });
  await page.goto("/");
  await expect(page.locator(".belt span").first()).toBeVisible();
});
test("quick appearance is minimal, settings navigation and browser Back preserve the passage", async ({
  page: p,
}) => {
  await p.keyboard.type("ti");
  await p.keyboard.press("Alt+q");
  await expect(p.getByRole("dialog", { name: "Quick appearance" })).toBeVisible();
  await expect(field(p, "Key layout")).toHaveCount(0);
  await field(p, "Typing font").selectOption("Roboto Mono");
  await field(p, "Typing font size").fill("26");
  for (const accent of accents) await field(p, "Accent color").selectOption(accent);
  await by(p, "All settings").click();
  await expect(p.locator(".settings-page")).toBeVisible();
  await expect(p.getByRole("navigation",{name:"Settings sections"}).getByRole("button",{name:"Appearance"})).toHaveAttribute("aria-current", "location");
  await by(p, "Shortcuts").click();
  for (const key of Object.keys(shortcuts) as Shortcut[])
    await expect(p.locator(".key-list")).toContainText(keyHint(key));
  await p.goBack();
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("[data-state=correct]")).toHaveCount(2);
  await p.goForward();
  await expect(field(p, "Typing font")).toHaveValue("Roboto Mono");
  await by(p, "Back to practice").click();
  await p.keyboard.type("me");
  await expect(p.locator("[data-state=correct]")).toHaveCount(4);
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("data-accent", "Rose");
  expect(await stored(p)).toMatchObject({ size: 26, font: "Roboto Mono" });
});
test("expert and master reject errors without adding failed scores to an account", async ({ page: p }) => {
  await registerTestUser(p);
  await custom(p, "red oak");
  await command(p, "expert");
  await p.keyboard.type("rex");
  await expect(p.locator(".results")).toHaveCount(0);
  await p.keyboard.press("Space");
  await expect(p.locator(".results h1")).toContainText("Challenge failed");
  await by(p, "Retry passage").click();
  await expect(p.locator(".belt")).toHaveText("red oak");
  await p.keyboard.type("rex");
  await p.keyboard.press("Backspace");
  await p.keyboard.type("d oak");
  await expect(p.locator(".results h1")).toContainText("Session complete");
  await p.keyboard.press("Alt+g");
  await p.keyboard.type("X");
  await expect(p.locator(".results h1")).toContainText("Master");
  await expect(p.locator(".failure")).toContainText("key");
  await by(p, "View stats").click();
  await expect(p.locator(".past button")).toHaveCount(1);
  await expect(p.locator(".past button")).toContainText("Expert");
});
test("drills, custom sizes, symbol and capitalization modifiers and retry", async ({ page: p }) => {
  await command(p, "words 17");
  await expect(p.locator(".options button[aria-pressed=true]")).toHaveText("17");
  await p.keyboard.press("Alt+s");
  await field(p, "Symbols").check();
  await field(p, "Capitalization").selectOption("Title case");
  await field(p, "Word count").fill("0");
  await field(p, "Word count").press("Enter");
  await expect(field(p, "Word count")).toHaveValue("17");
  await by(p, "Back to practice").click();
  await expect(p.locator(".belt")).toContainText(/^[A-Z]/);
  const text = await p.locator(".belt").textContent();
  expect(text!.split(" ")).toHaveLength(17);
  expect(text).toMatch(/[^ a-zA-Z]/);
  await p.keyboard.press("Alt+j");
  await expect(p.locator(".belt")).toHaveText(text!);
  for (const drill of drills) {
    await by(p, "More modes").click();
    await p.locator(".drill-grid").getByRole("button", { name: drill, exact: true }).click();
    await expect(p.locator(".exercise-option")).toContainText(drill);
    await expect(p.locator(".belt")).toHaveText(/^\S+(?: \S+){16}$/);
  }
  await p.keyboard.type((await p.locator(".belt").textContent())!);
  await expect(p.locator(".results h1")).toContainText("Shift");
  await expect(p.locator("dd").nth(2)).toHaveText("100%");
});
test("word lock, deferred text errors, mistake-only practice and custom repetition", async ({ page: p }) => {
  await command(p, "Custom text");
  await field(p, "Custom passage").fill("one two");
  await field(p, "Repeat passage").selectOption("2");
  await by(p, "Start practice").click();
  await expect(p.locator(".belt")).toHaveText("one two one two");
  await p.keyboard.press("Alt+s");
  await field(p, "Require correct word").check();
  await expect(field(p, "Require correct key")).not.toBeChecked();
  await field(p, "Error display").selectOption("Word");
  await p.keyboard.press("Escape");
  await p.keyboard.type("oxe");
  await expect(p.locator("[data-state=pending]")).toHaveCount(1);
  await p.keyboard.press("Space");
  await expect(p.locator(".correction-hint")).toBeVisible();
  await p.keyboard.press("Control+Backspace");
  await p.keyboard.type("one two one two");
  await by(p, "Practice mistakes (1)").click();
  await expect(p.locator(".belt")).toHaveText("one");
});
test("live metrics, paced practice, goals and commands", async ({ page: p }) => {
  await p.clock.install();
  await command(p, "time 45");
  await expect(p.locator("[data-progress]")).toHaveText("45s");
  await command(p, "pace 60");
  await command(p, "accuracy 95");
  await command(p, "consistency 70");
  await command(p, "volume 42");
  expect(await stored(p)).toMatchObject({
    duration: 45,
    pace: 60,
    accuracyGoal: 95,
    consistencyGoal: 70,
    volume: 0.42,
  });
  await p.keyboard.press("Alt+m");
  await custom(p, "abcdef");
  await p.keyboard.type("abc");
  await p.clock.fastForward(1000);
  await expect(p.locator(".pace-marker")).toBeVisible();
  for (const unit of speedUnits) {
    await p.keyboard.press("Alt+s");
    await field(p, "Live metric").selectOption(unit);
    await by(p, "Back to practice").click();
    await p.keyboard.type("d");
    await expect(p.locator(".speed")).toContainText(unit === "Accuracy" ? "100%" : unit);
    await p.keyboard.press("Backspace");
  }
  await p.keyboard.type("def");
  await expect(p.locator(".goal-line")).toContainText("95% accuracy");
  await expect(p.locator(".goal-line span")).toHaveCount(3);
});
test("all appearance and accessibility changes survive reload and do not distort compact layouts", async ({
  page: p,
}) => {
  await p.keyboard.press("Alt+s");
  for (const name of ["Hide key labels", "Dim upcoming words", "Reduce motion"]) await field(p, name).check();
  await field(p, "Blink when idle").uncheck();
  await field(p, "Line spacing").selectOption("Relaxed");
  await field(p, "Letter spacing").fill("3");
  await field(p, "Error display").selectOption("Underline");
  await field(p, "Typing font size").fill("36");
  for (const [width, height] of [
    [320, 640],
    [568, 320],
    [740, 520],
    [980, 680],
  ] as const) {
    await p.setViewportSize({ width, height });
    if (width <= 740) await field(p, "Jump to section").selectOption({ label: "Test configuration" });
    expect(await p.locator(".settings-page").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
      1,
    );
    await expect(by(p, "Back to practice")).toBeInViewport();
  }
  await by(p, "Back to practice").click();
  await p.reload();
  await expect(p.locator("html")).toHaveClass(/reduced/);
  await expect(p.locator(".stream")).toHaveCSS("letter-spacing", "3px");
  await expect(p.locator(".board .letter").first()).toBeHidden();
  await expect(p.locator(".caret")).toHaveCSS("animation-name", "none");
  await p.keyboard.press("Alt+b");
  await expect(p.locator(".board")).toBeHidden();
  await p.keyboard.press("Alt+b");
  await expect(p.locator(".board")).toBeVisible();
  await p.keyboard.press("Alt+t");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "Paper");
  await p.keyboard.press("Alt+p");
  await expect(by(p, "Words")).toHaveAttribute("aria-pressed", "true");
  expect(await stored(p)).toMatchObject({
    focusWord: true,
    lineHeight: "Relaxed",
    feedback: "Underline",
    blink: false,
  });
});

test("palette jumps to a settings section, rejects invalid values, and keyboard footer opens the same page", async ({
  page: p,
}) => {
  await command(p, "time 3");
  await expect(p.locator(".commands")).toContainText("outside");
  await p.keyboard.press("Escape");
  expect((await stored(p)).duration).toBe(30);
  await command(p, "shortcuts");
  await expect(p.getByRole("heading", { name: "Keyboard shortcuts and commands" })).toBeInViewport();
  await p.keyboard.press("Escape");
  await p.locator("footer").getByRole("button", { name: "QWERTY" }).click();
  await expect(field(p, "Keyboard guide")).toBeInViewport();
  await by(p, "Back to practice").click();
  await command(p, "custom text");
  await field(p, "Custom passage").fill("apple berry peach lime plum");
  await field(p, "Shuffle words").check();
  await p.keyboard.press("Control+Enter");
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect((await p.locator(".belt").textContent())!.split(" ").sort()).toEqual([
    "apple",
    "berry",
    "lime",
    "peach",
    "plum",
  ]);
});
