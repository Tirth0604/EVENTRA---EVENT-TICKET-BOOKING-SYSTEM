import { Router, type RequestHandler } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created } from '../../utils/http.js';
import type { BookingService } from './service.js';
import { bookTicketsSchema } from './schemas.js';

/** Mounted under /api/events so the public path is POST /api/events/:id/book. */
export function eventBookingRoutes(bookings: BookingService, authenticate: RequestHandler) {
  const router = Router();
  router.post(
    '/:id/book',
    authenticate,
    validate('body', bookTicketsSchema, 'INVALID_TICKET_QUANTITY'),
    async (req, res) => {
      const booking = await bookings.book(currentUser(res).id, req.params.id as string, res.locals.body.tickets);
      created(res, { booking }, 'Booking confirmed successfully');
    },
  );
  return router;
}
