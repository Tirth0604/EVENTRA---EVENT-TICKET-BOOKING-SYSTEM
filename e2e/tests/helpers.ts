import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Demo accounts created by `npm run db:seed` (values come from .env / .env.example). */
export const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@eventra.dev', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345' };
export const USER = { email: 'diya@eventra.dev', password: process.env.SEED_USER_PASSWORD ?? 'User@12345' };

/** Unique per run, so tests never depend on (or collide with) seed data or earlier runs. */
export const RUN = Date.now().toString(36).toUpperCase();

export async function login(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password', { exact: true }).fill(who.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

const json = { 'Content-Type': 'application/json', 'X-Requested-With': 'eventra' };

export async function apiToken(request: APIRequestContext, who: { email: string; password: string }) {
  const res = await request.post('/api/auth/login', { headers: json, data: who });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).data.token as string;
}

/** A dedicated event for one test, created through the admin API. */
export async function createEvent(request: APIRequestContext, label: string, seats: number, price = 49900) {
  const token = await apiToken(request, ADMIN);
  const name = `E2E ${label} ${RUN}`;
  const res = await request.post('/api/events', {
    headers: { ...json, Authorization: `Bearer ${token}` },
    data: {
      eventCode: `E2E-${label.slice(0, 6).toUpperCase()}-${RUN}`.slice(0, 20),
      name, venue: 'Test Hall', city: 'Pune', category: 'MUSIC',
      startsAt: new Date(Date.now() + 30 * 86400_000).toISOString(), ticketPrice: price, totalSeats: seats,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { ...(await res.json()).data.event, name } as { id: string; name: string };
}

export async function bookViaApi(request: APIRequestContext, who: { email: string; password: string }, eventId: string, tickets: number, unitPrice: number) {
  const token = await apiToken(request, who);
  const res = await request.post(`/api/events/${eventId}/book`, {
    headers: { ...json, Authorization: `Bearer ${token}`, 'Idempotency-Key': `e2e-${eventId}-${tickets}` },
    data: { tickets, expectedUnitPrice: unitPrice },
  });
  expect(res.status(), await res.text()).toBe(201);
}
