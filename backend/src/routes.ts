import { Router } from 'express';
import type { Env } from './config/env.js';
import type { Db } from './database/prisma.js';
import type { Clock } from './utils/clock.js';
import type { VerifyGoogleToken } from './modules/auth/google.js';
import { ok } from './utils/http.js';
import { createAuthService } from './modules/auth/service.js';
import { authRoutes } from './modules/auth/routes.js';
import { authenticate } from './middleware/auth.js';
import { PgRateLimitStore } from './middleware/rateLimit.js';
import { createAdminService } from './modules/admin/service.js';
import { adminRoutes } from './modules/admin/routes.js';
import { createEventService } from './modules/events/service.js';
import { eventRoutes } from './modules/events/routes.js';
import { createBookingService } from './modules/bookings/service.js';
import { bookingRoutes, eventBookingRoutes } from './modules/bookings/routes.js';

export interface RouteDeps {
  db: Db;
  env: Env;
  clock: Clock;
  verifyGoogleToken?: VerifyGoogleToken;
}

export function buildRoutes({ db, env, clock, verifyGoogleToken }: RouteDeps) {
  const requireAuth = authenticate(db, env);
  const router = Router();

  router.get('/health', (_req, res) => ok(res, { status: 'ok' }));
  router.get('/ready', async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      // Queue depth for monitoring: alert when failed > 0 or pending keeps growing.
      const [pending, failed] = await Promise.all([
        db.emailOutbox.count({ where: { status: 'PENDING' } }),
        db.emailOutbox.count({ where: { status: 'FAILED' } }),
      ]);
      ok(res, { status: 'ready', database: 'up', email: { pending, failed } });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable.' },
      });
    }
  });

  router.use(
    '/auth',
    authRoutes(
      createAuthService(db, env, verifyGoogleToken),
      env,
      requireAuth,
      new PgRateLimitStore(db, 'auth:'),
    ),
  );
  const bookings = createBookingService(db, clock, env.APP_URL);
  router.use('/events', eventBookingRoutes(bookings, requireAuth));
  const events = createEventService(db, clock, env.APP_URL);
  router.use('/events', eventRoutes(events, requireAuth));
  router.use('/bookings', bookingRoutes(bookings, requireAuth));
  router.use('/admin', adminRoutes(createAdminService(db, clock), events, requireAuth));

  return router;
}
