import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Prisma, type User } from '@prisma/client';
import type { Env } from '../../config/env.js';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { deliver, type Mailer } from '../mail/mailer.js';
import { loginAlertEmail, passwordChangedEmail, passwordResetEmail, welcomeEmail } from '../mail/templates.js';
import type { VerifyGoogleToken } from './google.js';
import type { LoginInput, RegisterInput } from './schemas.js';

export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

export function toPublicUser(u: Pick<User, keyof PublicUser>): PublicUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

/** Request details shown in the sign-in alert email. */
export interface ClientMeta {
  userAgent?: string;
  ip?: string;
}

const INVALID_CREDENTIALS = 'Invalid email or password.';
const RESET_TTL_MINUTES = 30;
const INVALID_RESET = 'This reset link is invalid or has expired. Please request a new one.';
// Verified against when the email is unknown so both paths cost one Argon2 verification.
const dummyHash = argon2.hash('timing-equaliser-password', { type: argon2.argon2id });

const hashPassword = (p: string) => argon2.hash(p, { type: argon2.argon2id });
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function createAuthService(db: Db, env: Env, mailer: Mailer, verifyGoogleToken?: VerifyGoogleToken) {
  function issueSession(user: User) {
    const token = jwt.sign({ role: user.role }, env.JWT_SECRET, {
      subject: user.id,
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
    const { exp } = jwt.decode(token) as { exp: number };
    return { user: toPublicUser(user), token, expiresAt: new Date(exp * 1000) };
  }

  async function setPassword(userId: string, password: string) {
    // Second resolution, like JWT iat: tokens issued earlier this second still count as "before".
    const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    return db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), passwordChangedAt: changedAt } });
  }

  return {
    async register(input: RegisterInput): Promise<PublicUser> {
      const passwordHash = await hashPassword(input.password);
      try {
        const user = await db.user.create({
          data: { name: input.name, email: input.email, passwordHash, role: 'USER' },
        });
        deliver(mailer, welcomeEmail(user, env.APP_URL));
        return toPublicUser(user);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw AppError.conflict('DUPLICATE_EMAIL', 'An account with this email already exists.');
        }
        throw e;
      }
    },

    async login(input: LoginInput, meta: ClientMeta = {}) {
      const user = await db.user.findUnique({ where: { email: input.email } });
      const valid = user?.passwordHash
        ? await argon2.verify(user.passwordHash, input.password)
        : (await argon2.verify(await dummyHash, input.password), false);
      if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);

      deliver(mailer, loginAlertEmail(user, { ...meta, when: new Date(), method: 'email and password' }, env.APP_URL));
      return issueSession(user);
    },

    async google(credential: string, meta: ClientMeta = {}) {
      if (!verifyGoogleToken) throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Google sign-in is not configured.');
      const profile = await verifyGoogleToken(credential);
      if (!profile.emailVerified) throw AppError.unauthorized('Your Google email address is not verified.');

      let user =
        (await db.user.findUnique({ where: { googleId: profile.sub } })) ??
        (await db.user.findUnique({ where: { email: profile.email } }));
      // Admin accounts are provisioned by seed and must use their password.
      if (user?.role === 'ADMIN') throw AppError.forbidden('Administrators must sign in with email and password.');

      const isNew = !user;
      if (!user) {
        user = await db.user.create({
          data: { name: profile.name.slice(0, 80), email: profile.email, googleId: profile.sub, role: 'USER' },
        });
      } else if (!user.googleId) {
        user = await db.user.update({ where: { id: user.id }, data: { googleId: profile.sub } });
      }

      deliver(
        mailer,
        isNew ? welcomeEmail(user, env.APP_URL) : loginAlertEmail(user, { ...meta, when: new Date(), method: 'Google' }, env.APP_URL),
      );
      return issueSession(user);
    },

    async me(id: string): Promise<PublicUser> {
      const user = await db.user.findUnique({ where: { id } });
      if (!user) throw AppError.unauthorized();
      return toPublicUser(user);
    },

    /** Always resolves the same way so callers can't learn which emails have accounts. */
    async forgotPassword(email: string) {
      const user = await db.user.findUnique({ where: { email } });
      if (!user) return;
      const token = randomBytes(32).toString('base64url');
      await db.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000) },
      });
      deliver(mailer, passwordResetEmail(user, `${env.APP_URL}/reset-password?token=${token}`, RESET_TTL_MINUTES));
    },

    async resetPassword(token: string, password: string) {
      const now = new Date();
      // Claim the token atomically so two concurrent requests can't both use it.
      const claimed = await db.passwordResetToken.updateManyAndReturn({
        where: { tokenHash: sha256(token), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      const row = claimed[0];
      if (!row) throw AppError.badRequest('INVALID_RESET_TOKEN', INVALID_RESET);

      const user = await setPassword(row.userId, password);
      await db.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } });
      deliver(mailer, passwordChangedEmail(user, env.APP_URL));
    },

    async changePassword(userId: string, currentPassword: string | undefined, newPassword: string) {
      const user = await db.user.findUnique({ where: { id: userId } });
      if (!user) throw AppError.unauthorized();
      if (user.passwordHash && !(currentPassword && (await argon2.verify(user.passwordHash, currentPassword)))) {
        throw AppError.badRequest('INVALID_CREDENTIALS', 'Your current password is incorrect.');
      }
      const updated = await setPassword(user.id, newPassword);
      deliver(mailer, passwordChangedEmail(updated, env.APP_URL));
      return issueSession(updated);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
