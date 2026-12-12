import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created } from '../../utils/http.js';
import type { EventService } from './service.js';
import { createEventSchema } from './schemas.js';

export function eventRoutes(events: EventService, authenticate: RequestHandler) {
  const router = Router();
  const admin = [authenticate, requireRole('ADMIN')];

  router.post('/', ...admin, validate('body', createEventSchema), async (_req, res) => {
    const event = await events.create(res.locals.body);
    created(res, { event }, 'Event created successfully');
  });

  return router;
}
