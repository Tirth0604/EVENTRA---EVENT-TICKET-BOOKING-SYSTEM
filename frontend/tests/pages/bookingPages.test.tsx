import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BookingSuccessPage from '@/pages/BookingSuccessPage';
import BookingDetailPage from '@/pages/BookingDetailPage';
import BookingsPage from '@/pages/BookingsPage';
import { aBooking, fail, mockApi, ok, renderWithProviders, signedIn } from '../utils/render';

afterEach(() => vi.unstubAllGlobals());

const success = (reply: () => ReturnType<typeof ok> | 'network') => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const r = signedIn()(url) ?? (url.endsWith('/bookings/b1') ? reply() : fail(404, 'NOT_FOUND', 'x'));
    if (r === 'network') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }));
  renderWithProviders(<BookingSuccessPage />, { route: '/booking/success/b1', path: '/booking/success/:id' });
};

describe('booking success page reflects the booking as it is now', () => {
  it('a confirmed booking: confirmation, calendar export with its assumed duration disclosed', async () => {
    success(() => ok({ booking: aBooking() }));
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add to calendar/i })).toBeInTheDocument();
    expect(screen.getByText(/3-hour/i)).toBeInTheDocument();
  });

  it('revisited after cancellation: says cancelled, no confirmation or calendar actions', async () => {
    success(() => ok({ booking: aBooking({ status: 'CANCELLED', cancelledAt: '2026-12-02T10:00:00.000Z', canCancel: false }) }));
    expect(await screen.findByRole('heading', { name: /booking cancelled/i })).toBeInTheDocument();
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add to calendar/i })).not.toBeInTheDocument();
  });

  it('an event that has already started: no calendar export', async () => {
    success(() => ok({ booking: aBooking({ canCancel: false }, { hasStarted: true }) }));
    await screen.findByRole('heading', { name: /booking confirmed/i });
    expect(screen.queryByRole('button', { name: /add to calendar/i })).not.toBeInTheDocument();
  });
});

describe('booking pages tell load failures apart', () => {
  it('404: not found', async () => {
    success(() => fail(404, 'BOOKING_NOT_FOUND', 'Booking not found.'));
    expect(await screen.findByRole('heading', { name: /booking not found/i })).toBeInTheDocument();
  });

  it('server error: says so and offers a retry that works', async () => {
    let broken = true;
    success(() => (broken ? fail(500, 'INTERNAL_ERROR', 'Something went wrong.') : ok({ booking: aBooking() })));
    expect(await screen.findByRole('heading', { name: /couldn’t load this booking/i })).toBeInTheDocument();
    expect(screen.queryByText(/not found/i)).not.toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument();
  });

  it('offline: says the connection dropped, with a retry', async () => {
    success(() => 'network');
    expect(await screen.findByRole('heading', { name: /you’re offline|no connection/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('expired session: asks the user to log in again', async () => {
    success(() => fail(401, 'INVALID_TOKEN', 'Your session has ended.'));
    expect(await screen.findByRole('heading', { name: /session (has )?ended/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /log in/i })).toBeInTheDocument();
  });

  it('booking detail uses the same distinctions', async () => {
    mockApi((url) => signedIn()(url) ?? (url.endsWith('/bookings/b1') ? fail(503, 'SERVICE_UNAVAILABLE', 'Down') : undefined));
    renderWithProviders(<BookingDetailPage />, { route: '/bookings/b1', path: '/bookings/:id' });
    expect(await screen.findByRole('heading', { name: /couldn’t load this booking/i })).toBeInTheDocument();
  });
});

describe('my bookings', () => {
  it('labels a past booking "Past event", not "Attended"', async () => {
    mockApi(
      (url) =>
        signedIn()(url) ??
        (url.includes('/bookings/me')
          ? ok({ items: [aBooking({ canCancel: false }, { hasStarted: true, name: 'Old Show' })], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } })
          : undefined),
    );
    renderWithProviders(<BookingsPage />, { route: '/bookings', path: '/bookings' });
    expect(await screen.findByText('Old Show')).toBeInTheDocument();
    expect(screen.getByText('Past event')).toBeInTheDocument();
    expect(screen.queryByText(/attended/i)).not.toBeInTheDocument();
  });
});
