import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventsPage from '@/pages/EventsPage';
import { anEvent, mockApi, ok, renderWithProviders, signedIn, type Reply } from '../utils/render';

afterEach(() => vi.unstubAllGlobals());
const page = (items = [anEvent()]) => ok({ items, pagination: { page: 1, limit: 12, total: items.length, totalPages: 1 } });
const searchCalls = (api: ReturnType<typeof mockApi>) =>
  api.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/events/search'));

function setup(route: string, search: () => Reply = () => page()) {
  const api = mockApi(
    (url) =>
      signedIn()(url) ??
      (url.includes('/events/cities') ? ok({ cities: [{ city: 'Mumbai', count: 9 }, { city: 'Pune', count: 2 }] }) : undefined) ??
      (url.includes('/events/search') ? search() : undefined),
  );
  renderWithProviders(<EventsPage />, { route, path: '/events' });
  return api;
}

describe('events page: URL filters', () => {
  it('does not crash on an invalid date in the link; it drops it, says so, and keeps the valid filters', async () => {
    const api = setup('/events?startDate=not-a-date&city=Mumbai');
    expect(await screen.findByText('Neon Nights')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: /ignored filters/i })).toHaveTextContent(/start date/i);
    const url = searchCalls(api).at(-1)!;
    expect(url).toContain('city=Mumbai');
    expect(url).not.toContain('startDate');
  });

  it('treats impossible calendar dates as invalid too', async () => {
    const api = setup('/events?endDate=2027-02-30');
    await screen.findByText('Neon Nights');
    expect(screen.getByRole('status', { name: /ignored filters/i })).toHaveTextContent(/end date/i);
    expect(searchCalls(api).at(-1)).not.toContain('endDate');
  });

  it('clear filters recovers from a bad link', async () => {
    setup('/events?startDate=31-31-2027&minPrice=abc');
    await screen.findByText('Neon Nights');
    await userEvent.click(screen.getAllByRole('button', { name: /clear (all )?filters/i })[0]!);
    await waitFor(() => expect(screen.queryByRole('status', { name: /ignored filters/i })).not.toBeInTheDocument());
    expect(screen.getByTestId('search')).toHaveTextContent('');
  });

  it('sends every filter in one combined request', async () => {
    const api = setup('/events?city=Mumbai&available=true&category=sports&minPrice=500&maxPrice=2000&startDate=2027-01-01&endDate=2027-01-31&sort=ticketPrice:asc');
    await screen.findByText('Neon Nights');
    const url = new URL(searchCalls(api).at(-1)!, 'http://x');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      city: 'Mumbai', available: 'true', category: 'SPORTS', minPrice: '50000', maxPrice: '200000',
      startDate: '2027-01-01', endDate: '2027-01-31', sortBy: 'ticketPrice', sortOrder: 'asc',
    });
  });

  it('shows a retry when the events service fails, and recovers', async () => {
    let fail = true;
    setup('/events', () => (fail ? { status: 503, body: { success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'Down' } } } : page()));
    expect(await screen.findByText(/couldn’t load events/i)).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Neon Nights')).toBeInTheDocument();
  });

  it('does not promise instantaneous availability', async () => {
    setup('/events');
    await screen.findByText('Neon Nights');
    expect(document.body.textContent).not.toMatch(/live seat/i);
  });
});
