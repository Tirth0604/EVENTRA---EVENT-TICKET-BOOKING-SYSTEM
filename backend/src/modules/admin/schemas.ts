import { z } from 'zod';
import { CATEGORIES } from '../events/schemas.js';
import { paginationSchema } from '../../utils/pagination.js';

export const adminEventsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'upcoming', 'past']).default('all'),
  category: z.preprocess(
    (v) => (v ? String(v).toUpperCase() : undefined),
    z.enum(CATEGORIES).optional(),
  ),
  sortBy: z
    .enum(['startsAt', 'name', 'ticketPrice', 'seatsAvailable', 'createdAt'])
    .default('startsAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  ...paginationSchema,
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminEventsInput = z.infer<typeof adminEventsSchema>;
