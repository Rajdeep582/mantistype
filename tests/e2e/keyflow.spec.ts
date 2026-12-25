import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SHOTS_DIR = resolve(process.cwd(), 'tests/e2e/screenshots');
mkdirSync(SHOTS_DIR, { recursive: true });

test.describe('Keyflow full verification suite', () => {
  test('idle obsidian & paper screenshots, zero external requests, zero CLS', async ({ page }) => {
    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));
    page.on('request', (req) => {
      const u = req.url();
      if (u.startsWith('http://') && !u.startsWith('http://127.0.0.1:4173')) {
        externalRequests.push(u);
      }
      if (u.startsWith('https://')) {
        externalRequests.push(u);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);

    // Measure CLS
    const cls = await page.evaluate(
      () =>
        new Promise<number>((res) => {
          let total = 0;
          const po = new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as Array<
              PerformanceEntry & { value?: number; hadRecentInput?: boolean }
            >) {
              if (!entry.hadRecentInput) total += entry.value ?? 0;
            }
          });
          po.observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => {
            po.disconnect();
            res(total);
          }, 250);
        }),
    );

    expect(cls).toBe(0);
    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);

    await page.screenshot({ path: resolve(SHOTS_DIR, '01-idle-obsidian.png') });

    // Switch to Paper light theme via Command Palette (Ctrl+K)
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.keyboard.type('Paper');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
    await page.screenshot({ path: resolve(SHOTS_DIR, '02-idle-paper.png') });
  });

  test('proves 0 React re-renders during a 50-character typing burst and captures mid-typing', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'keyflow:settings:v1',
        JSON.stringify({
          schemaVersion: 1,
          theme: 'obsidian',
          mode: 'custom',
          customText:
            'quiet hands discover natural velocity through calm rhythm and steady precision across every row',
        }),
      );
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(250);

    // Press first character to enter 'running' phase
    await page.keyboard.press('q');
    await page.waitForTimeout(120);

    const rendersAfterStart = Number(
      await page.locator('main.kf-shell').getAttribute('data-render-count'),
    );
    expect(rendersAfterStart).toBeGreaterThan(0);

    // Type 50 consecutive characters rapidly
    const burst = 'uiet hands discover natural velocity through calm ';
    for (const ch of burst) {
      await page.keyboard.press(ch === ' ' ? 'Space' : ch);
    }
    await page.waitForTimeout(100);

    const rendersAfterBurst = Number(
      await page.locator('main.kf-shell').getAttribute('data-render-count'),
    );
    expect(rendersAfterBurst).toBe(rendersAfterStart);

    // Chrome should be faded while actively typing
    await expect(page.locator('main.kf-shell')).toHaveAttribute('data-typing', 'true');

    // Hold next key briefly to capture active depression + anticipatory glow + reach arc
    await page.keyboard.down('r');
    await page.waitForTimeout(80);
    await page.screenshot({ path: resolve(SHOTS_DIR, '03-mid-typing.png') });
    await page.keyboard.up('r');

    expect(consoleErrors).toEqual([]);
  });

  test('verifies opposite-hand Shift, rollover, and Alt+K overlay toggle', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'keyflow:settings:v1',
        JSON.stringify({
          schemaVersion: 1,
          theme: 'obsidian',
          mode: 'custom',
          customText: 'Alpha Joy Calm',
        }),
      );
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(250);

    // 'A' is left pinky -> ShiftRight MUST have data-next="true"
    await expect(page.locator('g[data-code="KeyA"]')).toHaveAttribute('data-next', 'true');
    await expect(page.locator('g[data-code="ShiftRight"]')).toHaveAttribute('data-next', 'true');
    await page.screenshot({ path: resolve(SHOTS_DIR, '04-shift-uppercase.png') });

    // Rapid rollover: keydown B before keyup A
    await page.keyboard.down('KeyA');
    await page.keyboard.down('KeyB');
    await expect(page.locator('g[data-code="KeyA"]')).toHaveAttribute('data-pressed', 'true');
    await expect(page.locator('g[data-code="KeyB"]')).toHaveAttribute('data-pressed', 'true');
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyB');

    // Alt+K cycles full -> keys -> adaptive -> hidden -> full
    await page.keyboard.press('Alt+k'); // keys
    await page.keyboard.press('Alt+k'); // adaptive
    await page.keyboard.press('Alt+k'); // hidden
    await expect(page.locator('.kf-kb-dock')).toHaveAttribute('data-hidden', 'true');
    await page.keyboard.press('Alt+k'); // full
    await expect(page.locator('.kf-kb-dock')).toHaveAttribute('data-hidden', 'false');
  });

  test('completes session -> results heatmap -> IndexedDB persistence -> command palette shot', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'keyflow:settings:v1',
        JSON.stringify({
          schemaVersion: 1,
          theme: 'obsidian',
          mode: 'custom',
          customText: 'quiet keyflow focus',
        }),
      );
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(250);

    // Type phrase with 2 intentional errors to populate heatmap nicely
    const seq = [
      'q',
      'x',
      'Backspace',
      'u',
      'i',
      'e',
      't',
      ' ',
      'k',
      'e',
      'y',
      'z',
      'Backspace',
      'f',
      'l',
      'o',
      'w',
      ' ',
      'f',
      'o',
      'c',
      'u',
      's',
    ];
    for (const k of seq) {
      await page.keyboard.press(k === ' ' ? 'Space' : k);
      await page.waitForTimeout(105);
    }

    await expect(page.getByRole('region', { name: 'Session results' })).toBeVisible({
      timeout: 5000,
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(SHOTS_DIR, '05-results-heatmap.png') });

    // Confirm IndexedDB persistence across reload
    await page.reload();
    await page.waitForLoadState('networkidle');
    const savedCount = await page.evaluate(
      () =>
        new Promise<number>((res) => {
          const req = indexedDB.open('keyflow-db', 1);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('sessions', 'readonly');
            const c = tx.objectStore('sessions').count();
            c.onsuccess = () => res(c.result);
            c.onerror = () => res(0);
          };
          req.onerror = () => res(0);
        }),
    );
    expect(savedCount).toBeGreaterThanOrEqual(1);

    // Open Command Palette and screenshot
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(SHOTS_DIR, '06-command-palette.png') });
  });

  test('checks responsive viewports 768px..2560px with zero horizontal overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ];
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(120);
      const dims = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        kbClipped: (() => {
          const kb = document.querySelector('.kf-kb-svg')?.getBoundingClientRect();
          if (!kb) return false;
          return kb.left < -1 || kb.right > window.innerWidth + 1;
        })(),
      }));
      expect(dims.scrollW, `overflow at ${vp.width}px`).toBeLessThanOrEqual(dims.clientW);
      expect(dims.kbClipped, `clipped keyboard at ${vp.width}px`).toBe(false);
    }
  });

  test('handles 50 consecutive restarts cleanly with bounded DOM and memory', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const getNodes = () =>
      page.evaluate(() => ({
        keyGroups: document.querySelectorAll('.kf-key-group').length,
        carets: document.querySelectorAll('.kf-caret').length,
        totalNodes: document.querySelectorAll('*').length,
      }));

    const before = await getNodes();
    for (let i = 0; i < 50; i++) {
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(150);
    const after = await getNodes();

    expect(after.keyGroups).toBe(before.keyGroups);
    expect(after.carets).toBe(1);
    expect(Math.abs(after.totalNodes - before.totalNodes)).toBeLessThan(20);
  });

  test('loads 100% offline via Workbox Service Worker after initial visit', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173' });
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Wait for SW registration & activation
    const swReady = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    expect(swReady).toBe(true);

    // Reload once so SW controls page cleanly, then go offline
    await page.reload();
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);

    await page.reload();
    await expect(page.locator('main.kf-shell')).toBeVisible();
    await expect(page.locator('.kf-kb-svg')).toBeVisible();
    await expect(page.locator('.kf-char').first()).toBeVisible();

    await context.close();
  });
});
