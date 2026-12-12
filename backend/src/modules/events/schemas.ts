import { z } from 'zod';
import { paginationSchema } from '../../utils/pagination.js';

export const CATEGORIES = [
  'CONCERT',
  'CONFERENCE',
  'SPORTS',
  'THEATRE',
  'MUSIC',
  'TECHNOLOGY',
  'WORKSHOP',
  'FESTIVAL',
  'COMEDY',
  'ART_CULTURE',
] as const;

export const LIMITS = {
  maxSeatsPerEvent: 1_000_000,
  maxTicketPrice: 10_000_000, // paise = ₹1,00,000
} as const;

const int = (label: string) =>
  z
    .number({
      error: (i) =>
        i.input === undefined ? `${label} is required.` : `${label} must be a number.`,
    })
    .int(`${label} must be a whole number.`);

export const eventCodeSchema = z
  .string({ error: (i) => (i.input === undefined ? 'Event code is required.' : undefined) })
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
  name: z
    .string({ error: (i) => (i.input === undefined ? 'Event name is required.' : undefined) })
    .trim()
    .min(3, 'Event name must be at least 3 characters.')
    .max(120),
  venue: z
    .string({ error: (i) => (i.input === undefined ? 'Venue is required.' : undefined) })
    .trim()
    .min(2, 'Venue is required.')
    .max(160),
  city: z
    .string({ error: (i) => (i.input === undefined ? 'City is required.' : undefined) })
    .transform((s) =>
      s
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase()
        .replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()),
    )
    .pipe(z.string().min(2, 'City is required.').max(60)),
  category: z.enum(CATEGORIES, { error: `Category must be one of ${CATEGORIES.join(', ')}.` }),
  startsAt: z
    .string({ error: (i) => (i.input === undefined ? 'Date and time are required.' : undefined) })
    .datetime({
      offset: true,
      message: 'Date and time must be ISO 8601 with a timezone, e.g. 2026-12-31T19:30:00+05:30.',
    })
    .transform((s) => new Date(s)),
  ticketPrice: int('Ticket price')
    .min(0, 'Ticket price cannot be negative.')
    .max(LIMITS.maxTicketPrice, 'Ticket price is too high.'),
  description: z.string().trim().max(5000).optional().nullable(),
  imageUrl: imageUrlSchema.optional().nullable(),
};

export const createEventSchema = z
  .object({
    ...eventFields,
    totalSeats: int('Seats')
      .min(1, 'An event needs at least one seat.')
      .max(LIMITS.maxSeatsPerEvent, `At most ${LIMITS.maxSeatsPerEvent} seats.`),
  })
  .strict();

export type CreateEventInput = z.infer<typeof createEventSchema>;

// ---------- search / listing ----------

const IST_OFFSET = '+05:30';
const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/**
 * Date filters accept either a date-only value (YYYY-MM-DD, interpreted as a whole day in
 * Asia/Kolkata, inclusive) or a full ISO 8601 timestamp with offset (exact instant, inclusive).
 */
// z.iso.* check real calendar dates (no 2027-02-30, leap years honoured); Date.parse would roll them over.
const dateOnly = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });

function dateParam(edge: 'start' | 'end') {
  return z.preprocess(
    blankToUndefined,
    z
      .string()
      .refine(
        (s) => dateOnly.safeParse(s).success || timestamp.safeParse(s).success,
        'Use a real calendar date (YYYY-MM-DD) or an ISO 8601 timestamp with a timezone.',
      )
      .transform((s) => {
        if (!dateOnly.safeParse(s).success) return { value: new Date(s), exclusive: false };
        const dayStart = new Date(`${s}T00:00:00${IST_OFFSET}`);
        if (edge === 'start') return { value: dayStart, exclusive: false };
        return { value: new Date(dayStart.getTime() + 24 * 60 * 60 * 1000), exclusive: true };
      })
      .optional(),
  );
}

const text = z.preprocess(blankToUndefined, z.string().trim().max(100).optional());
const price = z.preprocess(
  blankToUndefined,
  z.coerce
    .number()
    .int('Price must be a whole number of paise.')
    .min(0, 'Price cannot be negative.')
    .optional(),
);

export const SORT_FIELDS = ['startsAt', 'ticketPrice', 'name', 'seatsAvailable'] as const;

export const searchEventsSchema = z
  .object({
    q: text,
    name: text,
    venue: text,
    /** Matches the event's city field, case-insensitively. */
    city: z.preprocess(blankToUndefined, z.string().trim().min(1).max(60).optional()),
    /** true = hide sold-out events. */
    available: z.preprocess(
      blankToUndefined,
      z
        .enum(['true', 'false'], { error: 'available must be true or false.' })
        .transform((v) => v === 'true')
        .optional(),
    ),
    category: z.preprocess(
      (v) => (typeof blankToUndefined(v) === 'string' ? String(v).toUpperCase() : undefined),
      z.enum(CATEGORIES, { error: 'Unsupported category.' }).optional(),
    ),
    startDate: dateParam('start'),
    endDate: dateParam('end'),
    minPrice: price,
    maxPrice: price,
    sortBy: z
      .enum(SORT_FIELDS, { error: `sortBy must be one of ${SORT_FIELDS.join(', ')}.` })
      .default('startsAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
    ...paginationSchema,
  })
  .superRefine((v, ctx) => {
    if (v.startDate && v.endDate && v.startDate.value.getTime() > v.endDate.value.getTime()) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'End date must be on or after the start date.',
      });
    }
    if (v.minPrice !== undefined && v.maxPrice !== undefined && v.minPrice > v.maxPrice) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxPrice'],
        message: 'Maximum price must be greater than or equal to minimum price.',
      });
    }
  });

export type SearchEventsInput = z.infer<typeof searchEventsSchema>;

export const eventIdSchema = z.object({ id: z.string() });

export const updateEventSchema = z
  .object(
    {
      eventCode: eventFields.eventCode.optional(),
      name: eventFields.name.optional(),
      venue: eventFields.venue.optional(),
      city: eventFields.city.optional(),
      category: eventFields.category.optional(),
      startsAt: eventFields.startsAt.optional(),
      ticketPrice: eventFields.ticketPrice.optional(),
      description: eventFields.description,
      imageUrl: eventFields.imageUrl,
    },
    {
      error: (i) =>
        i.code === 'unrecognized_keys'
          ? 'Seat inventory cannot be edited here. Use the add-seats action instead.'
          : undefined,
    },
  )
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update.');

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

const SEAT_MESSAGE = `Seats must be a whole number between 1 and ${LIMITS.maxSeatsPerEvent}.`;
export const addSeatsSchema = z
  .object({
    seats: z
      .number({ error: (i) => (i.input === undefined ? SEAT_MESSAGE : SEAT_MESSAGE) })
      .int(SEAT_MESSAGE)
      .min(1, SEAT_MESSAGE)
      .max(LIMITS.maxSeatsPerEvent, SEAT_MESSAGE),
  })
  .strict();
