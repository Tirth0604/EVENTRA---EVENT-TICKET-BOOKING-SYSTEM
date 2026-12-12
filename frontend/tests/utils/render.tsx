import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import { vi } from 'vitest';
import { SessionProvider } from '@/features/auth/session';
import type { Booking, EventItem, User } from '@/types/api';

/** Shows the current path (and query) so tests can assert on redirects and URL state. */
export function LocationProbe() {
  const l = useLocation();
  return (
    <>
      <div data-testid="location">{l.pathname}</div>
      <div data-testid="search">{l.search}</div>
    </>
  );
}

export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/' as string | { pathname: string; state?: unknown },
    path = '/',
    extraRoutes = [] as { path: string; element: ReactElement }[],
  } = {},
) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  // A data router, like the app's, so useBlocker and friends work in tests.
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <Outlet />
            <LocationProbe />
          </>
        ),
        children: [{ path, element: ui }, ...extraRoutes],
      },
    ],
    { initialEntries: [route] },
  );
  return {
    qc,
    router,
    ...render(
      <QueryClientProvider client={qc}>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </QueryClientProvider>,
    ),
  };
}

type Handler = (url: string, init: RequestInit) => { status: number; body: unknown } | undefined;

/** Stubs global fetch with a tiny router; unknown routes answer 404. Returns the spy. */
export function mockApi(handler: Handler) {
  const spy = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input.toString();
    const r = handler(url, init) ?? { status: 404, body: { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } } };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

export type Reply = { status: number; body: unknown };
export const ok = (data: unknown, status = 200): Reply => ({ status, body: { success: true, message: 'ok', data } });
export const fail = (status: number, code: string, message: string): Reply => ({ status, body: { success: false, error: { code, message } } });

export const aUser = (over: Partial<User> = {}): User => ({
  id: 'u1', name: 'Aarav Mehta', email: 'aarav@example.test', role: 'USER', createdAt: '2026-01-01T00:00:00.000Z',
  emailVerified: true, hasPassword: true, googleLinked: false, ...over,
});

export const anEvent = (over: Partial<EventItem> = {}): EventItem => ({
  id: 'e1', eventCode: 'NEON-NIGHTS', name: 'Neon Nights', description: null, venue: 'NSCI Dome', city: 'Mumbai', category: 'CONCERT',
  startsAt: '2027-01-15T14:30:00.000Z', ticketPrice: 149900, totalSeats: 100, seatsAvailable: 40, imageUrl: null,
  status: 'AVAILABLE', isBookable: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...over,
});

export const aBooking = (over: Partial<Booking> = {}, event: Partial<Booking['event']> = {}): Booking => ({
  id: 'b1', bookingReference: 'EVN-7KQ2X9', tickets: 2, unitTicketPrice: 149900, totalPrice: 299800, status: 'CONFIRMED',
  bookedAt: '2026-12-01T10:00:00.000Z', cancelledAt: null, canCancel: true,
  event: {
    id: 'e1', eventCode: 'NEON-NIGHTS', name: 'Neon Nights', venue: 'NSCI Dome', city: 'Mumbai', category: 'CONCERT',
    startsAt: '2027-01-15T14:30:00.000Z', imageUrl: null, seatsAvailable: 40, isDeleted: false, hasStarted: false, ...event,
  },
  ...over,
});

/** Signed-in user for pages behind RequireAuth-like assumptions. */
export const signedIn = (user = aUser()) => (url: string) => (url.endsWith('/auth/me') ? ok({ user }) : undefined);
