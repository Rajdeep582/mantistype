import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { registerTestUser, headers } from "./account";
test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
const tabs = ["Course", "Weak keys", "Workouts", "Code", "Numpad", "Books", "Games", "Progress"];
const nav = (p: Page, name: string) =>
  p.getByRole("navigation", { name: "Practice sections" }).getByRole("link", { name, exact: true });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function open(p: Page, name: string) {
  await nav(p, name).click();
  await expect(nav(p, name)).toHaveAttribute("aria-current", "page");
  await expect(p.locator(".workspace h2").first()).toBeVisible();
}
async function axe(p: Page, title: string) {
  const { violations } = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(
      violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]),
      title,
    )
    .toEqual([]);
}
test("studio tabs and contextual controls remain reachable across responsive breakpoints", async ({
  page: p,
}) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/learn");
  for (const name of ["Library", "Together", "Exams"])
    await expect(p.getByRole("button", { name: new RegExp(name + ".*Coming Soon") })).toBeDisabled();
  for (const name of tabs) {
    await open(p, name);
    if (name !== "Progress") {
      const details = p.locator(".controls");
      if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
      await expect(details.locator("select").first()).toBeVisible();
    }
    for (const width of [320, 390, 768, 1024, 1366, 1920, 2560]) {
      await p.setViewportSize({ width, height: width === 1366 ? 768 : 850 });
      const geometry = await p.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const targets = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".workspace input,.workspace select,.workspace button,.workspace textarea",
          ),
        );
        return [
          document.documentElement.scrollWidth - w,
          targets
            .filter((el) => {
              const b = el.getBoundingClientRect();
              return b.width > 0 && (b.left < -1 || b.right > w + 1);
            })
            .map((el) => el.id || el.textContent?.slice(0, 20)),
        ];
      });
      expect.soft(geometry, name + " at " + width).toEqual([0, []]);
    }
  }
  expect(errors).toEqual([]);
});
test("direct section and account URLs keep the settings return destination", async ({ page: p }) => {
  await p.goto("/learn/code");
  await expect(nav(p, "Code")).toHaveAttribute("aria-current", "page");
  await p.getByRole("link", { name: "Settings" }).click();
  await button(p, "Back to Learn").click();
  await expect.soft(nav(p, "Code")).toHaveAttribute("aria-current", "page");
  await p.goto("/account/");
  await p.getByRole("link", { name: "Settings" }).click();
  await expect(button(p, "Back to account")).toBeVisible();
});
test("a direct Learn section survives a settings round trip and browser history", async ({ page: p }) => {
  await p.goto("/learn#workouts");
  await open(p, "Weak keys");
  await p.goBack();
  await expect(nav(p, "Workouts")).toHaveAttribute("aria-current", "page");
  await p.goForward();
  await expect(nav(p, "Weak keys")).toHaveAttribute("aria-current", "page");
  await p.getByRole("link", { name: "Settings" }).click();
  await button(p, "Back to Learn").click();
  await expect(nav(p, "Weak keys")).toHaveAttribute("aria-current", "page");
});
test("workout clock pauses when the window loses focus and resumes on input", async ({ page: p }) => {
  await p.clock.install();
  await p.goto("/learn#workouts");
  await p.getByText("Read ahead", { exact: false }).first().click();
  await expect(p.locator(".lesson-input")).toBeFocused();
  await p.keyboard.type("t");
  await p.clock.fastForward(2000);
  await expect(p.locator(".trainer output")).toContainText(/4[23]s/);
  const remaining = (await p.locator(".trainer output").innerText()).split("s")[0];
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await p.clock.fastForward(9000);
  await expect.soft(p.locator(".trainer output")).toContainText(remaining + "s");
  await p.keyboard.type("y");
  await p.clock.fastForward(2000);
  await expect(p.locator(".trainer output")).toContainText(/4[01]s/);
});
test("game, keypad and workout exercises always return to the launching tab", async ({ page: p }) => {
  test.setTimeout(70000);
  await p.goto("/learn");
  for (const [tab, n] of [
    ["Games", 3],
    ["Numpad", 5],
    ["Workouts", 7],
  ] as const) {
    await open(p, tab);
    const cards = p.locator(".workspace .launch");
    await expect(cards).toHaveCount(n);
    for (let i = 0; i < n; i++) {
      await cards.nth(i).click();
      await expect(p.locator(".lesson-input")).toBeFocused();
      await expect(p.locator(".lesson-text span").first()).toBeVisible();
      await p.keyboard.press("Escape");
      await expect(nav(p, tab)).toHaveAttribute("aria-current", "page");
    }
  }
  await p.getByText("Free writing", { exact: true }).click();
  const draft = p.getByRole("textbox", { name: "Free writing" });
  await draft.fill("home");
  await expect(p.getByText(/^1 word ·/)).toBeVisible();
  await draft.fill("home row");
  await expect(p.getByText(/^2 words ·/)).toBeVisible();
});
test("a book can be paged, practiced and reopened at the selected position", async ({ page: p }) => {
  await p.goto("/learn#books");
  await p.locator(".tiles .launch").first().click();
  const page = p.locator(".studio-section input[type=number]").last();
  await page.fill("7");
  await page.press("Enter");
  await expect(page).toHaveValue("7");
  await p.locator(".studio-section .primary").last().click();
  await expect(p.locator(".trainer h3")).toContainText("· 7");
  await p.keyboard.press("Escape");
  await expect(page).toHaveValue("7");
  await button(p, "← Previous").click();
  await expect(page).toHaveValue("6");
  await button(p, "Next →").click();
  await expect(page).toHaveValue("7");
});
test("guest course and profile controls have accessible names and contrast", async ({ page: p }) => {
  test.setTimeout(110000);
  await p.goto("/learn");
  for (const name of tabs) {
    await open(p, name);
    if (name === "Course") await p.locator(".controls summary").click();
    await axe(p, name);
  }
  await open(p, "Course");
  await p.getByText("Find home without looking", { exact: false }).first().click();
  await expect(p.locator(".trainer")).toBeVisible();
  await axe(p, "Trainer");
  for (const path of ["/privacy", "/terms", "/account"]) {
    await p.goto(path);
    await expect(p.locator(".single h2")).toBeVisible();
    await axe(p, path);
  }
});
test("guest progress persists across refresh and explicit migration is isolated", async ({ page: p }) => {
  await p.goto("/learn#progress");
  const goal = p.locator(".workspace input[type=number]").first();
  await goal.fill("23");
  await goal.blur();
  await p.evaluate(() => {
    const key = "mt.guest.progress";
    const journal = JSON.parse(localStorage.getItem(key)!);
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    journal.days[today] = { ms: 60000, words: 30, xp: 20 };
    localStorage.setItem(key, JSON.stringify(journal));
  });
  await p.reload();
  await expect(goal).toHaveValue("23");
  await expect(p.getByText("1 active day · 1 minute", { exact: true })).toBeVisible();
  await p.goto("/");
  await registerTestUser(p);
  const user = await (await p.request.get("/api/session", { headers })).json();
  await p.goto("/account");
  await p.getByText("Local practice", { exact: true }).click();
  await button(p, "Copy guest learning progress").click();
  await expect(p.getByRole("status")).toContainText("Copied guest");
  const copied = await p.evaluate(
    (id) => ["guest", id].map((key) => JSON.parse(localStorage.getItem("mt." + key + ".progress")!).minutes),
    user.id,
  );
  expect(copied).toEqual([23, 23]);
  await p.goto("/learn#progress");
  await goal.fill("28");
  await goal.blur();
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem("mt.guest.progress")!).minutes)).toBe(23);
});
test("malformed stored course data cannot strand the learner", async ({ page: p }) => {
  await p.goto("/");
  await p.evaluate(() =>
    localStorage.setItem("mt.guest.progress", JSON.stringify({ marks: null, skills: {} })),
  );
  await p.goto("/learn");
  await expect(p.locator(".units")).toBeVisible();
  await expect(p.getByRole("alert")).toContainText(/progress|storage/i);
  await open(p, "Progress");
  const minutes = p.locator(".workspace input[type=number]").first();
  await minutes.fill("21");
  await minutes.blur();
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem("mt.guest.progress.damaged")!))).toEqual({
    marks: null,
    skills: {},
  });
  await p.reload();
  await expect(minutes).toHaveValue("21");
});
test("settings categories and back action are keyboard accessible at depth", async ({ page: p }) => {
  await p.goto("/settings");
  const headings = p.locator(".settings-page section button[aria-expanded]");
  await expect(headings).toHaveCount(12);
  for (const h of await headings.all()) {
    const state = await h.getAttribute("aria-expanded");
    await h.focus();
    await h.press("Enter");
    await expect(h).toHaveAttribute("aria-expanded", state === "true" ? "false" : "true");
    await h.press("Space");
    await expect(h).toHaveAttribute("aria-expanded", state!);
  }
  await expect(button(p, "Back to practice")).toBeInViewport();
  await p.keyboard.press("Escape");
  await expect(p).toHaveURL(/\/$/);
  await expect(p.locator(".belt span").first()).toBeVisible();
  await expect(p.getByRole("textbox", { name: "Type the passage" })).toBeFocused();
});

