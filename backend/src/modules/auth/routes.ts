import { Router, type CookieOptions, type Request, type RequestHandler, type Response } from 'express';
import type { Env } from '../../config/env.js';
import { SESSION_COOKIE, currentUser } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { AuthService, ClientMeta } from './service.js';
import {
  changePasswordSchema, forgotPasswordSchema, googleSchema, loginSchema, registerSchema, resetPasswordSchema,
} from './schemas.js';

function sessionCookieOptions(env: Env): CookieOptions {
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict', path: '/api' };
}

const meta = (req: Request): ClientMeta => ({ userAgent: req.get('user-agent')?.slice(0, 300), ip: req.ip });

export function authRoutes(auth: AuthService, env: Env, authenticate: RequestHandler) {
  const router = Router();
  const limiter = createRateLimiter(env.AUTH_RATE_LIMIT_MAX);

  router.post('/register', limiter, validate('body', registerSchema), async (_req, res) => {
    const user = await auth.register(res.locals.body);
    created(res, { user }, 'Account created successfully');
  });

  const startSession = (res: Response, session: { token: string; expiresAt: Date }) =>
    res.cookie(SESSION_COOKIE, session.token, { ...sessionCookieOptions(env), expires: session.expiresAt });

  router.post('/login', limiter, validate('body', loginSchema), async (req, res) => {
    const session = await auth.login(res.locals.body, meta(req));
    startSession(res, session);
    ok(res, session, 'Logged in successfully');
  });

  router.post('/google', limiter, validate('body', googleSchema), async (req, res) => {
    const session = await auth.google(res.locals.body.credential, meta(req));
    startSession(res, session);
    ok(res, session, 'Signed in with Google');
  });

  router.post('/forgot-password', limiter, validate('body', forgotPasswordSchema), async (_req, res) => {
    await auth.forgotPassword(res.locals.body.email);
    ok(res, null, "If an account exists for that email, we've sent a link to reset the password.");
  });

  router.post('/reset-password', limiter, validate('body', resetPasswordSchema), async (_req, res) => {
    await auth.resetPassword(res.locals.body.token, res.locals.body.password);
    ok(res, null, 'Password updated. You can now log in with your new password.');
  });

  router.post('/change-password', limiter, authenticate, validate('body', changePasswordSchema), async (_req, res) => {
    const { currentPassword, newPassword } = res.locals.body;
    const session = await auth.changePassword(currentUser(res).id, currentPassword, newPassword);
    startSession(res, session);
    ok(res, session, 'Password changed');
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
