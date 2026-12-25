import { test, expect } from "@playwright/test";
import { languages } from "../../src/settings";
import { headers, registerTestUser } from "./account";
test("one Windows key, two Shift labels and all eight languages on wide and compact screens", async ({
  page: p,
}) => {
  await p.goto("/");
  await expect(p.locator("[data-code=MetaLeft] .glyph")).toHaveCount(1);
  await expect(p.locator("[data-code=MetaRight]")).toHaveCount(0);
  await expect(p.locator("[data-code=Fn] text")).toHaveText("Fn");
  await expect(p.locator("[data-code^=Shift] text")).toHaveText(["Shift", "Shift"]);
  await p.getByRole("button", { name: "Code", exact: true }).click();
  await expect(p.locator(".options button")).toHaveText([...languages]);
  for (const language of languages) {
    await p.getByRole("button", { name: language, exact: true }).click();
    await expect(p.locator(".belt")).toContainText("↵");
    await expect(p.locator(".options [aria-pressed=true]")).toHaveText(language);
  }
  for (const width of [1151, 1200, 1280]) {
    await p.setViewportSize({ width, height: 768 });
    expect(await p.locator(".toolbar").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await p.setViewportSize({ width: 360, height: 740 });
  const picker = p.getByRole("combobox", { name: "Code language" });
  await expect(picker).toHaveValue("Bash");
  await picker.focus();
  await p.keyboard.press("z");
  await expect(p.locator("[data-state=wrong]")).toHaveCount(0);
  await picker.selectOption("C++");
  await p.reload();
  await expect(picker).toHaveValue("C++");
  await expect(p.locator(".belt")).toContainText("↵");
});
for (const signedIn of [false, true])
  test(
    "adaptive learns a corrected word and context " + (signedIn ? "after account reload" : "as a guest"),
    async ({ page: p }) => {
      await p.goto("/");
      if (signedIn) await registerTestUser(p);
      const click = (name: string) => p.getByRole("button", { name, exact: true }).click();
      await click("Words");
      await click("10");
      await expect(p.locator(".belt span").first()).toBeVisible();
      const text = (await p.locator(".belt").textContent())!;
      const words = text.split(" ");
      const start = words[0]!.length + 1;
      await p.keyboard.type(text.slice(0, start) + "!");
      await p.keyboard.press("Backspace");
      await p.keyboard.type(text.slice(start));
      await expect(p.locator(".results")).toBeVisible();
      await click("Next test");
      await click("Adaptive");
      await expect(p.locator(".belt")).toContainText(words.slice(0, 2).join(" "));
      if (signedIn) {
        await p.reload();
        await expect(p.locator(".belt")).toContainText(words.slice(0, 2).join(" "));
      }
      const drill = (await p.locator(".belt").textContent())!.split(" ");
      expect(drill).toHaveLength(10);
      expect(drill.filter((w) => w === words[1]).length).toBeGreaterThan(1);
    },
  );
test("session lifetime, login rotation and cross-tab sign-out close private stats", async ({
  page: p,
  context,
}) => {
  await p.goto("/");
  const data = await registerTestUser(p);
  const first = (await context.cookies())[0]!;
  const { email, password } = data;
  const login = await p.request.post("/api/login", { headers, data: { email, password } });
  expect(login.ok()).toBe(true);
  expect(Number(login.headers()["x-session-ttl"])).toBe(30 * 86400000);
  expect((await context.cookies())[0]!.value).not.toBe(first.value);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(other.locator(".identity")).toBeVisible();
  await p.getByRole("button", { name: "Profile", exact: true }).click();
  await p.getByRole("button", { name: "Sign out" }).click();
  await expect(other.locator(".identity")).toHaveCount(0);
  await expect(other.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await context.addCookies([first]);
  expect(await (await p.request.get("/api/session", { headers })).json()).toBeNull();
});
