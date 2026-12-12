import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventDetailPage from '@/pages/EventDetailPage';
import { aBooking, anEvent, fail, ok, renderWithProviders, aUser } from '../utils/render';
import type { EventItem } from '@/types/api';

afterEach(() => vi.unstubAllGlobals());

type Reply = { status: number; body: unknown } | 'network-error';
/** fetch stub that records booking requests (body + headers) and can simulate a dropped connection. */
function stubApi(event: () => EventItem, bookReplies: Reply[]) {
  const bookings: { body: Record<string, unknown>; key: string | null }[] = [];
  let eventGets = 0;
  const spy = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const json = (r: { status: number; body: unknown }) => new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } });
    if (url.endsWith('/auth/me')) return json(ok({ user: aUser() }));
    if (url.endsWith('/events/e1') && (init.method ?? 'GET') === 'GET') {
      eventGets++;
      return json(ok({ event: event() }));
    }
    if (url.endsWith('/events/e1/book')) {
      const headers = new Headers(init.headers);
      bookings.push({ body: JSON.parse(String(init.body)), key: headers.get('Idempotency-Key') });
      const r = bookReplies.shift() ?? ok({ booking: aBooking() }, 201);
      if (r === 'network-error') throw new TypeError('Failed to fetch');
      return json(r);
    }
    return json(fail(404, 'NOT_FOUND', 'Not found'));
  });
  vi.stubGlobal('fetch', spy);
  return { bookings, eventGets: () => eventGets };
}

const render = () =>
  renderWithProviders(<EventDetailPage />, {
    route: '/events/e1',
    path: '/events/:id',
    extraRoutes: [{ path: '/booking/success/:id', element: <p>success page</p> }],
  });

async function review(qty?: number) {
  await screen.findByRole('heading', { name: 'Neon Nights' });
  if (qty) {
    const input = screen.getAllByLabelText(/^tickets$/i)[0]!;
    fireEvent.change(input, { target: { value: String(qty) } });
  }
  await userEvent.click(screen.getAllByRole('button', { name: /review booking/i })[0]!);
  return screen.getByRole('dialog');
}
const confirmButton = (d: HTMLElement) => within(d).getByRole('button', { name: /confirm/i });

describe('event detail: booking', () => {
  it('books more than 20 tickets when the seats exist, sending the reviewed price and an idempotency key', async () => {
    const api = stubApi(() => anEvent({ seatsAvailable: 30 }), []);
    render();
    const dialog = await review(21);
    await userEvent.click(confirmButton(dialog));
    expect(await screen.findByText('success page')).toBeInTheDocument();
    expect(api.bookings[0]!.body).toEqual({ tickets: 21, expectedUnitPrice: 149900 });
    expect(api.bookings[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
  });

  it('after a dropped connection, says retrying is safe and retries with the same key', async () => {
    const api = stubApi(() => anEvent(), ['network-error']);
    render();
    const dialog = await review(2);
    await userEvent.click(confirmButton(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/safe to try again/i);
    await userEvent.click(confirmButton(dialog));
    expect(await screen.findByText('success page')).toBeInTheDocument();
    expect(api.bookings).toHaveLength(2);
    expect(api.bookings[1]!.key).toBe(api.bookings[0]!.key);
  });

  it('when the price changed, shows the new price and books only after the customer confirms it', async () => {
    let price = 149900;
    const api = stubApi(() => anEvent({ ticketPrice: price }), [
      { status: 409, body: { success: false, error: { code: 'PRICE_CHANGED', message: 'The ticket price changed from ₹1,499 to ₹1,599.', details: { unitPrice: 159900 } } } },
    ]);
    render();
    const dialog = await review(2);
    price = 159900;
    await userEvent.click(confirmButton(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/price changed/i);
    expect(await within(dialog).findByText('₹3,198')).toBeInTheDocument(); // 2 x ₹1,599
    await userEvent.click(within(dialog).getByRole('button', { name: /confirm .* at ₹1,599/i }));
    expect(await screen.findByText('success page')).toBeInTheDocument();
    expect(api.bookings[1]!.body).toEqual({ tickets: 2, expectedUnitPrice: 159900 });
  });

  it('refreshes availability after a seat conflict', async () => {
    let seats = 40;
    const api = stubApi(() => anEvent({ seatsAvailable: seats }), [
      { status: 409, body: { success: false, error: { code: 'INSUFFICIENT_SEATS', message: 'Only 1 ticket is currently available.', details: { seatsAvailable: 1 } } } },
    ]);
    render();
    const dialog = await review(3);
    const before = api.eventGets();
    seats = 1;
    await userEvent.click(confirmButton(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/only 1 ticket left/i);
    await waitFor(() => expect(api.eventGets()).toBeGreaterThan(before));
  });

  it('stops offering booking once the start time has passed, even if the last refresh said bookable', async () => {
    stubApi(() => anEvent({ startsAt: new Date(Date.now() - 60_000).toISOString(), status: 'AVAILABLE', isBookable: true }), []);
    render();
    await screen.findByRole('heading', { name: 'Neon Nights' });
    expect(screen.queryByRole('button', { name: /review booking/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/has already started/i).length).toBeGreaterThan(0);
  });

  it('shows venue with city, and how fresh the seat count is', async () => {
    stubApi(() => anEvent(), []);
    render();
    await screen.findByRole('heading', { name: 'Neon Nights' });
    expect(screen.getAllByText('NSCI Dome, Mumbai').length).toBeGreaterThan(0);
    expect(screen.getByText(/seat count (is )?refreshed/i)).toBeInTheDocument();
  });
});
