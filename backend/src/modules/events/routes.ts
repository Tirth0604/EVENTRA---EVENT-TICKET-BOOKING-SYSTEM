import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { EventService } from './service.js';
import { createEventSchema, searchEventsSchema } from './schemas.js';

export function eventRoutes(events: EventService, authenticate: RequestHandler) {
  const router = Router();
  const admin = [authenticate, requireRole('ADMIN')];

  // Static routes must be registered before /:id
  router.get('/', authenticate, validate('query', searchEventsSchema), async (_req, res) => {
    ok(res, await events.search(res.locals.query));
  });

  router.get('/search', authenticate, validate('query', searchEventsSchema), async (_req, res) => {
    ok(res, await events.search(res.locals.query));
  });

  router.get('/:id', authenticate, async (req, res) => {
    ok(res, { event: await events.getById(req.params.id as string) });
  });

  router.post('/', ...admin, validate('body', createEventSchema), async (_req, res) => {
    const event = await events.create(res.locals.body);
    created(res, { event }, 'Event created successfully');
  });

  return router;
}
