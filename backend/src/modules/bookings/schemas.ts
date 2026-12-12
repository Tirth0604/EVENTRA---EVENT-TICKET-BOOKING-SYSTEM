import { z } from 'zod';
import { LIMITS } from '../events/schemas.js';

const QUANTITY_MESSAGE = `Tickets must be a whole number between 1 and ${LIMITS.maxTicketsPerBooking}.`;

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number({ required_error: QUANTITY_MESSAGE, invalid_type_error: QUANTITY_MESSAGE })
      .int(QUANTITY_MESSAGE)
      .min(1, QUANTITY_MESSAGE)
      .max(LIMITS.maxTicketsPerBooking, QUANTITY_MESSAGE),
  })
  .strict();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
