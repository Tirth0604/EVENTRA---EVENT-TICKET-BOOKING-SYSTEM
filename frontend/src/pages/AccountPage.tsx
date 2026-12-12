import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useSession } from '@/features/auth/session';
import { changePasswordSchema, type ChangePasswordValues } from '@/schemas/auth';

export default function AccountPage() {
  const { user, adopt } = useSession();
  const {
    register, handleSubmit, setError, reset, formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema), mode: 'onTouched' });

  const onSubmit = async (v: ChangePasswordValues) => {
    try {
      adopt(await authApi.changePassword({ currentPassword: v.currentPassword || undefined, newPassword: v.newPassword }));
      reset();
      toast.success('Password changed', { description: 'Other devices have been signed out.' });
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
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <section aria-labelledby="profile" className="h-fit rounded-3xl bg-surface p-6 ring-1 ring-line sm:p-8">
          <h2 id="profile" className="font-display text-3xl font-black uppercase">Profile</h2>
          <dl className="mt-6 grid gap-4">
            <div><dt className="text-sm text-muted">Name</dt><dd className="font-semibold">{user.name}</dd></div>
            <div><dt className="text-sm text-muted">Email</dt><dd className="font-semibold">{user.email}</dd></div>
            <div><dt className="text-sm text-muted">Role</dt><dd className="font-semibold">{user.role === 'ADMIN' ? 'Administrator' : 'Member'}</dd></div>
          </dl>
        </section>

        <section aria-labelledby="pw" className="rounded-3xl bg-surface p-6 ring-1 ring-line sm:p-8">
          <h2 id="pw" className="font-display text-3xl font-black uppercase">Change password</h2>
          <p className="mt-2 text-muted">We’ll email you a confirmation and sign out your other devices. Signed up with Google and never set a password? Leave the current password empty.</p>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 grid gap-5">
            {errors.root && <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>}
            <TextField label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
            <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." error={errors.newPassword?.message} {...register('newPassword')} />
            <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
            <Button type="submit" size="lg" loading={isSubmitting} className="mt-2 justify-self-start">
              {isSubmitting ? 'Saving' : 'Change password'}
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
