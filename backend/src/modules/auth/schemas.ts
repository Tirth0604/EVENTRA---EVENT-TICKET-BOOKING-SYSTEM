import { z } from 'zod';

export const PASSWORD_POLICY =
  'Password must be 8–128 characters and include at least one letter and one number.';

export const emailSchema = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .max(254)
  .email('Enter a valid email address.');

export const registerSchema = z
  .object({
    name: z
      .string({ required_error: 'Name is required.', invalid_type_error: 'Name must be text.' })
      .trim()
      .min(1, 'Name is required.')
      .max(80, 'Name must be at most 80 characters.'),
    email: emailSchema,
    password: z
      .string({ required_error: 'Password is required.' })
      .min(8, PASSWORD_POLICY)
      .max(128, PASSWORD_POLICY)
      .regex(/[A-Za-z]/, PASSWORD_POLICY)
      .regex(/\d/, PASSWORD_POLICY),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(128),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