test("active mobile section follows deep links and resize", async ({ page: p }) => {
  await p.goto("/learn#progress");
  await expect(nav(p, "Progress")).toBeVisible();
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(nav(p, "Progress")).toBeInViewport({ ratio: 0.99 });
  await p.goto("/learn#course");
  await expect(nav(p, "Course")).toBeInViewport({ ratio: 0.99 });
});
test("course invitation never covers the keyboard", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  const tip = p.getByRole("link", { name: /New to touch typing/ });
  const sizes = [
    [1366, 768],
    [1440, 900],
    [768, 700],
    [390, 844],
    [360, 650],
  ] as const;
  const positions = new Map<number, number[]>();
  const footerRows = () =>
    p.locator("footer button").evaluateAll((buttons) =>
      buttons.map((button) => button.getBoundingClientRect().top),
    );
  await expect(tip).toBeVisible();
  await p.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 0.99 });
    const [a, b] = await Promise.all([tip.boundingBox(), p.locator(".keyboard").first().boundingBox()]);
    expect(a!.height).toBeGreaterThanOrEqual(24);
    expect(a!.y >= b!.y + b!.height || a!.y + a!.height <= b!.y).toBe(true);
    const overlaps = await tip.evaluate((link) => {
      const rect = link.getBoundingClientRect();
      return Array.from(document.querySelectorAll("footer button"))
        .filter((button) => {
          const other = button.getBoundingClientRect();
          return other.width && other.bottom > rect.top && other.left < rect.right && other.right > rect.left;
        })
        .map((button) => button.textContent);
    });
    expect(overlaps, String(width)).toEqual([]);
    positions.set(width, await footerRows());
  }
  await p.keyboard.press("a");
  await expect(tip).toBeHidden();
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await expect.poll(footerRows, { message: "stable footer at " + width }).toEqual(positions.get(width));
  }
});
test("short guided lines center with the guide on or off", async ({ page: p }) => {
  await p.goto("/learn");
  await p.locator(".units .launch").first().click();
  const line = p.locator(".lesson-text span");
  await expect(line.first()).toBeVisible();
  for (const visible of [true, false]) {
    const [first, last, frame] = await Promise.all([
      line.first().boundingBox(),
      line.last().boundingBox(),
      p.locator(".lesson-frame").boundingBox(),
    ]);
    expect.soft(Math.abs(first!.x + last!.x + last!.width - 2 * frame!.x - frame!.width)).toBeLessThan(4);
    if (visible) await button(p, "Keyboard").click();
  }
});
test("unrecognized stored training values cannot break exercise launch", async ({ page: p }) => {
  await p.goto("/");
  await p.evaluate(() =>
    localStorage.setItem("mt.guest.training", JSON.stringify({ zoom: -10, view: null, extraField: "v" })),
  );
  await p.goto("/learn#workouts");
  await p.locator(".controls summary").click();
  await expect.soft(p.locator("#training-zoom")).toHaveValue("100");
  await p.locator(".launch").first().click();
  await expect(p.locator(".lesson-text span").first()).toBeVisible();
});

