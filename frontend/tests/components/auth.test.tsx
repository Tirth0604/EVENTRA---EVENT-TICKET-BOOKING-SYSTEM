import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequireAdmin, RequireAuth } from '@/features/auth/guards';
import LoginPage from '@/pages/LoginPage';
import { setBearer } from '@/api/client';
import { aUser, fail, mockApi, ok, renderWithProviders } from '../utils/render';

afterEach(() => {
  setBearer(null);
  vi.unstubAllGlobals();
});

const anonymous = () => mockApi((url) => (url.endsWith('/auth/me') ? fail(401, 'UNAUTHORIZED', 'Log in') : undefined));
const signedInAs = (role: 'USER' | 'ADMIN') =>
  mockApi((url) => (url.endsWith('/auth/me') ? ok({ user: aUser({ role }) }) : undefined));

const routes = [
  { path: '/login', element: <p>login page</p> },
  { path: '/403', element: <p>forbidden page</p> },
];

describe('route guards (UX only; the API enforces access)', () => {
  it('sends anonymous visitors to /login', async () => {
    anonymous();
    renderWithProviders(<RequireAuth><p>secret</p></RequireAuth>, { route: '/bookings', path: '/bookings', extraRoutes: routes });
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('lets signed-in users through', async () => {
    signedInAs('USER');
    renderWithProviders(<RequireAuth><p>secret</p></RequireAuth>, { route: '/bookings', path: '/bookings', extraRoutes: routes });
    expect(await screen.findByText('secret')).toBeInTheDocument();
  });

  it('sends a USER who opens an admin page to /403', async () => {
    signedInAs('USER');
    renderWithProviders(<RequireAdmin><p>admin</p></RequireAdmin>, { route: '/admin', path: '/admin', extraRoutes: routes });
    expect(await screen.findByText('forbidden page')).toBeInTheDocument();
  });

  it('lets an ADMIN into admin pages', async () => {
    signedInAs('ADMIN');
    renderWithProviders(<RequireAdmin><p>admin</p></RequireAdmin>, { route: '/admin', path: '/admin', extraRoutes: routes });
    expect(await screen.findByText('admin')).toBeInTheDocument();
  });
});

describe('LoginPage', () => {
  const loginRoutes = [
    { path: '/events', element: <p>events page</p> },
    { path: '/admin', element: <p>admin page</p> },
  ];

  it('validates before calling the API', async () => {
    const spy = anonymous();
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login', extraRoutes: loginRoutes });
    await user.click(await screen.findByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(spy.mock.calls.some(([u]) => String(u).endsWith('/auth/login'))).toBe(false);
  });

  it('shows the server message for wrong credentials', async () => {
    mockApi((url) => {
      if (url.endsWith('/auth/me')) return fail(401, 'UNAUTHORIZED', 'Log in');
      if (url.endsWith('/auth/login')) return fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    });
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login', extraRoutes: loginRoutes });
    await user.type(await screen.findByLabelText('Email'), 'aarav@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-pass1');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
  });

  it('does not send a USER back to an admin page they were bounced from', async () => {
    mockApi((url) => {
      if (url.endsWith('/auth/me')) return fail(401, 'UNAUTHORIZED', 'Log in');
      if (url.endsWith('/auth/login')) return ok({ user: aUser(), token: 't', expiresAt: '2099-01-01T00:00:00Z' });
    });
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      route: { pathname: '/login', state: { from: '/admin/events' } },
      path: '/login',
      extraRoutes: loginRoutes,
    });
    await user.type(await screen.findByLabelText('Email'), 'someone@example.test');
    await user.type(screen.getByLabelText('Password'), 'Secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(screen.getByText('events page')).toBeInTheDocument());
  });

  it.each([
    ['USER', 'events page'],
    ['ADMIN', 'admin page'],
  ] as const)('sends a %s to the right home after login', async (role, landing) => {
    mockApi((url) => {
      if (url.endsWith('/auth/me')) return fail(401, 'UNAUTHORIZED', 'Log in');
      if (url.endsWith('/auth/login')) return ok({ user: aUser({ role }), token: 't', expiresAt: '2099-01-01T00:00:00Z' });
    });
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login', extraRoutes: loginRoutes });
    await user.type(await screen.findByLabelText('Email'), 'someone@example.test');
    await user.type(screen.getByLabelText('Password'), 'Secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(screen.getByText(landing)).toBeInTheDocument());
  });
});
