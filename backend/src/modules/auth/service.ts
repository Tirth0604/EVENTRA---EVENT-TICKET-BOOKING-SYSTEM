import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Prisma, type User } from '@prisma/client';
import type { Env } from '../../config/env.js';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { LoginInput, RegisterInput } from './schemas.js';

export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

export function toPublicUser(u: Pick<User, keyof PublicUser>): PublicUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

const INVALID_CREDENTIALS = 'Invalid email or password.';
// Verified against when the email is unknown so both paths cost one Argon2 verification.
const dummyHash = argon2.hash('timing-equaliser-password', { type: argon2.argon2id });

export function createAuthService(db: Db, env: Env) {
  return {
    async register(input: RegisterInput): Promise<PublicUser> {
      const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
      try {
        const user = await db.user.create({
          data: { name: input.name, email: input.email, passwordHash, role: 'USER' },
        });
        return toPublicUser(user);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw AppError.conflict('DUPLICATE_EMAIL', 'An account with this email already exists.');
        }
        throw e;
      }
    },

    async login(input: LoginInput): Promise<{ user: PublicUser; token: string; expiresAt: Date }> {
      const user = await db.user.findUnique({ where: { email: input.email } });
      const valid = user
        ? await argon2.verify(user.passwordHash, input.password)
        : (await argon2.verify(await dummyHash, input.password), false);
      if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);

      const token = jwt.sign({ role: user.role }, env.JWT_SECRET, {
        subject: user.id,
        algorithm: 'HS256',
        expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      });
      const { exp } = jwt.decode(token) as { exp: number };
      return { user: toPublicUser(user), token, expiresAt: new Date(exp * 1000) };
    },

    async me(id: string): Promise<PublicUser> {
      const user = await db.user.findUnique({ where: { id } });
      if (!user) throw AppError.unauthorized();
      return toPublicUser(user);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
