import { Router, type CookieOptions, type RequestHandler } from 'express';
import type { Env } from '../../config/env.js';
import { SESSION_COOKIE, currentUser } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { AuthService } from './service.js';
import { loginSchema, registerSchema } from './schemas.js';

function sessionCookieOptions(env: Env): CookieOptions {
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict', path: '/api' };
}

export function authRoutes(auth: AuthService, env: Env, authenticate: RequestHandler) {
  const router = Router();
  const limiter = createRateLimiter(env.AUTH_RATE_LIMIT_MAX);

  router.post('/register', limiter, validate('body', registerSchema), async (_req, res) => {
    const user = await auth.register(res.locals.body);
    created(res, { user }, 'Account created successfully');
  });

  router.post('/login', limiter, validate('body', loginSchema), async (_req, res) => {
    const session = await auth.login(res.locals.body);
    res.cookie(SESSION_COOKIE, session.token, { ...sessionCookieOptions(env), expires: session.expiresAt });
    ok(res, session, 'Logged in successfully');
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(env));
    ok(res, null, 'Logged out');
  });

  router.get('/me', authenticate, async (_req, res) => {
    ok(res, { user: await auth.me(currentUser(res).id) });
  });

  return router;
}
