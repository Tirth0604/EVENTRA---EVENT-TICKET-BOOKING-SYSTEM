import { z } from 'zod';
import { LIMITS } from '../events/schemas.js';
import { paginationSchema } from '../../utils/pagination.js';

// The only quantity limit is inventory (checked atomically when booking); this bound just keeps
// input inside the largest possible event.
const QUANTITY_MESSAGE = 'Tickets must be a whole number of at least 1.';

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number({ error: QUANTITY_MESSAGE })
      .int(QUANTITY_MESSAGE)
      .min(1, QUANTITY_MESSAGE)
      .max(
        LIMITS.maxSeatsPerEvent,
        `No event has more than ${LIMITS.maxSeatsPerEvent.toLocaleString('en-IN')} seats.`,
      ),
    /** The unit price (paise) the customer reviewed. A guard only: the charge always uses the server price. */
    expectedUnitPrice: z.number().int().min(0).optional(),
  })
  .strict();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;

/** Optional Idempotency-Key header: a retry with the same key returns the original booking. */
export const idempotencyKeySchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_-]{8,100}$/,
    'Idempotency-Key must be 8-100 letters, digits, dashes or underscores.',
  )
  .optional();

export const myBookingsSchema = z.object({
  scope: z.enum(['all', 'upcoming', 'past', 'cancelled']).default('all'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  ...paginationSchema,
});

export type MyBookingsInput = z.infer<typeof myBookingsSchema>;
