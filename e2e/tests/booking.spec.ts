import { expect, test } from '@playwright/test';
import { login, USER } from './helpers';

test('a visitor is asked to log in before browsing events', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Life');
  await page.getByRole('link', { name: 'Explore events' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a user books tickets, sees them in My bookings, then cancels them', async ({ page }) => {
  await login(page, USER);

  await page.goto('/events?q=Arena');
  await page.getByRole('link', { name: 'Arena Live: Monsoon Tour', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Arena Live: Monsoon Tour' })).toBeVisible();

  const seatsBefore = await page.getByText(/seats left/).first().innerText();

  await page.getByRole('button', { name: 'Review booking' }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Confirm your booking' });
  await dialog.getByRole('button', { name: 'Add one ticket' }).click();
  await dialog.getByRole('button', { name: 'Confirm 2 tickets' }).click();

  await expect(page).toHaveURL(/\/booking\/success\//);
  const reference = (await page.getByText(/^EVN-[A-Z0-9]{8}$/).first().innerText()).trim();

  await page.getByRole('link', { name: 'View my bookings' }).click();
  const card = page.locator('div', { has: page.getByText(reference, { exact: true }) }).filter({ hasText: 'Arena Live' }).last();
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('Booking cancelled')).toBeVisible();

  // Seats go back on sale.
  await page.goto('/events?q=Arena');
  await page.getByRole('link', { name: 'Arena Live: Monsoon Tour', exact: true }).click();
  await expect(page.getByText(/seats left/).first()).toHaveText(seatsBefore);
});

test('a sold-out event cannot be booked', async ({ page }) => {
  await login(page, USER);
  await page.goto('/events?q=IPL');
  const card = page.getByRole('article').filter({ hasText: 'No seats left' }).first();
  await expect(card.getByRole('button', { name: 'Book tickets' })).toBeDisabled();
});

test('a regular user cannot open the admin area', async ({ page }) => {
  await login(page, USER);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/403$/);
});
