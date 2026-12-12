import { createHash, randomBytes, randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Prisma, type AuthTokenPurpose, type User } from '@prisma/client';
import type { Env } from '../../config/env.js';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { enqueueEmail } from '../mail/outbox.js';
import {
  googleLinkedEmail,
  loginAlertEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
  welcomeEmail,
} from '../mail/templates.js';
import { googleIsAuthoritative, type GoogleProfile, type VerifyGoogleToken } from './google.js';
import type { LoginInput, RegisterInput } from './schemas.js';

type Tx = Prisma.TransactionClient;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: User['role'];
  createdAt: Date;
  emailVerified: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
}

export function toPublicUser(u: User): PublicUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
    emailVerified: u.emailVerifiedAt !== null,
    hasPassword: u.passwordHash !== null,
    googleLinked: u.googleId !== null,
  };
}

/** Request details shown in the sign-in alert email. */
export interface ClientMeta {
  userAgent?: string;
  ip?: string;
}

const INVALID_CREDENTIALS = 'Invalid email or password.';
const TTL_MINUTES: Record<AuthTokenPurpose, number> = {
  PASSWORD_RESET: 30,
  EMAIL_VERIFICATION: 24 * 60,
};
const INVALID_RESET = 'This reset link is invalid or has expired. Please request a new one.';
const INVALID_VERIFY =
  'This confirmation link is invalid or has expired. Request a new one from your account page.';
// Verified against when the email is unknown so both paths cost one Argon2 verification.
const dummyHash = argon2.hash('timing-equaliser-password', { type: argon2.argon2id });

