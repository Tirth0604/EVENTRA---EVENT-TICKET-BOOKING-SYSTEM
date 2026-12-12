import { Router, type RequestHandler } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { BookingService } from './service.js';
import { bookTicketsSchema, myBookingsSchema } from './schemas.js';

/** Mounted under /api/events so the public path is POST /api/events/:id/book. */
export function eventBookingRoutes(bookings: BookingService, authenticate: RequestHandler) {
  const router = Router();
  router.post(
    '/:id/book',
    authenticate,
    validate('body', bookTicketsSchema, 'INVALID_TICKET_QUANTITY'),
    async (req, res) => {
      const booking = await bookings.book(
        currentUser(res).id,
        req.params.id as string,
        res.locals.body.tickets,
      );
      created(res, { booking }, 'Booking confirmed successfully');
    },
  );
  return router;
}

/** Mounted under /api/bookings. */
export function bookingRoutes(bookings: BookingService, authenticate: RequestHandler) {
  const router = Router();
  router.use(authenticate);

  router.get('/me', validate('query', myBookingsSchema), async (_req, res) => {
    ok(res, await bookings.listForUser(currentUser(res).id, res.locals.query));
  });

  router.get('/:id', async (req, res) => {
    ok(res, { booking: await bookings.getForUser(currentUser(res).id, req.params.id as string) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const booking = await bookings.cancel(currentUser(res).id, req.params.id as string);
    ok(res, { booking }, 'Booking cancelled. Tickets have been returned to availability.');
  });

  return router;
}
