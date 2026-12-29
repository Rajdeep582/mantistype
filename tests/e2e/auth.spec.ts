import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { headers } from "./account";

test("guest report stays public, saving is opt-in, sign-out locks records, sign-in restores them", async ({
  page: p,
}) => {
  const writes: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("/api/results")) writes.push(r.method());
  });
  const click = async (name: string) => p.getByRole("button", { name, exact: true }).click();
  const email = randomUUID() + "@example.test",
    password = "Abc1!x";
  await p.goto("/");
  await click("Stats");
  await expect(p.locator(".auth")).toBeVisible();
  await click("Continue as guest");
  await click("More modes");
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("sunset");
  await click("Start practice");
  await p.keyboard.type("sunset");
  await expect(p.locator(".results")).toBeVisible();
  await click("Key heatmap");
  await expect(p.locator(".heat")).toBeVisible();
  expect(writes).toEqual([]);
  await click("Sign in to save");
  await click("Register");
  await p.getByLabel("Display name").fill("Rowan");
  await p.getByLabel("Email").fill(email);
  const field = p.getByLabel("Password", { exact: true });
  await expect(field).toHaveAttribute("minlength", "6");
  await expect(field).toHaveAccessibleDescription(/uppercase letter.*number.*special character/);
  await field.fill(password);
  await p.getByLabel("Confirm password").fill(password + "a");
  await click("Create account");
  await expect(p.getByRole("alert")).toContainText("match");
  await p.getByLabel("Confirm password").fill(password);
  await click("Create account");
  await expect(p.locator(".toast")).toContainText("Result saved");
  await click("Stats");
  await expect(p.locator(".past button")).toHaveCount(1);
  await expect(p.locator(".identity")).toContainText("Rowan");
  await click("Sign out");
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator(".results")).toHaveCount(0);
  await click("Stats");
  await p.getByLabel("Email").fill(email.toUpperCase());
  await p.getByLabel("Password", { exact: true }).fill(randomUUID());
  await p.locator(".auth form .primary").click();
  await expect(p.getByRole("alert")).toContainText("incorrect");
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.locator(".auth form .primary").click();
  await expect(p.locator(".past button")).toHaveCount(1);
  await expect(p.locator(".identity")).toContainText("Rowan");
  await p.locator(".past button").click();
  await expect(p.locator(".results h1")).toContainText("Custom");
});
test("server isolates users and rejects unauthorized requests", async ({ browser, baseURL }) => {
  const a = await browser.newContext({ baseURL }),
    b = await browser.newContext({ baseURL });
  try {
    const data = {
      email: randomUUID() + "@example.test",
      password: "A1!" + randomUUID(),
      displayName: "Owner",
    };
    expect((await a.request.get("/api/results", { headers })).status()).toBe(401);
    expect((await a.request.post("/api/register", { data })).status()).toBe(403);
    const registered = await a.request.post("/api/register", { headers, data });
    const user = await registered.json();
    expect(Object.keys(user).sort()).toEqual(["displayName", "goal", "id"]);
    const cookie = (await a.cookies())[0]!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Strict");
    const h = { ...headers, "X-Account": user.id };
    const row = {
      id: randomUUID(),
      mode: "Words",
      detail: "10 words",
      date: Date.now(),
      wpm: 30,
      raw: 30,
      accuracy: 100,
      elapsed: 2000,
      backspaces: 0,
      consistency: 100,
      errors: 0,
      buckets: [{ raw: 5, net: 5, errors: 0 }],
      stats: [],
    };
    for (let i = 0; i < 2; i++)
      expect((await a.request.post("/api/imports", { headers: h, data: [row] })).ok()).toBe(true);
    expect((await b.request.post("/api/register", { headers, data })).status()).toBe(409);
    const other = await (
      await b.request.post("/api/register", {
        headers,
        data: { ...data, email: randomUUID() + "@example.test" },
      })
    ).json();
    const h2 = { ...headers, "X-Account": other.id };
    expect((await b.request.get("/api/results", { headers: h })).status()).toBe(401);
    expect((await b.request.get("/api/results/" + row.id, { headers: h2 })).status()).toBe(404);
    await b.request.delete("/api/results", { headers: h2, data: {} });
    const res = await a.request.get("/api/results", { headers: h });
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(await res.json()).toEqual([{...row,ranked:false,review:false,source:"private"}]);
    await a.request.post("/api/logout", { headers, data: {} });
    await a.addCookies([cookie]);
    expect((await a.request.get("/api/results", { headers: h })).status()).toBe(401);
  } finally {
    await a.close();
    await b.close();
  }
});
test("typing in account fields after a blur never advances the active test", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".belt span").first()).toBeVisible();
  await page.keyboard.type("t");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  await page.getByLabel("Email").pressSequentially("example@example.test");
  await page.getByLabel("Password", { exact: true }).pressSequentially("private input stays out");
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await expect(page.locator("[data-state=correct],[data-state=wrong]")).toHaveCount(1);
});

test("registration explains missing characters before sending credentials and resets on sign-in", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 700 });
  let attempts = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/register")) attempts++;
  });
  await p.goto("/");
  const click = (name: string) => p.getByRole("button", { name, exact: true }).click();
  await click("Sign in");
  await click("Register");
  await p.getByLabel("Display name").fill("Alex");
  await p.getByLabel("Email").fill(randomUUID() + "@example.test");
  const password = p.getByLabel("Password", { exact: true });
  const repeat = p.getByLabel("Confirm password");
  await password.pressSequentially("Ab1!a");
  expect(await password.evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true);
  for (const [value, missing] of [
    ["abc1!x", "uppercase"],
    ["Abcd!e", "number"],
    ["Abc123", "special"],
    ["Ab1   ", "special"],
  ] as const) {
    await password.fill(value);
    await repeat.fill(value);
    await click("Create account");
    await expect(p.getByRole("alert")).toContainText(missing);
  }
  expect(attempts).toBe(0);
  await click("Show password");
  await expect(password).toHaveAttribute("type", "text");
  await click("Switch to sign in");
  await expect(password).toHaveValue("");
  await expect(password).toHaveAttribute("type", "password");
  await expect(p.getByRole("alert")).toHaveCount(0);
  await expect(p.locator("#password-hint")).toHaveCount(0);
});
