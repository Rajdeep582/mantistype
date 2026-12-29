import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { registerTestUser, headers } from "./account";
import { journal } from "../../src/learn/progress";

test("guest results repair an empty version-one queue and survive reload", async ({ page: p }) => {
  await p.goto("/");
  await p.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        localStorage.setItem("mantis.guest", "yes");
        const r = indexedDB.open("mantis.queue", 1);
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          r.result.close();
          resolve();
        };
      }),
  );
  await p.getByRole("button", { name: "More modes" }).click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("sunset");
  await p.getByRole("button", { name: "Start practice" }).click();
  await p.keyboard.type("sunset");
  await expect(p.locator(".results")).toBeVisible();
  const count = () =>
    p.evaluate(
      () =>
        new Promise<number[]>((resolve, reject) => {
          const r = indexedDB.open("mantis.queue");
          r.onerror = () => reject(r.error);
          r.onsuccess = () => {
            const db = r.result;
            if (!db.objectStoreNames.contains("pending")) {
              db.close();
              resolve([]);
              return;
            }
            const c = db.transaction("pending").objectStore("pending").index("owner").count("guest");
            c.onsuccess = () => resolve([db.version, c.result]);
            c.onerror = () => reject(c.error);
            db.close();
          };
        }),
    );
  await expect.poll(count).toEqual([2, 1]);
  await p.reload();
  expect(await count()).toEqual([2, 1]);
});
test("sync first restores newer cloud progress and rejects stale writes", async ({ page: p }) => {
  await p.goto("/");
  await registerTestUser(p);
  const { id } = await (await p.request.get("/api/session", { headers })).json();
  const auth = { ...headers, "X-Account": id };
  const value = { ...journal("guest"), updated: Date.now(), badges: ["Steady hands"] };
  const url = "/api/vault/progress";
  expect((await p.request.post(url, { headers: auth, data: { value } })).ok()).toBe(true);
  await p.goto("/account");
  await p.getByText("Sync & backup", { exact: true }).click();
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download account data" }).click();
  const file = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(file.cloud.progress).toEqual(value);
  expect(file.account.id).toBe(id);
  expect(Object.keys(file.account)).not.toContain("keys");
  expect(JSON.stringify(file)).not.toMatch(/passwordHash|sessionToken/);
  const box = p.getByLabel("Sync course progress");
  await box.click();
  await expect(box).toBeChecked();
  expect(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)!), "mt." + id + ".progress")).toEqual(
    value,
  );
  expect(
    (
      await p.request.post(url, {
        headers: auth,
        data: { value: { ...value, updated: value.updated - 1, badges: [] } },
      })
    ).status(),
  ).toBe(409);
  expect(await (await p.request.get(url, { headers: auth })).json()).toEqual(value);
  expect(
    (
      await p.request.post("/api/identity", {
        headers: auth,
        data: { handle: "", hidden: true, avatar: "", country: "", bio: "" },
      })
    ).ok(),
  ).toBe(true);
});
test("the first lesson guides the learner through home row and advances", async ({ page: p }) => {
  await p.goto("/learn");
  await p.getByText("Find home without looking", { exact: false }).first().click();
  await expect(p.locator(".trainer .keyboard")).toBeVisible();
  await expect(p.locator(".coach")).not.toBeEmpty();
  await p.locator(".lesson-frame").click();
  await p.keyboard.type("aaa sss ddd fff jjj kkk lll ;;;", { delay: 55 });
  await expect(p.getByRole("button", { name: /Next lesson/ })).toBeVisible();
  await p.keyboard.press("Enter");
  await expect(p.locator(".trainer h3")).not.toHaveText("Find home without looking");
  await expect(p.locator(".trainer .keyboard")).toBeVisible();
});

test("reading packs and private code work independently of the gated library", async ({ page: p }) => {
  await p.goto("/learn#books");
  await p.getByRole("button", { name: "Word packs & excerpts" }).click();
  await p.getByRole("button", { name: "French", exact: true }).click();
  await expect(p.locator(".trainer h3")).toHaveText("French");
  await p.goto("/learn/code");
  await p.getByText("Practice a local file", { exact: true }).click();
  const file = p.getByLabel("Local source file");
  await file.setInputFiles({ name: "bad.c", mimeType: "text/plain", buffer: Buffer.from([0]) });
  await expect(p.getByRole("alert")).toContainText("UTF-8");
  await file.setInputFiles({ name: "ok.c", mimeType: "text/plain", buffer: Buffer.from("int n;\n") });
  await expect(p.locator(".trainer h3")).toHaveText("C · private file");
  await p.locator(".lesson-frame").click();
  await p.keyboard.type("int n;", { delay: 70 });
  await expect(p.locator(".big-count")).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem("mt.guest.progress"))).toBeNull();
});

test("full geometry targets the numeric keypad, compact and JIS boards keep their bottom row aligned", async ({
  page: p,
}) => {
  for (const shape of ["Full", "JIS", "Compact"]) {
    await p.goto("/learn#" + (shape === "Full" ? "numpad" : "course"));
    await p.getByText("Training controls", { exact: true }).click();
    await p.getByLabel("Keyboard shape").selectOption(shape);
    await p
      .getByText(shape === "Full" ? "Home · 456" : "Find home without looking", { exact: false })
      .first()
      .click();
    const board = p.locator(".trainer svg.keyboard");
    await expect(board).toBeVisible();
    if (shape === "Full") {
      await expect(board.locator('[data-code^="Numpad"] .target')).toHaveCount(1);
      await expect(board.locator('[data-code="NumpadEnter"]')).toBeVisible();
    } else {
      const bottom = await board
        .locator('[data-code="Space"] .face')
        .evaluate((el) => (el as SVGGraphicsElement).getBBox().width);
      if (shape === "JIS") {
        expect(bottom).toBeLessThan(200);
        await expect(board.locator('[data-code="Convert"]')).toHaveAttribute(
          "transform",
          "translate(510 270)",
        );
      } else expect(bottom).toBeGreaterThan(440);
    }
    await p.getByRole("button", { name: "← Learn", exact: true }).click();
    await expect(p.getByText("Training controls", { exact: true })).toBeVisible();
  }
});

test("Paper palette resolves short hex and high contrast colors for download", async ({ page: p }) => {
  await p.goto("/settings");
  await p.locator(".theme-grid").getByRole("button", { name: "Paper", exact: true }).click();
  await p.getByLabel("High contrast", { exact: true }).check();
  await p.getByText("Custom colors · 16 palettes", { exact: true }).click();
  const palette = p.locator(".extras input[type=color]");
  await expect(palette).toHaveCount(7);
  await expect(palette.nth(1)).toHaveValue("#ffffff");
  expect(await palette.nth(3).inputValue()).toMatch(/^#5[0-9a-f]5[0-9a-f]5[0-9a-f]$/i);
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Export JSON", exact: true }).click();
  const colors = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(colors).toEqual(
    await palette.evaluateAll((inputs) => inputs.map((el) => (el as HTMLInputElement).value)),
  );
});
