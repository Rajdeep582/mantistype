import { test, expect, type Page } from "@playwright/test";
import { layout } from "../../src/engine/layout";
async function custom(p: Page, text: string) {
  await p.goto("/");
  await p.getByRole("button", { name: "More modes" }).click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill(text);
  await p.getByRole("button", { name: "Start practice" }).click();
  await expect(p.locator(".belt span").first()).toBeVisible();
}
test("every printable US key plus Enter registers, highlights and releases synchronously", async ({
  page: p,
}) => {
  const text = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join("") + "\n";
  await custom(p, "A" + text + "end");
  const keys = layout("QWERTY").chars;
  const events = [...("A" + text)].map((key) => ({ key, ...keys.get(key)! }));
  const errors = await p.locator(".field textarea").evaluate((el, events) => {
    const issues: string[] = [];
    const has = (code: string, state: string) =>
      document.querySelector('[data-code="' + code + '"] .cap.' + state);
    const send = (type: string, key: string, code: string, shiftKey = false) =>
      el.dispatchEvent(new KeyboardEvent(type, { key, code, shiftKey, bubbles: true, cancelable: true }));
    for (const { key, code, shift } of events) {
      if (!has(code, "target") || (shift && !has(shift, "target"))) issues.push("target " + key);
      if (shift) send("keydown", "Shift", shift, true);
      const value = key === "\n" ? "Enter" : key;
      send("keydown", value, code, !!shift);
      if (!has(code, "down") || has(code, "miss")) issues.push("press " + key);
      send("keyup", value, code, !!shift);
      if (shift) send("keyup", "Shift", shift);
      if (document.querySelector(".cap.down")) issues.push("release " + key);
    }
    return issues;
  }, events);
  expect(errors).toEqual([]);
  await p.keyboard.type("end");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("real browser key events for punctuation, digits, letters and Enter score correctly", async ({
  page: p,
}) => {
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(126 - i)).join("");
  await custom(p, ascii + "\nEnd");
  await p.keyboard.type(ascii);
  await p.keyboard.press("Enter");
  await p.keyboard.type("End");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("early Space skips to the next key, Backspace restores the prefix, and repeats do not skip twice", async ({
  page: p,
}) => {
  await custom(p, "garden tree leaf");
  await p.keyboard.type("gxx");
  await p.keyboard.down("Space");
  await p.keyboard.down("Space");
  await p.keyboard.up("Space");
  await expect(p.locator("[data-code=KeyT] .cap")).toHaveClass(/target/);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(2);
  await expect(p.locator("[data-state=skipped]")).toHaveCount(3);
  await expect(p.locator("[data-state=current]")).toHaveCount(4);
  await p.keyboard.press("Backspace");
  await expect(p.locator("[data-code=KeyD] .cap")).toHaveClass(/target/);
  await expect(p.locator("[data-state=skipped]")).toHaveCount(0);
  await p.keyboard.press("Space");
  await p.keyboard.type("tree leaf");
  await expect(p.locator(".results")).toContainText("4 errors");
  await expect(p.locator(".results dd").nth(2)).toHaveText("71%");
});
test("mobile Space waits for a character and skips the remainder of a word", async ({ page: p }) => {
  await custom(p, "👩‍💻a  tree leaf");
  await p.locator(".field textarea").evaluate((el) => {
    el.dispatchEvent(
      new InputEvent("beforeinput", { inputType: "insertText", data: " ", bubbles: true, cancelable: true }),
    );
  });
  await expect(p.locator("[data-state=skipped]")).toHaveCount(0);
  await p.locator(".field textarea").evaluate(el=>el.dispatchEvent(new InputEvent("beforeinput",{inputType:"insertText",data:"👩‍💻 ",bubbles:true,cancelable:true})));
  await expect(p.locator("[data-code=KeyT] .cap")).toHaveClass(/target/);
  await expect(p.locator("[data-state=skipped]")).toHaveCount(1);
  await p.keyboard.type("tree l");
  await p.keyboard.press("Space");
  await expect(p.locator(".results")).toContainText("2 errors");
  await expect(p.locator(".results dd").nth(2)).toHaveText("78%");
});
test("Ctrl Backspace preserves the previous word across an incorrectly typed space", async ({ page: p }) => {
  await custom(p, "green leaf tree");
  await p.keyboard.type("greenxleaf");
  await p.keyboard.press("Control+Backspace");
  await expect(p.locator("[data-state=correct]")).toHaveCount(5);
  await expect(p.locator("[data-state=wrong]")).toHaveCount(1);
  await expect(p.locator("[data-code=KeyL] .cap")).toHaveClass(/target/);
});
test("one physical held letter counts once, repeated Backspace still erases", async ({ page: p }) => {
  await custom(p, "abbbc");
  await p.keyboard.down("a");
  await p.keyboard.down("a");
  await p.keyboard.up("a");
  await p.keyboard.type("bbb");
  await expect(p.locator("[data-state=correct]")).toHaveCount(4);
  await p.keyboard.down("Backspace");
  await p.keyboard.down("Backspace");
  await p.keyboard.up("Backspace");
  await expect(p.locator("[data-state=correct]")).toHaveCount(2);
  await p.keyboard.type("bbc");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("IME, Unicode graphemes, mobile deletion and replacement input", async ({ page: p }) => {
  await custom(p, "é🇮🇳👩‍💻!");
  await p.locator(".field textarea").evaluate((el) => {
    const input = (inputType: string, data: string | null) =>
      el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType, data }));
    input("insertText", "e\u0301🇮🇳");
    input("deleteContentBackward", null);
    input("insertText", "🇮🇳👩‍💻");
  });
  await expect(p.locator("[data-state=correct]")).toHaveCount(3);
  await p.keyboard.type("!");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("unmodified navigation and browser shortcuts never affect an active attempt", async ({ page: p }) => {
  await custom(p, "hello world");
  await p.keyboard.type("he");
  for (const key of [
    "ArrowLeft",
    "ArrowRight",
    "Home",
    "End",
    "Control+a",
    "Control+c",
    "Delete",
    "Alt",
    "Meta",
    "Shift",
    "Control",
  ])
    await p.keyboard.press(key);
  await p.keyboard.type("llo world");
  await expect(p.locator(".results dd").nth(2)).toHaveText("100%");
});
test("strict correction consumes only the matching character and the final report retains all attempts", async ({
  page: p,
}) => {
  await custom(p, "abb");
  await p.keyboard.press("Alt+s");
  await p.getByLabel("Require correct key").check();
  await p.keyboard.press("Escape");
  await p.keyboard.type("xaybb");
  await expect(p.locator(".results dd").nth(2)).toHaveText("60%");
  await expect(p.locator(".results")).toContainText("2 errors");
});
