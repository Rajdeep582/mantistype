import { registerTestUser } from "./account";
import { expect, test, type Page } from "@playwright/test";
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function custom(p: Page, text: string) {
  await button(p, "More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill(text);
  await button(p, "Start practice").click();
  await expect(p.locator("dialog")).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await expect(page.locator(".belt span").first()).toBeVisible();
});
test("the guide advances and releases within each input event, even between frames", async ({ page }) => {
  await custom(page, "feel good");
  await expect(page.locator(".keyboard .reach")).toHaveCount(0);
  const result = await page.locator(".field textarea").evaluate((input) => {
    const target = () =>
      document.querySelector(".keyboard .cap.target")?.parentElement?.getAttribute("data-code");
    const sequence = [target()];
    for (const key of ["f", "e", "e", "l", " ", "Backspace", "Backspace"]) {
      const code = key === " " ? "Space" : key === "Backspace" ? key : "Key" + key.toUpperCase();
      const send = (type: string) =>
        input.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, key, code }));
      send("keydown");
      sequence.push(target());
      send("keyup");
      if (document.querySelector(".keyboard .down")) throw new Error("A released key stayed lit");
    }
    return sequence;
  });
  expect(result).toEqual(["KeyF", "KeyE", "KeyE", "KeyL", "Space", "KeyG", "Space", "KeyL"]);
});
test("guide, rollover, corrections, Shift, Space and Tab restart", async ({ page: p }) => {
  await custom(p, "Ab !e");
  const key = (code: string) => p.locator("[data-code=" + code + "] .cap");
  await expect(key("ShiftRight")).toHaveClass(/target/);
  await expect(key("KeyA")).toHaveClass(/target/);
  await expect(p.locator(".finger.active")).toHaveCount(2);
  await p.keyboard.down("ShiftRight");
  await p.keyboard.down("A");
  await expect(key("KeyA")).toHaveClass(/down/);
  await p.keyboard.up("ShiftRight");
  await p.keyboard.down("b");
  await expect(key("KeyB")).toHaveClass(/down/);
  await expect(key("KeyA")).toHaveClass(/down/);
  await p.keyboard.up("b");
  await p.keyboard.up("A");
  await expect(key("Space")).toHaveClass(/target/);
  await expect(p.locator(".finger.active")).toHaveAttribute("data-at", "Space");
  await p.keyboard.press("Space");
  await expect(key("Digit1")).toHaveClass(/target/);
  await p.keyboard.down("x");
  await expect(key("KeyX")).toHaveClass(/miss/);
  await p.keyboard.up("x");
  await p.keyboard.down("Backspace");
  await expect(key("Backspace")).toHaveClass(/down/);
  await p.keyboard.up("Backspace");
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await expect(p.locator("[data-state=correct]")).toHaveCount(3);
  await p.keyboard.press("Alt+k");
  await expect(p.locator(".finger")).toHaveCount(0);
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await expect(p.locator("[data-state=correct]")).toHaveCount(0);
  await expect(p.locator(".toolbar")).toBeVisible();
  await expect(key("KeyA")).toHaveClass(/target/);
});
test("composition, strict correction and safe paste", async ({ page: p }) => {
  await custom(p, "猫aé");
  await p.keyboard.press("Escape");
  await p.getByLabel("Search commands").fill("require correct");
  await p.keyboard.press("Enter");
  await expect(p.locator("dialog")).toHaveCount(0);
  await p.keyboard.press("q");
  await expect(p.locator("[data-state=correct]")).toHaveCount(0);
  await p.locator(".field textarea").evaluate((field) => {
    field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "z", isComposing: true }));
    field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "猫" }));
  });
  await expect(p.locator("[data-state=correct]")).toHaveCount(1);
  await p.keyboard.press("a");
  await p.keyboard.insertText("é");
  await expect(p.locator("dd").nth(2)).toHaveText("75%");
});
test("session, heatmap, adaptive drill and persistence", async ({ page: p }) => {
  await registerTestUser(p);
  await custom(p, "zzz apple");
  await p.keyboard.type("xxx apple", { delay: 25 });
  await expect(p.locator(".results")).toBeVisible();
  await expect(p.locator("dd").nth(2)).toHaveText("67%");
  await button(p, "Key heatmap").click();
  await button(p, "Dwell").click();
  await expect(p.locator("[data-code=KeyZ] .cap")).toHaveAttribute("aria-label", /ms/);
  await button(p, "Practice weak keys").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect((await p.locator(".belt").textContent())!.split("z").length).toBeGreaterThan(3);
  await p.reload();
  await button(p, "Stats").click();
  await p.locator(".past button").first().click();
  await expect(p.locator("dd").nth(2)).toHaveText("67%");
  await p.keyboard.press("Enter");
  await expect(p.locator(".field")).toBeVisible();
});
test("preferences, mode controls and sound bursts", async ({ page: p }) => {
  await button(p, "Enable sound").click();
  await p.keyboard.type("time door first for work you easy was word name high near");
  await expect(p.locator("[data-state=correct]")).toHaveCount(57);
  await p.keyboard.press("Control+k");
  await p.getByLabel("Search commands").fill("paper");
  await p.keyboard.press("Enter");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "Paper");
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "Paper");
  await button(p, "Quotes").click();
  await expect(p.locator(".cap.target")).toHaveCount(2);
  await button(p, "Code").click();
  await button(p, "Rust").click();
  await expect(p.locator(".belt")).toContainText(/fn |struct /);
  await button(p, "More modes").click();
  await p.getByRole("button", { name: /Zen/ }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  const word = (await p.locator(".belt").textContent())!.split(" ")[0]!;
  await p.keyboard.type("!!!");
  await expect(p.locator("[data-state=correct]")).toHaveCount(0);
  await p.keyboard.press("Control+Enter");
  await expect(p.locator(".toast")).toContainText("Complete a word");
  await p.keyboard.type(word);
  await expect(p.locator("[data-progress]")).toHaveText("1 word");
  await p.keyboard.press("Control+Enter");
  await expect(p.locator(".results")).toBeVisible();
});
test("fits desktop, tablet and mobile widths", async ({ page: p }) => {
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [768, 1024],
    [1024, 640],
    [1280, 720],
    [1366, 768],
    [1280, 810],
    [1440, 900],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height });
    const box = await p.locator(".keyboard").boundingBox();
    expect(box!.width + box!.x).toBeLessThanOrEqual(width + 1);
    const [w, h] = await p.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight] as const);
    expect(w).toBeLessThanOrEqual(width);
    expect(h, "viewport " + width + "x" + height).toBeLessThanOrEqual(height + 1);
  }
});
test("production PWA reloads and finishes offline", async ({ page: p, context }) => {
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await p.reload();
  await expect(p.locator(".cap.target")).toBeVisible();
  await custom(p, "abc");
  await p.keyboard.type("abc");
  await expect(p.locator(".results")).toBeVisible();
  await button(p, "Practice weak keys").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
});
