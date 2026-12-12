import argon2 from 'argon2';
import { Prisma, type User } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { RegisterInput } from './schemas.js';

export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

export function toPublicUser(u: User): PublicUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

export function createAuthService(db: Db) {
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
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
