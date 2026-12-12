import { Link, Navigate, useNavigate } from 'react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Circle } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { AuthShell } from '@/components/layout/AuthShell';
import { useSession } from '@/features/auth/session';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { PASSWORD_RULES, registerSchema, type RegisterValues } from '@/schemas/auth';
import { cn } from '@/lib/cn';

export default function RegisterPage() {
  const { login, loginWithGoogle, user } = useSession();
  const navigate = useNavigate();
  const {
    register, handleSubmit, setError, control, formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), mode: 'onTouched' });
  const password = useWatch({ control, name: 'password' }) ?? '';

  if (user) return <Navigate to="/events" replace />;

  const onSubmit = async (v: RegisterValues) => {
    try {
      await authApi.register({ name: v.name, email: v.email, password: v.password });
      await login(v.email, v.password);
      toast.success('Account created', { description: 'You’re signed in and ready to book.' });
      navigate('/events', { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DUPLICATE_EMAIL') {
        setError('email', { message: 'An account with this email already exists. Log in instead.' });
      } else {
        setError('root', { message: e instanceof ApiError ? e.message : 'Registration failed. Please try again.' });
      }
    }
  };

  const onGoogle = async (credential: string) => {
    try {
      const u = await loginWithGoogle(credential);
      toast.success(`Welcome, ${u.name.split(' ')[0]}`);
      navigate('/events', { replace: true });
    } catch (e) {
      setError('root', { message: e instanceof ApiError ? e.message : 'Google sign-in failed. Please try again.' });
    }
  };

  return (
    <AuthShell
      title="Join Eventra"
      intro={<>Already have an account? <Link to="/login" className="font-semibold text-brand underline-offset-4 hover:underline">Log in</Link></>}
      image="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=75"
      caption="Front row starts with a free account."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        {errors.root && (
          <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>
        )}
        <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint={
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Password requirements">
              {PASSWORD_RULES.map((r) => {
                const met = r.test(password);
                return (
                  <li key={r.id} className={cn('flex items-center gap-1.5 transition-colors', met ? 'text-ok' : 'text-muted')}>
                    {met ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3" aria-hidden />}
                    {r.label}
                    <span className="sr-only">{met ? '(met)' : '(not met)'}</span>
                  </li>
                );
              })}
            </ul>
          }
          {...register('password')}
        />
        <TextField label="Confirm password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
          {isSubmitting ? 'Creating account' : 'Create account'}
        </Button>
      </form>
      <div className="mt-5">
        <GoogleButton text="signup_with" onCredential={onGoogle} />
      </div>
    </AuthShell>
  );
}