test("a guest attempt stays local if a different tab signs in halfway through", async ({ page: p }) => {
  await p.goto("/");
  await button(p, "More modes").click();
  await p.getByRole("button", { name: /Custom text/ }).click();
  await p.getByLabel("Custom passage").fill("sunset");
  await button(p, "Start practice").click();
  await p.keyboard.type("sun");
  await expect(p.locator(".belt [data-state=correct]")).toHaveCount(3);
  const other = await p.context().newPage();
  await other.goto("/");
  await registerTestUser(other);
  await other.close();
  await p.bringToFront();
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(button(p, "Profile")).toBeAttached();
  const u = await (await p.request.get("/api/session", { headers })).json();
  await p.keyboard.type("set");
  await expect(p.locator(".results")).toBeVisible();
  await expect.soft(p.locator(".toast")).toContainText(/guest/i);
  const rows = await p.request.get("/api/history", {
    headers: { ...headers, "X-Account": u.id },
  });
  expect(await rows.json()).toEqual([]);
  await expect.poll(() => p.evaluate(() => localStorage.getItem("mt.guest.progress"))).not.toBeNull();
  expect(await p.evaluate((id) => localStorage.getItem("mt." + id + ".progress"), u.id)).toBeNull();
});
test("training controls surface storage failures and keep the in-memory choice", async ({ page: p }) => {
  await p.goto("/learn#workouts");
  await p.locator(".controls summary").click();
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota", "QuotaExceededError");
    };
  });
  await p.getByLabel("Hide errors").check();
  await expect(p.getByLabel("Hide errors")).toBeChecked();
  await expect(p.getByRole("alert")).toContainText(/storage|save/i);
});

