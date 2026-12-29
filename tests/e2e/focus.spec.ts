import { expect, test, type Page } from "@playwright/test";

async function capsType(page: Page, text: string) {
  await page.locator(".field textarea").evaluate((input, text) => {
    for (const key of text.toUpperCase()) {
      for (const type of ["keydown", "keyup"]) {
        const event = new KeyboardEvent(type, {
          bubbles: true,
          cancelable: true,
          key,
          code: key === " " ? "Space" : "Key" + key,
        });
        Object.defineProperty(event, "getModifierState", { value: (name: string) => name === "CapsLock" });
        input.dispatchEvent(event);
      }
    }
  }, text);
}
test("Caps Lock in a 60s run grades the displayed letters and keeps the guide in sync", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1279, height: 535 });
  await p.goto("/");
  await p.getByRole("button", { name: "60s", exact: true }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
  const passage = (await p.locator(".belt").textContent())!;
  const prefix = passage.split(" ").slice(0, 4).join(" ") + " ";
  await capsType(p, prefix);
  await expect(p.locator(".cap.locked")).toHaveCount(1);
  await expect(p.locator(".cap.target")).toHaveCount(1);
  await expect(p.locator("[data-code=Key" + passage[prefix.length]!.toUpperCase() + "] .target")).toHaveCount(
    1,
  );
  await expect(p.locator("[data-state=correct]")).toHaveCount(prefix.length);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await capsType(p, passage[prefix.length] === "z" ? "a" : "z");
  await expect(p.locator("[data-state=wrong]")).toHaveCount(1);
  await p.keyboard.press("Backspace");
  await capsType(p, passage[prefix.length]!);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await expect(p.locator("[data-state=correct]")).toHaveCount(prefix.length + 1);
});
test("the first character swaps the toolbar for live pace until pointer movement", async ({ page: p }) => {
  await p.clock.install();
  await p.goto("/");
  await expect(p.locator(".belt")).toContainText("time");
  const toolbar = p.locator(".toolbar"),
    stats = p.locator(".stats"),
    field = p.locator(".stream");
  await expect(stats).toBeHidden();
  const idle = await toolbar.boundingBox();
  const before = await field.boundingBox();
  await p.keyboard.type("t");
  await expect(toolbar).toBeHidden();
  await expect(stats).toBeVisible();
  await expect(stats).not.toContainText(/acc|%/i);
  await expect(p.locator("[data-wpm]")).toHaveText("12");
  expect(await field.boundingBox()).toEqual(before);
  const active = await stats.boundingBox();
  expect(active!.y).toBeCloseTo(idle!.y, 0);
  expect(active!.x + active!.width / 2).toBeCloseTo(idle!.x + idle!.width / 2, 0);
  await p.keyboard.type("ime ");
  await expect(p.locator("[data-wpm]")).toHaveText("60");
  await p.clock.fastForward(6100);
  await expect(p.locator("[data-wpm]")).toHaveText("0");
  await expect(p.locator("[data-progress]")).toHaveText("24s");
  await expect(toolbar).toBeHidden();
  await expect(p.locator("header")).toHaveCSS("opacity", "0");
  await p.mouse.move(202, 82);
  await expect(toolbar).toBeVisible();
  await expect(p.locator("header")).toHaveCSS("opacity", "1");
  await expect(stats).toBeHidden();
  await p.keyboard.type("door ");
  await expect(toolbar).toBeHidden();
  await expect(p.locator("[data-wpm]")).toHaveText("12");
  await expect(p.locator("[data-state=correct]")).toHaveCount(10);
  expect(await field.boundingBox()).toEqual(before);
});
test("Words and Adaptive accept capitals with strict correction on and preserve final accuracy", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByRole("button", { name: "Settings", exact: true }).click();
  await p.getByLabel("Require correct key").check();
  await p.getByRole("button", { name: "Back to practice", exact: true }).click();
  for (const mode of ["Words", "Adaptive"]) {
    await p.getByRole("button", { name: mode, exact: true }).click();
    if (mode === "Words") await p.getByRole("button", { name: "10", exact: true }).click();
    await expect(p.locator(".belt span").first()).toBeVisible();
    const passage = (await p.locator(".belt").textContent())!;
    await capsType(p, passage);
    await expect(p.locator("dd").nth(2)).toHaveText("100%");
    await p.getByRole("button", { name: "Next test", exact: true }).click();
  }
});
test("Code still grades case and explains Caps Lock", async ({ page: p }) => {
  await p.goto("/");
  await p.getByRole("button", { name: "Code", exact: true }).click();
  await expect(p.locator(".belt")).toContainText("↵");
  const passage = (await p.locator(".belt").textContent())!;
  const firstLetter = passage.search(/[a-zA-Z]/);
  if (firstLetter > 0) await p.keyboard.type(passage.slice(0, firstLetter));
  await capsType(p, passage[firstLetter]!);
  await expect(p.locator(".caps-note")).toBeVisible();
  await expect(p.locator("[data-state=wrong]")).toHaveCount(1);
});
