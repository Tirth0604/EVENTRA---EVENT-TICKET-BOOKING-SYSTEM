import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminEventFormPage from '@/pages/admin/AdminEventFormPage';
import AdminEventsPage from '@/pages/admin/AdminEventsPage';
import { aUser, anEvent, mockApi, ok, renderWithProviders, signedIn, type Reply } from '../utils/render';

afterEach(() => vi.unstubAllGlobals());
const admin = signedIn(aUser({ role: 'ADMIN' }));

function editPage(extra: (url: string, init: RequestInit) => Reply | undefined = () => undefined) {
  const api = mockApi(
    (url, init) =>
      admin(url) ??
      extra(url, init) ??
      (url.endsWith('/events/e1/audit') ? ok({ entries: [{ id: 'a1', action: 'EVENT_UPDATED', actor: { name: 'Admin One' }, changes: { ticketPrice: { from: 99900, to: 149900 } }, createdAt: '2026-12-01T10:00:00.000Z' }] }) : undefined) ??
      (url.endsWith('/events/e1') ? ok({ event: anEvent() }) : undefined),
  );
  const r = renderWithProviders(<AdminEventFormPage />, {
    route: '/admin/events/e1/edit',
    path: '/admin/events/:id/edit',
    extraRoutes: [{ path: '/admin/events', element: <p>events list</p> }, { path: '/admin', element: <p>dashboard</p> }],
  });
  return { api, ...r };
}

describe('admin event form', () => {
  it('has a separate city field and sends it', async () => {
    const { api } = editPage((url, init) => (url.endsWith('/events/e1') && init.method === 'PUT' ? ok({ event: anEvent({ city: 'Pune' }) }) : undefined));
    const city = await screen.findByLabelText('City');
    expect(city).toHaveValue('Mumbai');
    await userEvent.clear(city);
    await userEvent.type(city, 'Pune');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText('events list')).toBeInTheDocument();
    const call = api.mock.calls.find(([u, i]) => String(u).endsWith('/events/e1') && i?.method === 'PUT')!;
    expect(JSON.parse(String(call[1]!.body))).toMatchObject({ city: 'Pune' });
  });

  it('guards unsaved changes on any in-app navigation, not just its own buttons', async () => {
    const { router } = editPage();
    const name = await screen.findByLabelText('Event name');
    await userEvent.type(name, ' Live');
    await router.navigate('/admin');
    expect(await screen.findByRole('alertdialog', { name: /discard unsaved changes/i }, { timeout: 5000 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /keep editing/i }));
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/events/e1/edit');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await router.navigate('/admin');
    await userEvent.click(await screen.findByRole('button', { name: /discard changes/i }, { timeout: 5000 }));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
  });

  it('shows the change history', async () => {
    editPage();
    expect(await screen.findByRole('heading', { name: /change history/i })).toBeInTheDocument();
    expect(await screen.findByText(/admin one/i)).toBeInTheDocument();
    // scoped to the history: the form also has a "Ticket price" label
    expect(within(screen.getByRole('region', { name: /change history/i })).getByText(/ticket price/i)).toBeInTheDocument();
  });

  it('refreshes cached booking views after an edit', async () => {
    const { qc } = editPage((url, init) => (url.endsWith('/events/e1') && init.method === 'PUT' ? ok({ event: anEvent() }) : undefined));
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const name = await screen.findByLabelText('Event name');
    await userEvent.type(name, ' 2');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await screen.findByText('events list');
    const keys = spy.mock.calls.map(([f]) => (f as { queryKey?: unknown[] })?.queryKey?.[0]);
    expect(keys).toEqual(expect.arrayContaining(['bookings', 'booking']));
  });
});

describe('admin events list', () => {
  it('keeps the search in the URL so it survives reload and back', async () => {
    mockApi((url) => admin(url) ?? (url.includes('/admin/events') ? ok({ items: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 } }) : undefined));
    renderWithProviders(<AdminEventsPage />, { route: '/admin/events?q=neon', path: '/admin/events' });
    const box = await screen.findByPlaceholderText(/search name, venue or code/i);
    expect(box).toHaveValue('neon');
    await userEvent.clear(box);
    await userEvent.type(box, 'derby');
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent('q=derby'));
  });
});
