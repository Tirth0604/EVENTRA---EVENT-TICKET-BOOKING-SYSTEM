import {
  Router,
  type CookieOptions,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { Store } from 'express-rate-limit';
import type { Env } from '../../config/env.js';
import { SESSION_COOKIE, currentUser, sessionIdOf } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { created, ok } from '../../utils/http.js';
import type { AuthService, ClientMeta } from './service.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './schemas.js';

function sessionCookieOptions(env: Env): CookieOptions {
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict', path: '/api' };
}

const meta = (req: Request): ClientMeta => ({
  userAgent: req.get('user-agent')?.slice(0, 300),
  ip: req.ip,
});

export function authRoutes(
  auth: AuthService,
  env: Env,
  authenticate: RequestHandler,
  limiterStore?: Store,
) {
  const router = Router();
  const limiter = createRateLimiter(env.AUTH_RATE_LIMIT_MAX, limiterStore);

  router.post('/register', limiter, validate('body', registerSchema), async (_req, res) => {
    const user = await auth.register(res.locals.body);
    created(res, { user }, 'Account created successfully');
  });

  const startSession = (res: Response, session: { token: string; expiresAt: Date }) =>
    res.cookie(SESSION_COOKIE, session.token, {
      ...sessionCookieOptions(env),
      expires: session.expiresAt,
    });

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

  router.post(
    '/google/link',
    limiter,
    authenticate,
    validate('body', googleSchema),
    async (_req, res) => {
      ok(
        res,
        { user: await auth.linkGoogle(currentUser(res).id, res.locals.body.credential) },
        'Google sign-in connected',
      );
    },
  );

  router.post(
    '/forgot-password',
    limiter,
    validate('body', forgotPasswordSchema),
    async (_req, res) => {
      await auth.forgotPassword(res.locals.body.email);
      ok(
        res,
        null,
        'If an account exists for that email, a reset link is on its way. It can take a few minutes to arrive.',
      );
    },
  );

  router.post('/verify-email', limiter, validate('body', verifyEmailSchema), async (_req, res) => {
    await auth.verifyEmail(res.locals.body.token);
    ok(res, null, 'Email address confirmed');
  });

  router.post('/resend-verification', limiter, authenticate, async (_req, res) => {
    await auth.resendVerification(currentUser(res).id);
    ok(res, null, 'If your address still needs confirming, a new link is on its way.');
  });

  router.post(
    '/reset-password',
    limiter,
    validate('body', resetPasswordSchema),
    async (_req, res) => {
      await auth.resetPassword(res.locals.body.token, res.locals.body.password);
      ok(res, null, 'Password updated. You can now log in with your new password.');
    },
  );

  router.post(
    '/change-password',
    limiter,
    authenticate,
    validate('body', changePasswordSchema),
    async (_req, res) => {
      const { currentPassword, newPassword } = res.locals.body;
      const session = await auth.changePassword(currentUser(res).id, currentPassword, newPassword);
      startSession(res, session);
      ok(res, session, 'Password changed');
    },
  );

  // Revokes the server-side session too, so a copied bearer token stops working immediately.
  router.post('/logout', async (req, res) => {
    const sessionId = sessionIdOf(req, env);
    if (sessionId) await auth.logout(sessionId);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(env));
    ok(res, null, 'Logged out');
  });

  router.get('/me', authenticate, async (_req, res) => {
    ok(res, { user: await auth.me(currentUser(res).id) });
  });

  return router;
}
