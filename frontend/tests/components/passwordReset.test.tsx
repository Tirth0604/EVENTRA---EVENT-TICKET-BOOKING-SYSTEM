import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import { fail, mockApi, ok, renderWithProviders } from '../utils/render';

afterEach(() => vi.unstubAllGlobals());
const anonymous = (url: string) => (url.endsWith('/auth/me') ? fail(401, 'UNAUTHORIZED', 'Log in') : undefined);

describe('forgot password', () => {
  it('sends the email and shows a neutral confirmation', async () => {
    const api = mockApi((url) => anonymous(url) ?? (url.endsWith('/auth/forgot-password') ? ok(null) : undefined));
    renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password', path: '/forgot-password' });
    await userEvent.type(screen.getByLabelText('Email'), 'meera@example.com');
    await userEvent.click(screen.getByRole('button', { name: /email me a reset link/i }));

    expect(await screen.findByText(/check your inbox/i)).toBeInTheDocument();
    const call = api.mock.calls.find(([u]) => String(u).endsWith('/auth/forgot-password'))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ email: 'meera@example.com' });
  });
});

describe('reset password', () => {
  it('posts the token from the link with the new password', async () => {
    const api = mockApi((url) => anonymous(url) ?? (url.endsWith('/auth/reset-password') ? ok(null) : undefined));
    renderWithProviders(<ResetPasswordPage />, {
      route: '/reset-password?token=abc123',
      path: '/reset-password',
      extraRoutes: [{ path: '/login', element: <p>login page</p> }],
    });
    await userEvent.type(screen.getByLabelText('New password'), 'N3wPassword!');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'N3wPassword!');
    await userEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect(await screen.findByText('login page')).toBeInTheDocument();
    const call = api.mock.calls.find(([u]) => String(u).endsWith('/auth/reset-password'))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ token: 'abc123', password: 'N3wPassword!' });
  });

  it('shows the server message for an expired link', async () => {
    mockApi((url) => anonymous(url) ?? (url.endsWith('/auth/reset-password') ? fail(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired.') : undefined));
    renderWithProviders(<ResetPasswordPage />, { route: '/reset-password?token=old', path: '/reset-password' });
    await userEvent.type(screen.getByLabelText('New password'), 'N3wPassword!');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'N3wPassword!');
    await userEvent.click(screen.getByRole('button', { name: /set new password/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/expired/i));
  });

  it('explains what to do when opened without a token', async () => {
    mockApi(anonymous);
    renderWithProviders(<ResetPasswordPage />, { route: '/reset-password', path: '/reset-password' });
    expect(screen.getByRole('alert')).toHaveTextContent(/request a new link/i);
  });
});
