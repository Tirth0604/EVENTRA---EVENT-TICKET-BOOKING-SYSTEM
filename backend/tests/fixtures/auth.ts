import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { testDb } from './db.js';
import { testEnv } from './app.js';

let seq = 0;

export async function createUser(
  overrides: {
    role?: Role;
    email?: string;
    name?: string;
    password?: string;
    verified?: boolean;
  } = {},
) {
  seq += 1;
  const password = overrides.password ?? 'Str0ngPass!';
  const user = await testDb.user.create({
    data: {
      name: overrides.name ?? `User ${seq}`,
      email: overrides.email ?? `user${seq}-${Date.now()}@example.com`,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: overrides.role ?? 'USER',
      emailVerifiedAt: overrides.verified === false ? null : new Date(),
    },
  });
  return { user, password, token: await signToken(user.id, user.role) };
}

/** Issues a JWT backed by a real session row, as the API does at login. */
export async function signToken(
  sub: string,
  role: Role,
  options: { expiresIn?: number | `${number}h` } = {},
) {
  const id = randomUUID();
  const token = jwt.sign({ role }, testEnv.JWT_SECRET, {
    expiresIn: options.expiresIn ?? '1h',
    subject: sub,
    jwtid: id,
    algorithm: 'HS256',
  });
  const { exp } = jwt.decode(token) as { exp: number };
  await testDb.session.create({ data: { id, userId: sub, expiresAt: new Date(exp * 1000) } });
  return token;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
