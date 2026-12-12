import { z } from 'zod';
import { CATEGORIES } from '@/lib/format';

export const eventFormSchema = (mode: 'create' | 'edit') =>
  z
    .object({
      eventCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{2,19}$/, 'Use 3–20 letters, numbers or dashes.'),
      name: z.string().trim().min(3, 'Name must be at least 3 characters.').max(120),
      venue: z.string().trim().min(2, 'Enter a venue.').max(160),
      city: z.string().trim().min(2, 'Enter a city.').max(60),
      category: z.enum(CATEGORIES as [string, ...string[]], { error: 'Choose a category.' }),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
      time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a start time.'),
      ticketPrice: z.coerce.number({ error: 'Enter a price.' }).min(0, 'Price can’t be negative.').max(100000, 'Maximum ₹1,00,000.')
        .refine((v) => Number.isInteger(Math.round(v * 100)) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most two decimal places.'),
      totalSeats: mode === 'create'
        ? z.coerce.number({ error: 'Enter a seat count.' }).int('Seats must be a whole number.').min(1, 'At least 1 seat.').max(1_000_000, 'At most 1,000,000 seats.')
        : z.any().optional(),
      description: z.string().trim().max(5000).optional(),
      imageUrl: z.union([z.literal(''), z.string().trim().url('Enter a full image URL starting with https://').refine((u) => /^https?:\/\//i.test(u), 'Use an http(s) URL.')]).optional(),
    })
    .refine((v) => mode === 'edit' || new Date(`${v.date}T${v.time}:00+05:30`).getTime() > Date.now(), {
      path: ['date'],
      message: 'The event must start in the future.',
    });

export type EventFormValues = z.output<ReturnType<typeof eventFormSchema>>;
/** What the form fields hold before coercion (numbers arrive as strings). */
export type EventFormInput = z.input<ReturnType<typeof eventFormSchema>>;
