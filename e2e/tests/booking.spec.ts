import { expect, test } from '@playwright/test';
import { bookViaApi, createEvent, login, USER } from './helpers';

test('a visitor is asked to log in before browsing events', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Explore events' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a user books tickets, sees them in My bookings, then cancels them', async ({ page, request }) => {
  const event = await createEvent(request, 'Booking', 40);
  await login(page, USER);

  await page.goto(`/events?q=${encodeURIComponent(event.name)}`);
  await page.getByRole('link', { name: event.name, exact: true }).click();
  await expect(page.getByRole('heading', { name: event.name })).toBeVisible();
  await expect(page.getByText('40 seats left').first()).toBeVisible();

  await page.getByRole('button', { name: 'Review booking' }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Confirm your booking' });
  await dialog.getByRole('button', { name: 'Add one ticket' }).click();
  await dialog.getByRole('button', { name: 'Confirm 2 tickets' }).click();

  await expect(page).toHaveURL(/\/booking\/success\//);
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
  const reference = (await page.getByText(/^EVN-[A-Z0-9]{8}$/).first().innerText()).trim();

  await page.getByRole('link', { name: 'View my bookings' }).click();
  const card = page.locator('div', { has: page.getByText(reference, { exact: true }) }).filter({ hasText: event.name }).last();
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('Booking cancelled').first()).toBeVisible();

  // Seats go back on sale.
  await page.goto(`/events/${event.id}`);
  await expect(page.getByText('40 seats left').first()).toBeVisible();
});

test('a sold-out event cannot be booked', async ({ page, request }) => {
  // Dedicated 2-seat event, sold out through the API, so the test never depends on seed data.
  const event = await createEvent(request, 'Soldout', 2);
  await bookViaApi(request, USER, event.id, 2, 49900);

  await login(page, USER);
  await page.goto(`/events?q=${encodeURIComponent(event.name)}`);
  const card = page.getByRole('article', { name: event.name });
  await expect(card.getByText('No seats left', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Book tickets' })).toBeDisabled();
});

test('a bad filter link shows a notice instead of crashing, and Clear filters recovers', async ({ page }) => {
  await login(page, USER);
  await page.goto('/events?startDate=not-a-date');
  await expect(page.getByRole('status', { name: 'Ignored filters' })).toContainText('start date');
  await page.getByRole('status', { name: 'Ignored filters' }).getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL(/\/events$/);
});

test('a regular user cannot open the admin area', async ({ page }) => {
  await login(page, USER);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/403$/);
});

test('filters chosen one right after another all stay applied', async ({ page, isMobile }) => {
  await login(page, USER);
  await page.goto('/events');
  await page.waitForLoadState('networkidle');
  // Phones keep the filters in a sheet; desktops show them inline.
  if (isMobile) await page.getByRole('button', { name: /^Filters/ }).click();
  const city = page.getByRole('combobox', { name: 'City' }).filter({ visible: true }).first();
  const options = await city.locator('option').allInnerTexts();
  await city.selectOption({ label: options.find((o) => /^Mumbai/.test(o))! });
  await page.waitForURL(/city=Mumbai/);
  // Click straight away, as a quick user would, before the page has re-rendered.
  await page.getByLabel('Only show events with seats left').filter({ visible: true }).first().click();
  await page.waitForURL(/available=true/);
  await page.waitForTimeout(500);
  expect(new URL(page.url()).searchParams.get('city')).toBe('Mumbai');
  expect(new URL(page.url()).searchParams.get('available')).toBe('true');
});
