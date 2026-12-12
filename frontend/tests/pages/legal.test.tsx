import { describe, expect, it, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import TermsPage from '@/pages/TermsPage';
import PrivacyPage from '@/pages/PrivacyPage';
import SupportPage from '@/pages/SupportPage';
import { fail, mockApi, renderWithProviders } from '../utils/render';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const anon = (url: string) => (url.endsWith('/auth/me') ? fail(401, 'UNAUTHORIZED', 'x') : undefined);

describe('policy pages', () => {
  it('terms state the cancellation rule and that no payment is taken', () => {
    mockApi(anon);
    renderWithProviders(<TermsPage />);
    expect(screen.getByRole('heading', { name: /terms/i, level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/cancel .* before the event starts/i)).toBeInTheDocument();
    expect(screen.getAllByText(/no payment/i).length).toBeGreaterThan(0);
  });

  it('privacy lists what is stored', () => {
    mockApi(anon);
    renderWithProviders(<PrivacyPage />);
    expect(screen.getByRole('heading', { name: /privacy/i, level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/name, email address/i)).toBeInTheDocument();
  });

  it('support shows the configured contact address, and never a made-up one', () => {
    mockApi(anon);
    vi.stubEnv('VITE_SUPPORT_EMAIL', 'help@eventra.example');
    renderWithProviders(<SupportPage />);
    expect(screen.getByRole('link', { name: 'help@eventra.example' })).toHaveAttribute('href', 'mailto:help@eventra.example');
  });

  it('support without a configured address says so instead of inventing one', () => {
    mockApi(anon);
    vi.stubEnv('VITE_SUPPORT_EMAIL', '');
    renderWithProviders(<SupportPage />);
    expect(screen.queryByRole('link', { name: /@/ })).not.toBeInTheDocument();
    expect(screen.getByText(/not been configured/i)).toBeInTheDocument();
  });
});
