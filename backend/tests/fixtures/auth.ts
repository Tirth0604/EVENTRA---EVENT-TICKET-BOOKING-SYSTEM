import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { testDb } from './db.js';
import { testEnv } from './app.js';

let seq = 0;

export async function createUser(overrides: { role?: Role; email?: string; name?: string; password?: string } = {}) {
  seq += 1;
  const password = overrides.password ?? 'Str0ngPass!';
  const user = await testDb.user.create({
    data: {
      name: overrides.name ?? `User ${seq}`,
      email: overrides.email ?? `user${seq}-${Date.now()}@example.com`,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: overrides.role ?? 'USER',
    },
  });
  return { user, password, token: signToken(user.id, user.role) };
}

export function signToken(sub: string, role: Role, options: jwt.SignOptions = { expiresIn: '1h' }) {
  return jwt.sign({ role }, testEnv.JWT_SECRET, { ...options, subject: sub, algorithm: 'HS256' });
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
