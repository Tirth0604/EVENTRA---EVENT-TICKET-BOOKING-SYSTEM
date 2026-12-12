import { Router, type RequestHandler } from 'express';
import { currentUser, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { EventService } from './service.js';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from './schemas.js';

export function eventRoutes(events: EventService, authenticate: RequestHandler) {
  const router = Router();
  const admin = [authenticate, requireRole('ADMIN')];
  const id = (p: unknown) => p as string;

  // Static routes must be registered before /:id
  router.get('/', authenticate, validate('query', searchEventsSchema), async (_req, res) => {
    ok(res, await events.search(res.locals.query));
  });

  router.get('/search', authenticate, validate('query', searchEventsSchema), async (_req, res) => {
    ok(res, await events.search(res.locals.query));
  });

  router.get('/cities', authenticate, async (_req, res) => {
    ok(res, { cities: await events.cities() });
  });

  router.get('/:id', authenticate, async (req, res) => {
    ok(res, { event: await events.getById(id(req.params.id)) });
  });

  router.post('/', ...admin, validate('body', createEventSchema), async (_req, res) => {
    created(
      res,
      { event: await events.create(res.locals.body, currentUser(res).id) },
      'Event created successfully',
    );
  });

  router.put('/:id', ...admin, validate('body', updateEventSchema), async (req, res) => {
    ok(
      res,
      { event: await events.update(id(req.params.id), res.locals.body, currentUser(res).id) },
      'Event updated successfully',
    );
  });

  router.delete('/:id', ...admin, async (req, res) => {
    await events.remove(id(req.params.id), currentUser(res).id);
    ok(res, null, 'Event deleted successfully');
  });

  router.post(
    '/:id/add-seats',
    ...admin,
    validate('body', addSeatsSchema, 'INVALID_SEAT_QUANTITY'),
    async (req, res) => {
      const event = await events.addSeats(
        id(req.params.id),
        res.locals.body.seats,
        currentUser(res).id,
      );
      ok(res, { event }, `${res.locals.body.seats} seats added`);
    },
  );

  return router;
}