test("account fields, cloud preferences and disabled sync survive a reload", async ({ page: p }) => {
  await p.goto("/");
  await registerTestUser(p);
  await p.goto("/account");
  const handle = p.getByLabel("Handle", { exact: true });
  await expect(p.getByText(/1 active device ·/)).toBeVisible();
  await handle.fill("Bad name");
  expect(await handle.evaluate((n: HTMLInputElement) => n.validity.patternMismatch)).toBe(true);
  await handle.fill("type-" + Math.random().toString(36).slice(2, 11));
  await p.getByLabel("Country", { exact: true }).fill("India");
  await button(p, "Save profile").click();
  await expect(p.getByRole("status")).toContainText("Profile saved");
  await p.reload();
  await expect(p.getByLabel("Country", { exact: true })).toHaveValue("India");
  await p.getByText("Sync & backup", { exact: true }).click();
  await button(p, "Upload preferences").click();
  await expect(p.getByRole("status")).toContainText("Settings uploaded");
  const sync = p.getByLabel("Sync course progress");
  await expect(sync).not.toBeChecked();
  // The toggle commits only after the asynchronous cloud reconciliation succeeds.
  await sync.click();
  await expect(p.getByRole("status")).toContainText("Learning progress synced");
  await expect(sync).toBeChecked();
  await expect(sync).toBeEnabled();
  await sync.uncheck();
  await expect(sync).not.toBeChecked();
  await p.reload();
  await p.getByText("Sync & backup", { exact: true }).click();
  await expect(sync).not.toBeChecked();
});

test("contextual training controls share validated values and preserve exercise-specific options", async ({
  page: p,
}) => {
  test.setTimeout(65000);
  await p.goto("/learn");
  const seen = new Set<string>();
  for (const name of ["Course", "Workouts", "Numpad", "Code"]) {
    await open(p, name);
    const controls = p.locator(".controls");
    await controls.locator("summary").click();
    for (const field of await controls.locator("select,input").all()) {
      const id = (await field.getAttribute("id"))!;
      if (seen.has(id)) continue;
      seen.add(id);
      const kind = await field.getAttribute("type");
      if (kind === "checkbox") {
        const checked = await field.isChecked();
        await field.click();
        await expect(field).toBeChecked({ checked: !checked });
      } else if (kind === "number") {
        const max = (await field.getAttribute("max"))!;
        await field.fill(String(Number(max) + 50));
        await field.blur();
        await expect(field).toHaveValue(max);
      } else {
        for (const value of await field.locator("option").allTextContents()) {
          await field.selectOption({ label: value });
          await expect(field).toHaveValue(value);
        }
      }
    }
  }
  expect([...seen].sort()).toEqual(
    "arcs blind burst comments confidence emulate flash gate geometry half indent lazy noTimer padOnly rest syntax tape tempo view voice zoom"
      .split(" ")
      .map((k) => "training-" + k)
      .sort(),
  );
  await p.reload();
  await p.locator(".controls summary").click();
  await expect(p.getByLabel("Text scale %")).toHaveValue("150");
  await expect(p.getByLabel("Reading window")).toHaveValue("Paragraph");
  await expect(p.getByLabel("Code indent")).toHaveValue("Auto");
  await expect(p.getByLabel("Highlight syntax")).not.toBeChecked();
  await open(p, "Numpad");
  await p.locator(".controls summary").click();
  await expect(p.getByLabel("Require keypad")).toBeChecked();
  await expect(p.getByLabel("Code indent")).toHaveCount(0);
});

