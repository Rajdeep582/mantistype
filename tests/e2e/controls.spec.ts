import { test, expect, type Page } from "@playwright/test";
import {
  themes,
  fonts,
  layouts,
  guides,
  switches,
  liveStats,
  dictionaries,
  keyboardSizes,
  textWidths,
  sizes,
} from "../../src/settings";
const by = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const field = (p: Page, name: string) => p.locator(".settings-page").getByLabel(name, { exact: true });
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem("keyflow.settings")!));
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => {
    throw err;
  });
  await page.goto("/");
  await expect(page.locator(".belt span").first()).toBeVisible();
});
test("theme swatches, type preview, shape, motion, contrast and stats are live and persisted", async ({
  page: p,
}) => {
  await by(p, "Settings").click();
  const panel = p.locator(".settings-page"),
    preview = panel.locator(".type-sample");
  for (const theme of themes) {
    const choice = panel.getByRole("button", { name: theme, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(panel.locator(".theme-grid [aria-pressed=true]")).toHaveCount(1);
    await expect(p.locator("html")).toHaveAttribute("data-theme", theme);
    expect((await stored(p)).theme).toBe(theme);
  }
  for (const font of fonts) {
    await field(p, "Typing font").selectOption(font);
    await expect(preview).toHaveCSS("font-family", new RegExp(font));
    await expect(p.locator(".stream")).toHaveCSS("font-family", new RegExp(font));
  }
  for (const shape of ["Block", "Bar", "Underline"]) {
    await field(p, "Caret shape").selectOption(shape);
    await expect(preview.locator("[data-shape]")).toHaveAttribute("data-shape", shape);
    await expect(p.locator(".caret")).toHaveAttribute("data-style", shape);
  }
  for (const motion of ["Crisp", "Fluid", "Instant"]) {
    await field(p, "Caret motion").selectOption(motion);
    expect((await stored(p)).motion).toBe(motion);
  }
  for (const stats of liveStats) {
    await field(p, "Live stats").selectOption(stats);
    await expect(p.locator("html")).toHaveAttribute("data-stats", stats);
  }
  await field(p, "High contrast").check();
  await by(p,"Back to practice").click();
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await p.reload();
  await expect(p.locator("html")).toHaveClass(/contrast/);
  await expect(p.locator(".belt span").first()).toBeVisible();
  await p.keyboard.type((await p.locator(".belt").textContent())!.slice(0, 3));
  await expect(p.locator(".stats")).toBeHidden();
  await p.keyboard.press("Alt+s");
  await expect(field(p, "Caret motion")).toHaveValue("Instant");
  await expect(field(p, "Typing font")).toHaveValue("Roboto Mono");
  await expect(field(p, "Caret shape")).toHaveValue("Underline");
  await by(p, "Restore defaults").click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "Obsidian");
  await expect(field(p, "High contrast")).not.toBeChecked();
  await by(p,"Back to practice").click();
  await expect(p.locator("[data-state=correct]")).toHaveCount(3);
});
test("each scale step updates the same preference and respects both limits", async ({ page: p }) => {
  await by(p, "Settings").click();
  for (const [label, key, values, unit] of [
    ["Typing font size", "size", sizes, "px"],
    ["Keyboard size", "keyboardSize", keyboardSizes, "%"],
    ["Typing area width", "textWidth", textWidths, "%"],
  ] as const) {
    const input = field(p, label);
    await input.press("Home");
    await input.press("ArrowLeft");
    for (const value of values) {
      await expect(input).toHaveAttribute("aria-valuetext", value + unit);
      expect((await stored(p))[key]).toBe(value);
      await input.press("ArrowRight");
    }
    await expect(input).toHaveValue(String(values.at(-1)));
  }
});
test("keyboard layout, physical ISO key, all guide styles, silhouettes and finger colors", async ({
  page: p,
}) => {
  await by(p, "Settings").click();
  for (const name of layouts) {
    await field(p, "Key layout").selectOption(name);
    await expect(p.locator(".keyboard [data-code]")).toHaveCount(61);
    expect((await stored(p)).layout).toBe(name);
  }
  await field(p,"Key layout").selectOption("QWERTZ");
  await expect(p.locator("[data-code=KeyY] text")).toHaveText("Z");
  await field(p, "ISO keyboard").check();
  await expect(p.locator("[data-code=IntlBackslash]")).toHaveCount(1);
  await field(p, "Finger style").selectOption("Silhouettes");
  await field(p, "Color by finger").check();
  await expect(p.locator(".finger.zoned")).toHaveCount(10);
  await expect(p.locator(".keyboard .outline")).toHaveCount(10);
  for (const guide of guides) {
    await field(p, "Keyboard guide").selectOption(guide);
    await by(p, "Back to practice").click();
    if (guide === "Hidden") await expect(p.locator(".board")).toBeHidden();
    else await expect(p.locator(".board")).toBeVisible();
    await by(p,"Settings").click();
    await expect(p.locator(".finger")).toHaveCount(guide === "Keys only" || guide === "Hidden" ? 0 : 10);
  }
  await by(p,"Back to practice").click();
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await p.reload();
  await expect(p.locator(".belt span").first()).toBeVisible();
  await expect(p.locator(".board")).toBeHidden();
  await p.keyboard.press("Alt+k");
  await expect(p.locator(".board")).toBeVisible();
  await expect(p.locator(".finger.zoned")).toHaveCount(10);
});
test("sound choices, volume boundaries, mute and error sound persist without changing practice", async ({
  page: p,
}) => {
  await by(p, "Settings").click();
  for (const sound of switches) {
    await field(p, "Switch sound").selectOption(sound);
    expect((await stored(p)).sound).toBe(sound);
  }
  for (const value of [0, 1, 0.42]) {
    await field(p, "Volume").fill(String(value));
    await expect(field(p, "Volume")).toHaveAttribute("aria-valuetext", Math.round(value * 100) + "%");
    await expect(field(p, "Mute sound")).not.toBeChecked();
  }
  await field(p, "Softer error sound").uncheck();
  await field(p, "Mute sound").check();
  await by(p,"Back to practice").click();
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await p.reload();
  await expect(by(p, "Enable sound")).toBeVisible();
  expect(await stored(p)).toMatchObject({
    muted: true,
    errorSound: false,
    sound: switches.at(-1),
    volume: 0.42,
  });
});
test("word lists, practice toggles, saved controls and scoped appearance restore", async ({ page: p }) => {
  for (const dictionary of dictionaries) {
    await p.locator(".lang-toggle").click();
    await p.locator("dialog .picker button").filter({ hasText: dictionary }).first().click();
    await expect(p.locator(".lang-toggle span")).toHaveText(dictionary);
  }
  await by(p, "Settings").click();
  for (const label of ["Require correct key", "Restart instantly with Tab", "Punctuation", "Numbers"])
    await field(p, label).check();
  await by(p, "Restore defaults").click();
  await by(p,"Back to practice").click();
  await expect(p.locator(".settings-page")).toHaveCount(0);
  await p.reload();
  await expect(p.locator(".belt")).toContainText(/\d/);
  await expect(p.locator(".belt")).toContainText(/[,?.!]/);
  expect(await stored(p)).toMatchObject({
    strict: true,
    instantTab: true,
    punctuation: true,
    numbers: true,
    dictionary: "English 2k",
  });
  await p.keyboard.type("!");
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
});
test("settings fit narrow screens, zoomed desktops and landscape without clipped controls", async ({
  page: p,
}) => {
  await by(p, "Settings").click();
  await field(p, "Typing font size").press("End");
  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [465, 740],
    [568, 320],
    [1024, 640],
    [1440, 900],
  ] as const) {
    await p.setViewportSize({ width, height });
    const overflow = await p.locator(".settings-page").evaluate((d) =>
      Array.from(d.querySelectorAll("label,select,.type-sample,.theme-grid button,.panel-title"))
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className || el.textContent?.slice(0, 20)),
    );
    expect.soft(overflow, String(width)).toEqual([]);
    await field(p, "Save new results").scrollIntoViewIfNeeded();
    await expect(by(p,"Back to practice")).toBeInViewport();
  }
});
