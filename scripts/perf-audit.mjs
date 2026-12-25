import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

const metrics = await page.evaluate(async () => {
  const nav = performance.getEntriesByType('navigation')[0];
  const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;

  // Check interactive buttons have accessible labels
  const buttons = Array.from(document.querySelectorAll('button'));
  const unlabeledButtons = buttons.filter(
    (b) => !b.textContent?.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'),
  ).length;

  // Measure real keydown -> next animation frame (input-to-paint proxy) across 40 keys
  const deltas = [];
  const sampleChars = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmno';
  for (const ch of sampleChars) {
    const t0 = performance.now();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: ch, code: `Key${ch.toUpperCase()}`, bubbles: true }),
    );
    await new Promise((r) => requestAnimationFrame(r));
    deltas.push(performance.now() - t0);
    window.dispatchEvent(
      new KeyboardEvent('keyup', { key: ch, code: `Key${ch.toUpperCase()}`, bubbles: true }),
    );
  }
  deltas.sort((a, b) => a - b);
  const p50 = deltas[Math.floor(deltas.length * 0.5)] ?? 0;
  const p99 = deltas[Math.floor(deltas.length * 0.99)] ?? 0;

  const hasMain = Boolean(document.querySelector('main'));
  const hasLang = Boolean(document.documentElement.getAttribute('lang'));
  const hasTitle = Boolean(document.title);
  const hasAriaLive = Boolean(document.querySelector('[aria-live="polite"]'));

  return {
    domContentLoadedMs: Math.round(nav ? nav.domContentLoadedEventEnd : 0),
    loadMs: Math.round(nav ? nav.loadEventEnd : 0),
    fcpMs: Math.round(fcp),
    inputToFrameP50Ms: Number(p50.toFixed(2)),
    inputToFrameP99Ms: Number(p99.toFixed(2)),
    unlabeledButtons,
    hasMain,
    hasLang,
    hasTitle,
    hasAriaLive,
    heapUsedMb: performance.memory
      ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2))
      : null,
  };
});

await browser.close();
console.log(JSON.stringify({ ...metrics, consoleErrors }, null, 2));
