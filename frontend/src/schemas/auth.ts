import { z } from 'zod';

/** Mirrors the backend policy; the server remains the authority. */
export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p: string) => p.length >= 8 && p.length <= 128 },
  { id: 'letter', label: 'A letter', test: (p: string) => /[A-Za-z]/.test(p) },
  { id: 'digit', label: 'A number', test: (p: string) => /\d/.test(p) },
] as const;

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.').max(80, 'Name must be at most 80 characters.'),
    email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
    password: z
      .string()
      .min(1, 'Choose a password.')
      .refine((p) => PASSWORD_RULES.every((r) => r.test(p)), 'Password must be at least 8 characters with a letter and a number.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords don’t match.' });

const newPassword = z
  .string()
  .min(1, 'Choose a password.')
  .refine((p) => PASSWORD_RULES.every((r) => r.test(p)), 'Password must be at least 8 characters with a letter and a number.');

export const forgotSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
});

export const resetSchema = z
  .object({ password: newPassword, confirmPassword: z.string().min(1, 'Confirm your password.') })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords don’t match.' });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().optional(), newPassword, confirmPassword: z.string().min(1, 'Confirm your password.') })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords don’t match.' });

export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
