import { expect, test } from '@playwright/test';
import { ADMIN, login } from './helpers';

test('an admin creates, edits, adds seats to and deletes an event', async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/admin$/);

  const code = `E2E-${Date.now().toString(36).toUpperCase()}`;
  const name = `E2E Rooftop ${code}`;

  await page.goto('/admin/events/new');
  await page.getByLabel('Event code').fill(code);
  await page.getByLabel('Event name').fill(name);
  await page.getByLabel('Venue').fill('Terrace Club, Pune');
  await page.getByLabel('Category').selectOption('MUSIC');
  await page.getByLabel('Date').fill('2099-02-14');
  await page.getByLabel('Start time').fill('19:30');
  await page.getByLabel('Ticket price (₹)').fill('799');
  await page.getByLabel('Total seats').fill('120');
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page).toHaveURL(/\/admin\/events$/);
  await page.getByPlaceholder('Search name, venue or code').fill(code);
  const row = page.getByRole('row').filter({ hasText: code });
  await expect(row).toContainText('₹799');

  // Edit the price.
  await row.getByRole('link', { name: `Edit ${name}` }).click();
  await page.getByLabel('Ticket price (₹)').fill('899');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('row').filter({ hasText: code })).toContainText('₹899');

  // Add seats.
  await page.getByRole('row').filter({ hasText: code }).getByRole('button', { name: `Add seats to ${name}` }).click();
  const addDialog = page.getByRole('dialog');
  await addDialog.getByRole('spinbutton').fill('30');
  await addDialog.getByRole('button', { name: /^Add 30 seats$/ }).click();
  await expect(page.getByRole('row').filter({ hasText: code })).toContainText('150');

  // Delete (no bookings, so it is allowed).
  await page.getByRole('row').filter({ hasText: code }).getByRole('button', { name: `Delete ${name}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByRole('row').filter({ hasText: code })).toHaveCount(0);
});
