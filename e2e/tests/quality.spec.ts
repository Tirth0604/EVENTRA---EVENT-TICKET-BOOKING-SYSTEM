import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, bookViaApi, createEvent, login, USER } from './helpers';

async function noAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 200)}`).slice(0, 3).join(', ')}`)).toEqual([]);
}

test.describe('accessibility (axe, WCAG 2.1 AA)', () => {
  for (const path of ['/', '/login', '/register', '/terms', '/privacy', '/support']) {
    test(`public page ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await noAxeViolations(page);
    });
  }

  test('signed-in pages: events, event detail with booking dialog, bookings, account', async ({ page, request }) => {
    const event = await createEvent(request, 'A11y', 30);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await login(page, USER);
    for (const path of ['/events', `/events/${event.id}`, '/bookings', '/account']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await noAxeViolations(page);
    }
    await page.goto(`/events/${event.id}`);
    await page.getByRole('button', { name: 'Review booking' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // let the fade-in finish: axe measures contrast at the current opacity
    await expect.poll(() => page.getByRole('dialog').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await noAxeViolations(page);
  });
});

test('keyboard only: open an event from the list and reach the booking dialog', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'keyboard journey is a desktop check');
  const event = await createEvent(request, 'Keys', 10);
  await login(page, USER);
  await page.goto(`/events?q=${encodeURIComponent(event.name)}`);
  const link = page.getByRole('link', { name: event.name, exact: true });
  await expect(link).toBeVisible();
  for (let i = 0; i < 60 && !(await link.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: event.name })).toBeVisible();
  const review = page.getByRole('button', { name: 'Review booking' }).filter({ visible: true }).first();
  await review.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Confirm your booking' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('200% zoom (half-size viewport): pages reflow without horizontal scrolling', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop zoom check');
  await page.setViewportSize({ width: 720, height: 450 }); // 1440x900 at 200%
  await login(page, USER);
  for (const path of ['/events', '/bookings', '/account', '/terms']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
  }
});

test('offline: a booking page says the connection dropped and recovers on retry', async ({ page, context, request }) => {
  const event = await createEvent(request, 'Offline', 10);
  await bookViaApi(request, USER, event.id, 1, 49900);
  await login(page, USER);
  await page.goto('/bookings');
  const link = page.getByRole('link', { name: event.name }).first();
  await expect(link).toBeVisible();
  await context.setOffline(true);
  await link.click(); // in-app navigation: the booking request fails with no network
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(event.name).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeHidden();
});

// WCAG 1.4.10 Reflow: content must fit 320 CSS px without horizontal scrolling.
test('narrow phones (320, 375, 390 px): no horizontal scrolling for customers or admins', async ({ page, browser, isMobile }) => {
  test.skip(isMobile, 'viewport set explicitly');
  const overflowAt = async (p: typeof page, paths: string[]) => {
    const out: string[] = [];
    for (const width of [320, 375, 390]) {
      await p.setViewportSize({ width, height: 800 });
      for (const path of paths) {
        await p.goto(path);
        await p.waitForLoadState('networkidle');
        const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (o > 0) out.push(`${path} @${width}px +${o}px`);
      }
    }
    return out;
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, USER);
  const customer = await overflowAt(page, ['/events', '/bookings', '/account']);
  const adminPage = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await login(adminPage, ADMIN);
  const admin = await overflowAt(adminPage, ['/admin', '/admin/events', '/admin/events/new']);
  expect([...customer, ...admin]).toEqual([]);
});

test('intro: the first Tab reaches "Skip intro", never a control hidden under the overlay', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard check');
  await page.goto('/');
  const skip = page.getByRole('button', { name: 'Skip intro' });
  await skip.waitFor();
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
});

test('dialogs return focus to the control that opened them', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard check');
  const event = await createEvent(request, 'Focus', 10);
  await bookViaApi(request, USER, event.id, 1, 49900);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, USER);
  await page.goto(`/events/${event.id}`);
  const review = page.getByRole('button', { name: 'Review booking' }).filter({ visible: true }).first();
  await review.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Confirm your booking' }).waitFor();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(review).toBeFocused();

  await page.goto('/bookings');
  const cancel = page.getByRole('button', { name: 'Cancel booking' }).first();
  await cancel.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep booking' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(cancel).toBeFocused();
});

test('pages do not shift layout while loading (CLS under 0.1, three cold loads each)', async ({ browser, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  test.setTimeout(180_000);
  const signedInCtx = await browser.newContext();
  await login(await signedInCtx.newPage(), USER);
  const signedIn = await signedInCtx.storageState();
  await signedInCtx.close();
  const results: string[] = [];
  for (const [path, state] of [['/', undefined], ['/login', undefined], ['/register', undefined], ['/terms', undefined], ['/events', signedIn], ['/bookings', signedIn]] as const) {
    let worst = 0;
    for (let run = 0; run < 3; run++) {
      const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, storageState: state });
      await ctx.addInitScript(() => {
        (window as unknown as { cls: number }).cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await ctx.newPage();
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);
      worst = Math.max(worst, await page.evaluate(() => (window as unknown as { cls: number }).cls));
      await ctx.close();
    }
    if (worst >= 0.1) results.push(`${path}: ${worst.toFixed(3)}`);
  }
  expect(results).toEqual([]);
});

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} theme: booking states and notices meet contrast (incl. danger buttons, cancelled tickets)`, async ({ browser, request, isMobile }) => {
    test.skip(isMobile, 'covered on desktop');
    const event = await createEvent(request, theme === 'light' ? 'LtCont' : 'DkCont', 10);
    await bookViaApi(request, USER, event.id, 1, 49900);
    const ctx = await browser.newContext({ reducedMotion: 'reduce', colorScheme: theme });
    await ctx.addInitScript((t) => localStorage.setItem('eventra-theme', t), theme);
    const page = await ctx.newPage();
    await login(page, USER);
    await page.goto('/events?startDate=not-a-date');
    await page.getByRole('status', { name: 'Ignored filters' }).waitFor();
    await page.waitForLoadState('networkidle');
    // event cards fade in (opacity is kept even with reduced motion); measure the settled page
    await expect.poll(() => page.locator('article').first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await noAxeViolations(page);
    await page.goto('/bookings');
    await page.waitForLoadState('networkidle');
    await noAxeViolations(page);
    const href = await page.locator('a[href^="/bookings/"]', { hasText: event.name }).first().getAttribute('href');
    await page.goto(href!);
    await page.getByRole('button', { name: 'Cancel booking' }).waitFor();
    await noAxeViolations(page); // danger button
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await page.getByRole('alertdialog').waitFor();
    await page.waitForTimeout(400);
    await noAxeViolations(page); // danger confirm in the dialog
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await page.waitForLoadState('networkidle');
    await noAxeViolations(page); // cancelled ticket
    await ctx.close();
  });
}