const hashPassword = (p: string) => argon2.hash(p, { type: argon2.argon2id });
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function createAuthService(db: Db, env: Env, verifyGoogleToken?: VerifyGoogleToken) {
  /** Creates a server-side session row; the JWT carries its id, so revoking the row ends the session. */
  async function issueSession(user: User, tx: Tx | Db = db) {
    const id = randomUUID();
    const token = jwt.sign({ role: user.role }, env.JWT_SECRET, {
      subject: user.id,
      jwtid: id,
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
    const expiresAt = new Date((jwt.decode(token) as { exp: number }).exp * 1000);
    await tx.session.create({ data: { id, userId: user.id, expiresAt } });
    return { user: toPublicUser(user), token, expiresAt };
  }

  async function createLink(tx: Tx, userId: string, purpose: AuthTokenPurpose) {
    const token = randomBytes(32).toString('base64url');
    await tx.authToken.create({
      data: {
        userId,
        purpose,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + TTL_MINUTES[purpose] * 60_000),
      },
    });
    const path = purpose === 'PASSWORD_RESET' ? 'reset-password' : 'verify-email';
    return `${env.APP_URL}/${path}?token=${token}`;
  }

  /** Claims a single-use link atomically, so two concurrent requests can't both use it. */
  async function claimLink(tx: Tx, token: string, purpose: AuthTokenPurpose, now: Date) {
    const [row] = await tx.authToken.updateManyAndReturn({
      where: { tokenHash: sha256(token), purpose, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return row;
  }

  /** Ends every session and voids every outstanding reset link for the user. */
  async function revokeCredentials(tx: Tx, userId: string, now: Date) {
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.authToken.updateMany({
      where: { userId, purpose: 'PASSWORD_RESET', usedAt: null },
      data: { usedAt: now },
    });
  }

  function assertNotAdmin(user: User | null) {
    // Admin accounts are provisioned by seed and must use their password.
    if (user?.role === 'ADMIN')
      throw AppError.forbidden('Administrators must sign in with email and password.');
  }

  /** Resolves which account a Google identity signs in to, linking only when that is provably safe. */
  async function googleAccount(
    tx: Tx,
    profile: GoogleProfile,
    now: Date,
  ): Promise<{ user: User; isNew: boolean }> {
    const linked = await tx.user.findUnique({ where: { googleId: profile.sub } });
    assertNotAdmin(linked);
    if (linked) return { user: linked, isNew: false };

    const authoritative = googleIsAuthoritative(profile);
    const existing = await tx.user.findUnique({ where: { email: profile.email } });
    assertNotAdmin(existing);
    if (!existing) {
      const user = await tx.user.create({
        data: {
          name: profile.name.slice(0, 80),
          email: profile.email,
          googleId: profile.sub,
          role: 'USER',
          emailVerifiedAt: authoritative ? now : null,
        },
      });
      const verifyLink = authoritative
        ? undefined
        : await createLink(tx, user.id, 'EMAIL_VERIFICATION');
      await enqueueEmail(tx, 'welcome', welcomeEmail(user, env.APP_URL, verifyLink));
      return { user, isNew: true };
    }

    if (!authoritative || existing.googleId) {
      throw AppError.conflict(
        'GOOGLE_LINK_REQUIRED',
        'An account already uses this email. Log in with your password, then connect Google from your account page.',
      );
    }
    // Google proves the mailbox. If the local account never proved it, its password may belong to
    // whoever registered the address first: remove it and end its sessions.
    const takeover = existing.emailVerifiedAt === null;
    if (takeover) await revokeCredentials(tx, existing.id, now);
    const user = await tx.user.update({
      where: { id: existing.id },
      data: {
        googleId: profile.sub,
        ...(takeover ? { passwordHash: null, emailVerifiedAt: now } : {}),
      },
    });
    await enqueueEmail(tx, 'google_linked', googleLinkedEmail(user, env.APP_URL, takeover));
    return { user, isNew: false };
  }

  async function verifiedGoogleProfile(credential: string) {
    if (!verifyGoogleToken)
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Google sign-in is not configured.');
    const profile = await verifyGoogleToken(credential);
    if (!profile.emailVerified)
      throw AppError.unauthorized('Your Google email address is not verified.');
    return profile;
  }

  return {
    async register(input: RegisterInput): Promise<PublicUser> {
      const passwordHash = await hashPassword(input.password);
      try {
        return await db.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: { name: input.name, email: input.email, passwordHash, role: 'USER' },
          });
          const verifyLink = await createLink(tx, user.id, 'EMAIL_VERIFICATION');
          await enqueueEmail(tx, 'welcome', welcomeEmail(user, env.APP_URL, verifyLink));
          return toPublicUser(user);
        });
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

      return db.$transaction(async (tx) => {
        await enqueueEmail(
          tx,
          'login_alert',
          loginAlertEmail(
            user,
            { ...meta, when: new Date(), method: 'email and password' },
            env.APP_URL,
          ),
        );
        return issueSession(user, tx);
      });
    },

    async google(credential: string, meta: ClientMeta = {}) {
      const profile = await verifiedGoogleProfile(credential);
      return db.$transaction(async (tx) => {
        const { user, isNew } = await googleAccount(tx, profile, new Date());
        if (!isNew) {
          await enqueueEmail(
            tx,
            'login_alert',
            loginAlertEmail(user, { ...meta, when: new Date(), method: 'Google' }, env.APP_URL),
          );
        }
        return issueSession(user, tx);
      });
    },

    /** Connects Google to the signed-in account (the path for addresses Google isn't authoritative for). */
    async linkGoogle(userId: string, credential: string): Promise<PublicUser> {
      const profile = await verifiedGoogleProfile(credential);
      return db.$transaction(async (tx) => {
        const owner = await tx.user.findUnique({ where: { googleId: profile.sub } });
        if (owner && owner.id !== userId) {
          throw AppError.conflict(
            'GOOGLE_ACCOUNT_IN_USE',
            'That Google account is already connected to another Eventra account.',
          );
        }
        const user = await tx.user.update({
          where: { id: userId },
          data: { googleId: profile.sub },
        });
        if (!owner)
          await enqueueEmail(tx, 'google_linked', googleLinkedEmail(user, env.APP_URL, false));
        return toPublicUser(user);
      });
    },

    async logout(sessionId: string) {
      await db.session.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    async me(id: string): Promise<PublicUser> {
      const user = await db.user.findUnique({ where: { id } });
      if (!user) throw AppError.unauthorized();
      return toPublicUser(user);
    },

    async verifyEmail(token: string) {
      const now = new Date();
      await db.$transaction(async (tx) => {
        const row = await claimLink(tx, token, 'EMAIL_VERIFICATION', now);
        if (!row) throw AppError.badRequest('INVALID_VERIFICATION_TOKEN', INVALID_VERIFY);
        await tx.user.updateMany({
          where: { id: row.userId, emailVerifiedAt: null },
          data: { emailVerifiedAt: now },
        });
      });
    },

    async resendVerification(userId: string) {
      await db.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user || user.emailVerifiedAt) return;
        const link = await createLink(tx, user.id, 'EMAIL_VERIFICATION');
        await enqueueEmail(tx, 'verify_email', verificationEmail(user, link));
      });
    },

    /** Always resolves the same way so callers can't learn which emails have accounts. */
    async forgotPassword(email: string) {
      await db.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { email } });
        if (!user) return;
        const link = await createLink(tx, user.id, 'PASSWORD_RESET');
        await enqueueEmail(
          tx,
          'password_reset',
          passwordResetEmail(user, link, TTL_MINUTES.PASSWORD_RESET),
        );
      });
    },

    /** Token claim, password write, session revocation and the confirmation email commit together or not at all. */
    async resetPassword(token: string, password: string) {
      const passwordHash = await hashPassword(password);
      const now = new Date();
      await db.$transaction(async (tx) => {
        const row = await claimLink(tx, token, 'PASSWORD_RESET', now);
        if (!row) throw AppError.badRequest('INVALID_RESET_TOKEN', INVALID_RESET);
        await revokeCredentials(tx, row.userId, now);
        const current = await tx.user.findUniqueOrThrow({ where: { id: row.userId } });
        // Following an emailed link proves the mailbox, so it also verifies the address.
        const user = await tx.user.update({
          where: { id: row.userId },
          data: { passwordHash, emailVerifiedAt: current.emailVerifiedAt ?? now },
        });
        await enqueueEmail(tx, 'password_changed', passwordChangedEmail(user, env.APP_URL));
      });
    },

    async changePassword(userId: string, currentPassword: string | undefined, newPassword: string) {
      const user = await db.user.findUnique({ where: { id: userId } });
      if (!user) throw AppError.unauthorized();
      if (
        user.passwordHash &&
        !(currentPassword && (await argon2.verify(user.passwordHash, currentPassword)))
      ) {
        throw AppError.badRequest('INVALID_CREDENTIALS', 'Your current password is incorrect.');
      }
      const passwordHash = await hashPassword(newPassword);
      return db.$transaction(async (tx) => {
        await revokeCredentials(tx, user.id, new Date());
        const updated = await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
        await enqueueEmail(tx, 'password_changed', passwordChangedEmail(updated, env.APP_URL));
        return issueSession(updated, tx);
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
