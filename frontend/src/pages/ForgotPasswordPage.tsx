import { useState } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { AuthShell } from '@/components/layout/AuthShell';
import { forgotSchema, type ForgotValues } from '@/schemas/auth';

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register, handleSubmit, setError, formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async (v: ForgotValues) => {
    try {
      await authApi.forgotPassword(v.email);
      setSentTo(v.email);
    } catch (e) {
      setError('root', { message: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.' });
    }
  };

  return (
    <AuthShell
      title="Reset password"
      intro={<>Remembered it? <Link to="/login" className="font-semibold text-brand underline-offset-4 hover:underline">Log in</Link></>}
      image="https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=75"
      caption="Back to the show in a minute."
    >
      {sentTo ? (
        <div role="status" className="grid gap-3 rounded-2xl bg-surface p-6 ring-1 ring-line">
          <MailCheck className="size-8 text-brand" aria-hidden />
          <p className="font-semibold">Check your inbox</p>
          <p className="text-muted">
            If an account exists for <strong className="text-fg">{sentTo}</strong>, we’ve sent a link to reset the password. It works once and expires in 30 minutes.
          </p>
          <Button variant="secondary" onClick={() => setSentTo(null)} className="mt-2 justify-self-start">Use a different email</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
          {errors.root && <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>}
          <TextField label="Email" type="email" autoComplete="email" autoFocus error={errors.email?.message} {...register('email')} />
          <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
            {isSubmitting ? 'Sending link' : 'Email me a reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
