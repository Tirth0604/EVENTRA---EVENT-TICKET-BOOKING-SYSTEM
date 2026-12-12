import { useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { AuthShell } from '@/components/layout/AuthShell';
import { useSession } from '@/features/auth/session';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { loginSchema, type LoginValues } from '@/schemas/auth';
import type { User } from '@/types/api';

export default function LoginPage() {
  const { login, loginWithGoogle, user } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const {
    register, handleSubmit, setError, setFocus, formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  useEffect(() => setFocus('email'), [setFocus]);

  /** Where to go after sign-in: back to where they came from, unless that page isn't for their role. */
  const targetFor = (u: User) => {
    const usable = from && from !== '/login' && (u.role === 'ADMIN' || !from.startsWith('/admin'));
    if (usable) return from;
    return u.role === 'ADMIN' ? '/admin' : '/events';
  };

  if (user) return <Navigate to={targetFor(user)} replace />;

  const onSubmit = async (v: LoginValues) => {
    try {
      const u = await login(v.email, v.password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}`);
      navigate(targetFor(u), { replace: true });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Login failed. Please try again.';
      setError('root', { message: msg });
    }
  };

  const onGoogle = async (credential: string) => {
    try {
      const u = await loginWithGoogle(credential);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}`);
      navigate(targetFor(u), { replace: true });
    } catch (e) {
      setError('root', { message: e instanceof ApiError ? e.message : 'Google sign-in failed. Please try again.' });
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      intro={<>New to Eventra? <Link to="/register" className="font-semibold text-brand underline-offset-4 hover:underline">Create an account</Link></>}
      image="https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=75"
      caption="Your seats are waiting."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5" aria-describedby={errors.root ? 'login-error' : undefined}>
        {errors.root && (
          <p id="login-error" role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">
            {errors.root.message}
          </p>
        )}
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          hint={<Link to="/forgot-password" className="font-semibold text-brand underline-offset-4 hover:underline">Forgot password?</Link>}
          {...register('password')}
        />
        <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
          {isSubmitting ? 'Logging in' : 'Log in'}
        </Button>
      </form>
      <div className="mt-5">
        <GoogleButton onCredential={onGoogle} />
      </div>
    </AuthShell>
  );
}
