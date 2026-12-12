import { z } from 'zod';

export const CATEGORIES = [
  'CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'MUSIC',
  'TECHNOLOGY', 'WORKSHOP', 'FESTIVAL', 'COMEDY', 'ART_CULTURE',
] as const;

export const LIMITS = {
  maxSeatsPerEvent: 1_000_000,
  maxTicketPrice: 10_000_000, // paise = ₹1,00,000
  maxTicketsPerBooking: 20,
} as const;

const int = (label: string) =>
  z.number({ required_error: `${label} is required.`, invalid_type_error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`);

export const eventCodeSchema = z
  .string({ required_error: 'Event code is required.' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9-]{2,19}$/, 'Event code must be 3–20 letters, digits or dashes.');

const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url('Image must be a valid URL.')
  .refine((u) => /^https?:\/\//i.test(u), 'Image URL must use http or https.');

export const eventFields = {
  eventCode: eventCodeSchema,
  name: z.string({ required_error: 'Event name is required.' }).trim().min(3, 'Event name must be at least 3 characters.').max(120),
  venue: z.string({ required_error: 'Venue is required.' }).trim().min(2, 'Venue is required.').max(160),
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: `Category must be one of ${CATEGORIES.join(', ')}.` }) }),
  startsAt: z
    .string({ required_error: 'Date and time are required.' })
    .datetime({ offset: true, message: 'Date and time must be ISO 8601 with a timezone, e.g. 2026-12-31T19:30:00+05:30.' })
    .transform((s) => new Date(s)),
  ticketPrice: int('Ticket price').min(0, 'Ticket price cannot be negative.').max(LIMITS.maxTicketPrice, 'Ticket price is too high.'),
  description: z.string().trim().max(5000).optional().nullable(),
  imageUrl: imageUrlSchema.optional().nullable(),
};

export const createEventSchema = z
  .object({
    ...eventFields,
    totalSeats: int('Seats').min(1, 'An event needs at least one seat.').max(LIMITS.maxSeatsPerEvent, `At most ${LIMITS.maxSeatsPerEvent} seats.`),
  })
  .strict();

export type CreateEventInput = z.infer<typeof createEventSchema>;
