import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import { SessionProvider } from '@/features/auth/session';
import type { EventItem, User } from '@/types/api';

/** Shows the current path so tests can assert on redirects. */
export function LocationProbe() {
  const l = useLocation();
  return <div data-testid="location">{l.pathname}</div>;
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
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <SessionProvider>
          <MemoryRouter initialEntries={[route]}>
            <Routes>
              <Route path={path} element={ui} />
              {extraRoutes.map((r) => (
                <Route key={r.path} path={r.path} element={r.element} />
              ))}
            </Routes>
            <LocationProbe />
          </MemoryRouter>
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

export const ok = (data: unknown, status = 200) => ({ status, body: { success: true, message: 'ok', data } });
export const fail = (status: number, code: string, message: string) => ({ status, body: { success: false, error: { code, message } } });

export const aUser = (over: Partial<User> = {}): User => ({
  id: 'u1', name: 'Aarav Mehta', email: 'aarav@example.test', role: 'USER', createdAt: '2026-01-01T00:00:00.000Z', ...over,
});

export const anEvent = (over: Partial<EventItem> = {}): EventItem => ({
  id: 'e1', eventCode: 'NEON-NIGHTS', name: 'Neon Nights', description: null, venue: 'Dome, Mumbai', category: 'CONCERT',
  startsAt: '2027-01-15T14:30:00.000Z', ticketPrice: 149900, totalSeats: 100, seatsAvailable: 40, imageUrl: null,
  status: 'AVAILABLE', isBookable: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...over,
});
