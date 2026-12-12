import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountPage from '@/pages/AccountPage';
import VerifyEmailPage from '@/pages/VerifyEmailPage';
import { aUser, fail, mockApi, ok, renderWithProviders, signedIn } from '../utils/render';

afterEach(() => vi.unstubAllGlobals());

describe('email verification', () => {
  it('an unverified user sees a prompt and can ask for a new link', async () => {
    const api = mockApi((url) => signedIn(aUser({ emailVerified: false }))(url) ?? (url.endsWith('/auth/resend-verification') ? ok(null) : undefined));
    renderWithProviders(<AccountPage />, { route: '/account', path: '/account' });
    expect(await screen.findByText(/confirm your email address/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /send a new link/i }));
    expect(await screen.findByText(/on its way/i)).toBeInTheDocument();
    expect(api.mock.calls.some(([u]) => String(u).endsWith('/auth/resend-verification'))).toBe(true);
  });

  it('verified users see no prompt', async () => {
    mockApi(signedIn());
    renderWithProviders(<AccountPage />, { route: '/account', path: '/account' });
    await screen.findByText('aarav@example.test');
    expect(screen.queryByText(/confirm your email address/i)).not.toBeInTheDocument();
  });

  it('the link in the email confirms the address', async () => {
    const api = mockApi((url) => (url.endsWith('/auth/me') ? fail(401, 'UNAUTHORIZED', 'x') : url.endsWith('/auth/verify-email') ? ok(null) : undefined));
    renderWithProviders(<VerifyEmailPage />, { route: '/verify-email?token=tok123', path: '/verify-email' });
    expect(await screen.findByRole('heading', { name: /email confirmed/i })).toBeInTheDocument();
    const call = api.mock.calls.find(([u]) => String(u).endsWith('/auth/verify-email'))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ token: 'tok123' });
  });

  it('an expired link explains what to do', async () => {
    mockApi((url) =>
      url.endsWith('/auth/me') ? fail(401, 'UNAUTHORIZED', 'x') : url.endsWith('/auth/verify-email') ? fail(400, 'INVALID_VERIFICATION_TOKEN', 'This confirmation link is invalid or has expired.') : undefined,
    );
    renderWithProviders(<VerifyEmailPage />, { route: '/verify-email?token=old', path: '/verify-email' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/expired/i);
  });
});

describe('account sign-in methods', () => {
  it('a Google-only account is told it has no password yet', async () => {
    mockApi(signedIn(aUser({ hasPassword: false, googleLinked: true })));
    renderWithProviders(<AccountPage />, { route: '/account', path: '/account' });
    expect(await screen.findByRole('heading', { name: /set a password/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/current password/i)).not.toBeInTheDocument();
  });
});
