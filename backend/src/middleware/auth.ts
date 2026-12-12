import type { Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import type { Env } from '../config/env.js';
import type { Db } from '../database/prisma.js';
import { AppError } from '../errors/AppError.js';

export const SESSION_COOKIE = 'eventra_session';
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'eventra';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export function currentUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw AppError.unauthorized();
  return user;
}

function extractToken(header: string | undefined, cookie: string | undefined) {
  if (header?.startsWith('Bearer ')) return { token: header.slice(7).trim(), viaCookie: false };
  if (cookie) return { token: cookie, viaCookie: true };
  return null;
}

/** Verifies signature and expiry and returns the claims we rely on, or null. */
function readToken(token: string, env: Env) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || !payload.jti) return null;
    return { sub: payload.sub, sessionId: payload.jti };
  } catch {
    return null;
  }
}

/** The session id of the request's token, if it carries a valid one (used by logout). */
export function sessionIdOf(req: Request, env: Env) {
  const found = extractToken(req.headers.authorization, req.cookies?.[SESSION_COOKIE]);
  return found ? (readToken(found.token, env)?.sessionId ?? null) : null;
}

/**
 * Verifies the JWT, then checks its server-side session: revoked (logout, password change)
 * or expired sessions are rejected, and the database role, never the token claim, is authoritative.
 */
export function authenticate(db: Db, env: Env): RequestHandler {
  return async (req, res, next) => {
    const found = extractToken(req.headers.authorization, req.cookies?.[SESSION_COOKIE]);
    if (!found) return next(AppError.unauthorized());

    const claims = readToken(found.token, env);
    if (!claims)
      return next(
        AppError.unauthorized('Your session is invalid or has expired. Please log in again.'),
      );

    if (
      found.viaCookie &&
      !SAFE_METHODS.has(req.method) &&
      req.headers[CSRF_HEADER] !== CSRF_VALUE
    ) {
      return next(AppError.forbidden('Missing CSRF protection header.'));
    }

    const session = await db.session
      .findUnique({
        where: { id: claims.sessionId },
        select: {
          userId: true,
          revokedAt: true,
          expiresAt: true,
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      })
      .catch(() => null);
    if (
      !session ||
      session.userId !== claims.sub ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      return next(AppError.unauthorized('Your session has ended. Please log in again.'));
    }

    const { user } = session;
    res.locals.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    } satisfies AuthUser;
    res.locals.sessionId = claims.sessionId;
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    const user = currentUser(res);
    if (!roles.includes(user.role)) return next(AppError.forbidden());
    next();
  };
}
