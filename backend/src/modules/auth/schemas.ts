import { z } from 'zod';

export const PASSWORD_POLICY =
  'Password must be 8–128 characters and include at least one letter and one number.';

export const emailSchema = z
  .string({ error: (i) => (i.input === undefined ? 'Email is required.' : undefined) })
  .trim()
  .toLowerCase()
  .max(254)
  .email('Enter a valid email address.');

export const passwordSchema = z
  .string({ error: (i) => (i.input === undefined ? 'Password is required.' : undefined) })
  .min(8, PASSWORD_POLICY)
  .max(128, PASSWORD_POLICY)
  .regex(/[A-Za-z]/, PASSWORD_POLICY)
  .regex(/\d/, PASSWORD_POLICY);

export const registerSchema = z
  .object({
    name: z
      .string({
        error: (i) => (i.input === undefined ? 'Name is required.' : 'Name must be text.'),
      })
      .trim()
      .min(1, 'Name is required.')
      .max(80, 'Name must be at most 80 characters.'),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z
      .string({ error: (i) => (i.input === undefined ? 'Password is required.' : undefined) })
      .min(1, 'Password is required.')
      .max(128),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

export const googleSchema = z
  .object({
    credential: z
      .string({
        error: (i) => (i.input === undefined ? 'Google credential is required.' : undefined),
      })
      .min(1)
      .max(4096),
  })
  .strict();

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();

export const resetPasswordSchema = z
  .object({
    token: z
      .string({ error: (i) => (i.input === undefined ? 'Reset token is required.' : undefined) })
      .min(1)
      .max(256),
    password: passwordSchema,
  })
  .strict();

export const verifyEmailSchema = z.object({ token: z.string().min(1).max(256) }).strict();

export const changePasswordSchema = z
  .object({
    /** Optional only for Google accounts that have never set a password. */
    currentPassword: z.string().max(128).optional(),
    newPassword: passwordSchema,
  })
  .strict();
