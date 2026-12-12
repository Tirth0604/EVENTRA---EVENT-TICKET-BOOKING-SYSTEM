import { Link, useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { AuthShell } from '@/components/layout/AuthShell';
import { resetSchema, type ResetValues } from '@/schemas/auth';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const {
    register, handleSubmit, setError, formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), mode: 'onTouched' });

  const onSubmit = async (v: ResetValues) => {
    try {
      await authApi.resetPassword(token, v.password);
      toast.success('Password updated', { description: 'Log in with your new password.' });
      navigate('/login', { replace: true });
    } catch (e) {
      setError('root', { message: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.' });
    }
  };

  return (
    <AuthShell
      title="New password"
      intro={<>Link expired? <Link to="/forgot-password" className="font-semibold text-brand underline-offset-4 hover:underline">Request a new one</Link></>}
      image="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=75"
      caption="Almost there."
    >
      {!token ? (
        <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">
          This page needs the link from your reset email. Request a new link to continue.
        </p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
          {errors.root && <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>}
          <TextField label="New password" type="password" autoComplete="new-password" autoFocus hint="At least 8 characters with a letter and a number." error={errors.password?.message} {...register('password')} />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
          <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
            {isSubmitting ? 'Saving' : 'Set new password'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
