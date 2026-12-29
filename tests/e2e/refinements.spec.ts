import { registerTestUser } from "./account";
import { test, expect, type Page } from "@playwright/test";
const by = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function custom(p: Page, text: string) {
  await by(p, "More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill(text);
  await by(p, "Start practice").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await expect(page.locator(".belt span").first()).toBeVisible();
});
test("changes all appearance controls in place, persists and restores them", async ({ page: p }) => {
  const dimensions = () =>
    p.evaluate(() => ({
      keyboard: document.querySelector("svg.keyboard")!.getBoundingClientRect().width,
      text: document.querySelector(".stream")!.getBoundingClientRect().width,
      size: getComputedStyle(document.querySelector(".stream")!).fontSize,
    }));
  const initial = await dimensions();
  expect(initial.keyboard).toBeGreaterThan(780);
  await p.keyboard.type("time");
  await p.mouse.move(1150, 45);
  await by(p, "Settings").click();
  const font = p.getByRole("combobox", { name: "Typing font", exact: true });
  await font.selectOption("Roboto Mono");
  await p.getByRole("slider", { name: "Typing font size" }).fill("32");
  await p.getByRole("slider", { name: "Keyboard size" }).fill("80");
  await p.getByRole("slider", { name: "Typing area width" }).fill("85");
  await by(p,"Back to practice").click();
  await expect(p.locator("[data-state=correct]")).toHaveCount(4);
  await expect(p.locator(".stream")).toHaveCSS("font-family", /Roboto Mono/);
  const changed = await dimensions();
  expect(changed.size).toBe("32px");
  expect(changed.keyboard / initial.keyboard).toBeCloseTo(0.8, 1);
  expect(changed.text / initial.text).toBeCloseTo(0.85, 1);
  await p.reload();
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect(await dimensions()).toEqual(changed);
  await by(p, "Settings").click();
  await by(p, "Restore defaults").click();
  await expect(font).toHaveValue("Geist Mono");
  await by(p,"Back to practice").click();
  expect(await dimensions()).toEqual(initial);
});
test("Caps Lock changes the Shift target without changing grading", async ({ page: p }) => {
  await custom(p, "Aa!");
  const press = async (key: string, code: string, on: boolean) => {
    await p.locator(".field textarea").evaluate(
      (el, { key, code, on }) => {
        for (const type of ["keydown", "keyup"]) {
          const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, code, key });
          Object.defineProperty(e, "getModifierState", { value: (m: string) => m === "CapsLock" && on });
          el.dispatchEvent(e);
        }
      },
      { key, code, on },
    );
  };
  await press("CapsLock", "CapsLock", true);
  await expect(p.locator("[data-code=CapsLock] .cap")).toHaveClass(/locked/);
  await by(p, "Restart").click();
  await expect(p.locator("[data-code=CapsLock] .cap")).toHaveClass(/locked/);
  await expect(p.locator(".cap.target")).toHaveCount(1);
  await expect(p.locator(".caps-note")).toBeVisible();
  await press("A", "KeyA", true);
  await expect(p.locator("[data-code=ShiftRight] .cap")).toHaveClass(/target/);
  await press("a", "KeyA", true);
  await expect(p.locator("[data-code=Digit1] .cap")).toHaveClass(/target/);
  await press("CapsLock", "CapsLock", false);
  await expect(p.locator(".caps-note")).toBeHidden();
  await expect(p.locator("[data-code=CapsLock] .cap")).not.toHaveClass(/locked/);
  await p.keyboard.type("!");
  await expect(p.locator("dd").nth(2)).toHaveText("100%");
});
test("transfers the Shift finger to the next key and clears held modifiers on blur", async ({ page: p }) => {
  await custom(p, "Ap!");
  await p.keyboard.down("Shift");
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(p.locator(".cap.down")).toHaveCount(0);
  await p.keyboard.up("Shift");
  await p.keyboard.type("A");
  await expect(p.locator(".finger.active[data-at=KeyP]")).toHaveCount(1);
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await p.keyboard.press("Shift");
  await expect(p.locator(".stage")).toHaveClass(/paused/);
  await p.keyboard.press("p");
  await expect(p.locator(".stage")).not.toHaveClass(/paused/);
  await expect(p.locator("[data-state=correct]")).toHaveCount(2);
});
test("coalesced backspace and retyping preserve correct highlighting across a word", async ({ page: p }) => {
  await custom(p, "cat dog sat");
  await p.keyboard.type("cat fog");
  await expect(p.locator("[data-state=wrong]")).toHaveCount(1);
  await p.locator(".field textarea").evaluate((el) => {
    for (const [key, code] of [
      ["Backspace", "Backspace"],
      ["d", "KeyD"],
      ["o", "KeyO"],
      ["g", "KeyG"],
    ] as const) {
      for (const type of ["keydown", "keyup"])
        el.dispatchEvent(
          new KeyboardEvent(type, {
            key,
            code,
            ctrlKey: key === "Backspace",
            cancelable: true,
            bubbles: true,
          }),
        );
    }
  });
  await expect(p.locator("[data-state=correct]")).toHaveCount(7);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await p.keyboard.type(" sat");
  await expect(p.locator("dd").nth(2)).toHaveText("93%");
});
test("accepts a 2,000-key rollover burst and keeps the visible text window bounded", async ({ page: p }) => {
  await custom(p, "as".repeat(1000) + "!");
  await p.locator(".field textarea").evaluate((el) => {
    for (let i = 0; i < 1000; i++) {
      for (const type of ["keydown", "keyup"])
        for (const key of ["a", "s"]) {
          el.dispatchEvent(
            new KeyboardEvent(type, {
              key,
              code: "Key" + key.toUpperCase(),
              cancelable: true,
              bubbles: true,
            }),
          );
        }
    }
  });
  await expect(p.locator("[data-code=Digit1] .cap")).toHaveClass(/target/);
  expect(await p.locator(".belt span").count()).toBeLessThan(500);
  await p.keyboard.type("!");
  await expect(p.locator("dd").nth(2)).toHaveText("100%");
  await by(p, "Key heatmap").click();
  await expect(p.locator("[data-code=KeyA] .cap")).toHaveAttribute("aria-label", /1000 attempts/);
  await expect(p.locator("[data-code=KeyS] .cap")).toHaveAttribute("aria-label", /1000 attempts/);
});
test("keeps upcoming lines populated across several timed refills", async ({ page: p }) => {
  await p.setViewportSize({ width: 1920, height: 1080 });
  for (let i = 0; i < 14; i++) {
    await p.keyboard.insertText("x".repeat(100));
    await p.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    const upcoming = await p.locator(".belt span:is([data-state=''], [data-state=current])").count();
    expect(upcoming).toBeGreaterThan(100);
  }
  await expect(p.locator("[data-progress]")).toHaveText(/\d+s/);
});
test("completes a multi-line code sample and starts a different one", async ({ page: p }) => {
  await by(p, "Code").click();
  await by(p, "Python").click();
  await expect(p.locator(".belt")).toContainText("↵");
  const target = (await p.locator(".belt").textContent())!;
  for (const c of target) {
    if (c === "↵") await p.keyboard.press("Enter");
    else await p.keyboard.type(c);
  }
  await expect(p.locator("dd").nth(2)).toHaveText("100%");
  await by(p, "Next test").click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  expect(await p.locator(".belt").textContent()).not.toBe(target);
});
test("finishes Words, Adaptive and Quotes, then reopens all three results", async ({ page: p }) => {
  await registerTestUser(p);
  for (const mode of ["Words", "Adaptive", "Quotes"]) {
    await by(p, mode).click();
    if (mode === "Words") await by(p, "10").click();
    if (mode === "Quotes") await by(p, "Short").click();
    await expect(p.locator(".belt span").first()).toBeVisible();
    const sample = (await p.locator(".belt").textContent())!;
    if (mode !== "Quotes") {
      expect(sample.split(" ")).toHaveLength(10);
      await expect(p.locator("[data-progress]")).toHaveText("0 / 10");
    }
    await p.keyboard.type(sample);
    await expect(p.locator("dd").nth(2)).toHaveText("100%");
    await by(p, "Next test").click();
    await expect(p.locator(".belt span").first()).toBeVisible();
  }
  await p.reload();
  for (let index = 0; index < 3; index++) {
    await by(p, "Stats").click();
    const rows = p.locator(".past button");
    await expect(rows).toHaveCount(3);
    await rows.nth(index).click();
    await expect(p.locator("dialog")).toHaveCount(0);
    await expect(p.locator("dd").nth(2)).toHaveText("100%");
    await expect(p.locator(".results h1")).toContainText(["Quotes", "Adaptive", "10 words"][index]!);
    await expect(p.locator(".weak button[aria-pressed=true]")).toHaveCount(0);
    if (index === 0) {
      await by(p, "Key heatmap").click();
      await p.locator(".weak button").first().click();
      await expect(p.locator(".weak button[aria-pressed=true]")).toHaveCount(1);
    }
  }
});
test("maximum sizing stays in bounds across monitor scales and small devices", async ({ page: p }) => {
  await by(p, "Settings").click();
  for (const input of await p.locator(".scale-control input").all()) await input.press("End");
  await p.getByRole("combobox", { name: "Typing font", exact: true }).selectOption("JetBrains Mono");
  await by(p,"Back to practice").click();
  await by(p, "Code").click();
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [667, 580],
    [768, 1024],
    [1024, 600],
    [1280, 720],
    [1366, 768],
    [1536, 864],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await p.setViewportSize({ width, height });
    const info = await p.evaluate(() => {
      const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const keys = rect(".keyboard"),
        footer = rect("footer");
      return {
        width: document.body.scrollWidth,
        height: document.body.scrollHeight,
        keyboard: keys.width,
        bottom: keys.bottom,
        footer: footer.top,
        right: keys.right,
        margin: keys.top - rect(".restart-line").bottom,
      };
    });
    expect(info.width).toBeLessThanOrEqual(width + 1);
    expect(info.height).toBeLessThanOrEqual(height + 1);
    expect(info.margin).toBeGreaterThanOrEqual(0);
    expect(info.bottom).toBeLessThanOrEqual(info.footer + 1);
    expect(info.right).toBeLessThanOrEqual(width);
    expect(info.keyboard).toBeGreaterThan(Math.min(300, width * 0.7));
  }
});
test("IME and shortcut guards keep modified input outside the practice stream", async ({ page: p }) => {
  await p.locator(".field textarea").evaluate((el) => {
    el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    for (const key of ["Escape", "k", "z"])
      el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ctrlKey: key === "k" }));
    el.dispatchEvent(new CompositionEvent("compositionend", { data: "t", bubbles: true }));
  });
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("[data-state=correct]")).toHaveCount(1);
  await p.keyboard.press("Alt+m");
  await p.keyboard.press("Alt+k");
  await p.keyboard.press("Alt+h");
  await expect(p.locator("dialog")).toContainText("Sign in to mantistype");
  await p.keyboard.press("Escape");
  await p.keyboard.type("ime");
  await expect(p.locator("[data-state=correct]")).toHaveCount(4);
});
