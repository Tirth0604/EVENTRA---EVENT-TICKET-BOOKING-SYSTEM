import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { AuthShell } from '@/components/layout/AuthShell';
import { ME_KEY } from '@/features/auth/session';
import type { User } from '@/types/api';

type State = { kind: 'working' } | { kind: 'done' } | { kind: 'failed'; message: string };

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const qc = useQueryClient();
  const [state, setState] = useState<State>(token ? { kind: 'working' } : { kind: 'failed', message: 'This page needs the link from your confirmation email.' });
  const sent = useRef(false); // links are single-use: never submit twice (StrictMode runs effects twice)

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    authApi
      .verifyEmail(token)
      .then(() => {
        qc.setQueryData<User | null>(ME_KEY, (u) => (u ? { ...u, emailVerified: true } : u));
        setState({ kind: 'done' });
      })
      .catch((e) => setState({ kind: 'failed', message: e instanceof ApiError ? e.message : 'We couldn’t reach Eventra. Check your connection and reload this page.' }));
  }, [token, qc]);

  return (
    <AuthShell
      title={state.kind === 'done' ? 'Email confirmed' : 'Confirm email'}
      intro={state.kind === 'done' ? 'Thanks. Your address is confirmed.' : 'Confirming your address lets us send booking emails and keep your account secure.'}
      image="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=75"
      caption="One more step."
    >
      {state.kind === 'working' && <p role="status">Confirming your email address…</p>}
      {state.kind === 'done' && <Button asChild size="lg"><Link to="/events">Browse events</Link></Button>}
      {state.kind === 'failed' && (
        <div className="grid gap-4">
          <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{state.message}</p>
          <p className="text-muted">Log in and open your account page to get a new confirmation link.</p>
          <Button asChild variant="secondary"><Link to="/account">Go to my account</Link></Button>
        </div>
      )}
    </AuthShell>
  );
}
