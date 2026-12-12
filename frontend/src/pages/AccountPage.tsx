import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { GoogleButton, googleEnabled } from '@/features/auth/GoogleButton';
import { ME_KEY, useSession } from '@/features/auth/session';
import { changePasswordSchema, type ChangePasswordValues } from '@/schemas/auth';
import type { User } from '@/types/api';

export default function AccountPage() {
  const { user, adopt } = useSession();
  const {
    register, handleSubmit, setError, reset, formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema), mode: 'onTouched' });

  const onSubmit = async (v: ChangePasswordValues) => {
    try {
      adopt(await authApi.changePassword({ currentPassword: v.currentPassword || undefined, newPassword: v.newPassword }));
      reset();
      toast.success(user?.hasPassword ? 'Password changed' : 'Password set', { description: 'Other devices have been signed out.' });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.';
      if (e instanceof ApiError && e.code === 'INVALID_CREDENTIALS') setError('currentPassword', { message: msg });
      else setError('root', { message: msg });
    }
  };

  if (!user) return null;
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8">
      <h1 className="text-[clamp(3rem,7vw,5.5rem)] uppercase">Account</h1>
      {!user.emailVerified && <VerifyPrompt email={user.email} />}
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div className="grid h-fit gap-10">
          <section aria-labelledby="profile" className="rounded-3xl bg-surface p-6 ring-1 ring-line sm:p-8">
            <h2 id="profile" className="font-display text-3xl font-black uppercase">Profile</h2>
            <dl className="mt-6 grid gap-4">
              <div><dt className="text-sm text-muted">Name</dt><dd className="font-semibold">{user.name}</dd></div>
              <div>
                <dt className="text-sm text-muted">Email</dt>
                <dd className="font-semibold">{user.email}{!user.emailVerified && <span className="ml-2 text-sm font-normal text-sun-fg">not confirmed</span>}</dd>
              </div>
              <div><dt className="text-sm text-muted">Role</dt><dd className="font-semibold">{user.role === 'ADMIN' ? 'Administrator' : 'Member'}</dd></div>
            </dl>
          </section>
          <GoogleSection user={user} />
        </div>

        <section aria-labelledby="pw" className="rounded-3xl bg-surface p-6 ring-1 ring-line sm:p-8">
          <h2 id="pw" className="font-display text-3xl font-black uppercase">{user.hasPassword ? 'Change password' : 'Set a password'}</h2>
          <p className="mt-2 text-muted">
            {user.hasPassword
              ? 'We’ll email you a confirmation and sign out your other devices.'
              : 'You sign in with Google. Add a password to also sign in with your email address.'}
          </p>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 grid gap-5">
            {errors.root && <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>}
            {user.hasPassword && (
              <TextField label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
            )}
            <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." error={errors.newPassword?.message} {...register('newPassword')} />
            <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
            <Button type="submit" size="lg" loading={isSubmitting} className="mt-2 justify-self-start">
              {isSubmitting ? 'Saving' : user.hasPassword ? 'Change password' : 'Set password'}
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}

function VerifyPrompt({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [message, setMessage] = useState('');
  const resend = async () => {
    setState('sending');
    try {
      await authApi.resendVerification();
      setState('sent');
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : 'Couldn’t send the email. Try again.');
      setState('failed');
    }
  };
  return (
    <section aria-label="Email confirmation" className="mt-6 rounded-2xl bg-sun-fg/10 p-5 ring-1 ring-sun-fg/40">
      <p className="font-semibold">Confirm your email address</p>
      <p className="mt-1 text-sm text-muted">We sent a confirmation link to {email}. Confirming it proves this address is yours, so booking emails and password resets reach you.</p>
      <div className="mt-3" aria-live="polite">
        {state === 'sent' ? (
          <p className="text-sm font-semibold">A new link is on its way. It can take a few minutes to arrive.</p>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={resend} loading={state === 'sending'}>Send a new link</Button>
            {state === 'failed' && <p role="alert" className="mt-2 text-sm font-semibold text-bad">{message}</p>}
          </>
        )}
      </div>
    </section>
  );
}

function GoogleSection({ user }: { user: User }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  if (!googleEnabled && !user.googleLinked) return null;
  const link = async (credential: string) => {
    setError('');
    try {
      const { user: updated } = await authApi.linkGoogle(credential);
      qc.setQueryData(ME_KEY, updated);
      toast.success('Google sign-in connected');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t connect Google. Try again.');
    }
  };
  return (
    <section aria-labelledby="google-h" className="rounded-3xl bg-surface p-6 ring-1 ring-line sm:p-8">
      <h2 id="google-h" className="font-display text-3xl font-black uppercase">Google sign-in</h2>
      {user.googleLinked ? (
        <p className="mt-2 text-muted">Connected. You can sign in with Google.</p>
      ) : (
        <>
          <p className="mt-2 text-muted">Connect your Google account to sign in without a password. We’ll email you when it’s connected.</p>
          {error && <p role="alert" className="mt-3 text-sm font-semibold text-bad">{error}</p>}
          <div className="mt-4"><GoogleButton onCredential={link} /></div>
        </>
      )}
    </section>
  );
}
