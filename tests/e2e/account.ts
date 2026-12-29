import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
export const headers = { "X-Mantistype": "1" };
export async function registerTestUser(p: Page) {
  const data = {
    email: randomUUID() + "@example.test",
    displayName: "Practice",
    password: "A1!" + randomUUID(),
  };
  const r = await p.request.post("/api/register", { data, headers });
  expect(r.ok()).toBe(true);
  await p.reload();
  await expect(p.getByRole("button", { name: "Profile", exact: true })).toBeVisible();
  await expect(p.locator(".belt span").first()).toBeVisible();
  return data;
}
