import { z } from 'zod';
import { LIMITS } from '../events/schemas.js';
import { paginationSchema } from '../../utils/pagination.js';

const QUANTITY_MESSAGE = `Tickets must be a whole number between 1 and ${LIMITS.maxTicketsPerBooking}.`;

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number({ error: (i) => (i.input === undefined ? QUANTITY_MESSAGE : QUANTITY_MESSAGE) })
      .int(QUANTITY_MESSAGE)
      .min(1, QUANTITY_MESSAGE)
      .max(LIMITS.maxTicketsPerBooking, QUANTITY_MESSAGE),
  })
  .strict();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;

export const myBookingsSchema = z.object({
  scope: z.enum(['all', 'upcoming', 'past', 'cancelled']).default('all'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  ...paginationSchema,
});

export type MyBookingsInput = z.infer<typeof myBookingsSchema>;
