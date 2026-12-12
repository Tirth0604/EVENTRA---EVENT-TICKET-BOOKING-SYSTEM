import type { RequestHandler, Response } from 'express';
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

/**
 * Verifies the JWT (signature + expiry), then re-loads the account so that deleted
 * users are rejected and the database role — never the token claim — is authoritative.
 */
export function authenticate(db: Db, env: Env): RequestHandler {
  return async (req, res, next) => {
    const found = extractToken(req.headers.authorization, req.cookies?.[SESSION_COOKIE]);
    if (!found) return next(AppError.unauthorized());

    let sub: string;
    let iat: number;
    try {
      const payload = jwt.verify(found.token, env.JWT_SECRET, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || !payload.sub) throw new Error('bad payload');
      sub = payload.sub;
      iat = payload.iat ?? 0;
    } catch {
      return next(AppError.unauthorized('Your session is invalid or has expired. Please log in again.'));
    }

    if (found.viaCookie && !SAFE_METHODS.has(req.method) && req.headers[CSRF_HEADER] !== CSRF_VALUE) {
      return next(AppError.forbidden('Missing CSRF protection header.'));
    }

    const user = await db.user
      .findUnique({ where: { id: sub }, select: { id: true, name: true, email: true, role: true, passwordChangedAt: true } })
      .catch(() => null);
    if (!user) return next(AppError.unauthorized('Your account could not be found. Please log in again.'));
    // Sessions issued before a password reset/change are revoked.
    if (user.passwordChangedAt && iat * 1000 < user.passwordChangedAt.getTime()) {
      return next(AppError.unauthorized('Your password was changed. Please log in again.'));
    }

    res.locals.user = { id: user.id, name: user.name, email: user.email, role: user.role } satisfies AuthUser;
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