test("shortcut hints track saved bindings and denied writes never create phantom setups", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/settings");
  const expand = p.getByText("Remap Alt shortcuts", { exact: true });
  const shortcut = p
    .locator(".extras details")
    .filter({ has: expand })
    .locator("label")
    .filter({ hasText: "Settings" })
    .locator("select");
  const reference = p.locator(".key-list div").filter({ has: p.getByText("Settings", { exact: true }) });
  await expand.click();
  await shortcut.selectOption("z");
  await expect(reference).toContainText("Alt + Z");
  await p.reload();
  await expand.click();
  await expect(shortcut).toHaveValue("z");
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota", "QuotaExceededError");
    };
  });
  await shortcut.selectOption("s");
  await expect(p.locator(".extras [role=status]")).toContainText(/storage/i);
  await expect(shortcut).toHaveValue("z");
  await expect(reference).toContainText("Alt + Z");
  await p.getByText("Saved setups", { exact: true }).click();
  await p.getByPlaceholder("Setup name").fill("denied");
  await button(p, "Save current").click();
  await expect(p.locator(".saved-setup")).toHaveCount(0);
  await expect(p.locator(".extras [role=status]")).toContainText(/setup/i);
  await button(p, "Reset shortcuts").click();
  await expect(reference).toContainText("Alt + S");
  expect(errors).toEqual([]);
});

test("leaving Settings keeps the displayed page aligned with a delayed history traversal", async ({ page: p }) => {
  await p.goto("/");
  await button(p, "Settings").click();
  const back = button(p, "Back to practice");
  await expect(back).toBeVisible();
  // Hold only the browser traversal. React is free to process both exit actions.
  await p.evaluate(() => {
    history.back = () => {
      const root = document.documentElement;
      root.dataset.traversals = String(Number(root.dataset.traversals || 0) + 1);
    };
  });
  await back.click();
  await back.click();
  await expect(p.locator("html")).toHaveAttribute("data-traversals", "1");
  await expect(p).toHaveURL(/\/settings$/);
  expect(await back.isVisible()).toBe(true);
  const prefix = (await p.locator(".belt").textContent())!.slice(0, 2);
  await p.keyboard.type(prefix);
  await p.keyboard.press("Escape");
  await p.evaluate(() => {
    Reflect.deleteProperty(history, "back");
    history.back();
  });
  await expect(p.locator(".settings-page")).toHaveCount(0);
  expect(new URL(p.url()).pathname).toBe("/");
  await expect(p.locator("[data-state=correct]")).toHaveCount(2);
  await expect(p.getByLabel("Search commands", { exact: true })).toBeVisible();
  await p.keyboard.press("Escape");
  await p.reload();
  await expect(p.locator(".belt span").first()).toBeVisible();
  await expect(p.getByRole("textbox", { name: "Type the passage" })).toBeFocused();
  await p.goForward();
  await expect(p).toHaveURL(/\/settings$/);
  await expect(back).toBeVisible();
  await p.reload();
  await expect(back).toBeVisible();
  await p.evaluate(() => {
    history.back = () => {};
  });
  await back.click();
  await p.reload();
  await expect(p).toHaveURL(/\/$/);
  await expect(p.getByRole("textbox", { name: "Type the passage" })).toBeFocused();
});
