import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { SESSION_COOKIE, currentUser } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { AuthService } from './service.js';
import { loginSchema, registerSchema } from './schemas.js';

export function authRoutes(auth: AuthService, env: Env, authenticate: RequestHandler) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Please wait a few minutes and try again.')),
  });

  router.post('/register', limiter, validate('body', registerSchema), async (_req, res) => {
    const user = await auth.register(res.locals.body);
    created(res, { user }, 'Account created successfully');
  });

  router.post('/login', limiter, validate('body', loginSchema), async (_req, res) => {
    const { user, token, expiresAt } = await auth.login(res.locals.body);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'strict',
      path: '/api',
      expires: expiresAt,
    });
    ok(res, { user, token, expiresAt }, 'Logged in successfully');
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: '/api', httpOnly: true, sameSite: 'strict', secure: env.COOKIE_SECURE });
    ok(res, null, 'Logged out');
  });

  router.get('/me', authenticate, async (_req, res) => {
    ok(res, { user: await auth.me(currentUser(res).id) });
  });

  return router;
}
