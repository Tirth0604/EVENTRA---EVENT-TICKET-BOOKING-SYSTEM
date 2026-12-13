// Production-build performance on throttled networks (Chromium via Playwright, cold cache each run).
//   BASE=http://localhost:4174 USER_EMAIL=... USER_PASSWORD=... node scripts/perf-check.mjs
// Budget: on Lighthouse's mobile profile (slow 4G, 4x CPU) the largest paint must land within 4 s.
// Slow 3G (2 s round trips) is reported but not gated: a client-rendered app can't meet a web-vitals
// target there; the HTML loading shell is what keeps that screen from being blank.
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:4174';
const PROFILES = {
  // Lighthouse's mobile defaults ("slow 4G", 4x CPU slowdown)
  'Slow 4G, 4x CPU': { latency: 150, download: (1.6 * 1024 * 1024) / 8, upload: (750 * 1024) / 8, cpu: 4, budget: 4000 },
  // Chrome DevTools "Slow 3G"
  'Slow 3G': { latency: 2000, download: (400 * 1024) / 8, upload: (400 * 1024) / 8, cpu: 1, budget: null },
};

async function measure(browser, path, profile, signIn) {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true });
  const page = await context.newPage();
  if (signIn) {
    // Sign in unthrottled, then measure a cold load of the signed-in page.
    await page.goto(BASE + '/login');
    await page.getByLabel('Email').fill(process.env.USER_EMAIL);
    await page.getByLabel('Password', { exact: true }).fill(process.env.USER_PASSWORD);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL((u) => !u.pathname.endsWith('/login'));
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: profile.latency, downloadThroughput: profile.download, uploadThroughput: profile.upload });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
  let bytes = 0;
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  await page.addInitScript(() => {
    window.__lcp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForLoadState('networkidle', { timeout: 120_000 });
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
    lcp: window.__lcp,
    load: performance.getEntriesByType('navigation')[0].loadEventEnd,
  }));
  await context.close();
  return { ...m, kb: bytes / 1024 };
}

const browser = await chromium.launch();
let failed = false;
for (const [name, profile] of Object.entries(PROFILES)) {
  for (const [path, signIn] of [['/', false], ['/events', true]]) {
    const r = await measure(browser, path, profile, signIn);
    const ok = profile.budget === null || (r.lcp > 0 && r.lcp <= profile.budget);
    failed ||= !ok;
    console.log(`${name.padEnd(16)} ${path.padEnd(8)} FCP ${(r.fcp / 1000).toFixed(2)}s  LCP ${(r.lcp / 1000).toFixed(2)}s  load ${(r.load / 1000).toFixed(2)}s  ${r.kb.toFixed(0)} KB  ${profile.budget === null ? 'report only' : `${ok ? 'within' : 'OVER'} ${profile.budget / 1000}s budget`}`);
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
