import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ok } from '../../utils/http.js';
import type { AdminService } from './service.js';
import { adminEventsSchema } from './schemas.js';

export function adminRoutes(admin: AdminService, authenticate: RequestHandler) {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));
  router.get('/stats', async (_req, res) => ok(res, await admin.stats()));
  router.get('/events', validate('query', adminEventsSchema), async (_req, res) =>
    ok(res, await admin.listEvents(res.locals.query)),
  );
  return router;
}
