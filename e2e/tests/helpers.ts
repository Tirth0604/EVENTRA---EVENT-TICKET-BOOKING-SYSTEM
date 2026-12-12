import { expect, type Page } from '@playwright/test';

/** Demo accounts created by `npm run db:seed` (values come from .env / .env.example). */
export const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@eventra.dev', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345' };
export const USER = { email: 'diya@eventra.dev', password: process.env.SEED_USER_PASSWORD ?? 'User@12345' };

export async function login(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}
