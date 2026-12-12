import request from 'supertest';
import argon2 from 'argon2';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { testDb } from '../fixtures/db.js';

const app = buildTestApp();
const valid = { name: 'Asha Rao', email: 'asha@example.com', password: 'Str0ngPass!' };

describe('POST /api/auth/register', () => {
  it('creates a USER account and returns it without the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'USER',
    });
    expect(res.body.data.user.id).toEqual(expect.any(String));
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('argon2');
  });

  it('stores an Argon2id hash, never the plain password', async () => {
    await request(app).post('/api/auth/register').send(valid).expect(201);
    const user = await testDb.user.findUniqueOrThrow({ where: { email: 'asha@example.com' } });
    expect(user.passwordHash).not.toBe(valid.password);
    if (!user.passwordHash) throw new Error('expected a password hash');
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(await argon2.verify(user.passwordHash, valid.password)).toBe(true);
  });

  it('normalises the email (trim + lower-case)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, email: '  Asha@Example.COM ' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('asha@example.com');
  });

  it('rejects duplicate emails case-insensitively with 409 DUPLICATE_EMAIL', async () => {
    await request(app).post('/api/auth/register').send(valid).expect(201);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'DUPLICATE_EMAIL', message: expect.any(String) },
    });
  });

  it.each([
    ['missing name', { email: valid.email, password: valid.password }],
    ['empty name', { ...valid, name: '   ' }],
    ['invalid email', { ...valid, email: 'not-an-email' }],
    ['missing password', { name: valid.name, email: valid.email }],
    ['short password', { ...valid, password: 'Ab1!' }],
    ['password without digits', { ...valid, password: 'OnlyLetters!' }],
    ['password without letters', { ...valid, password: '12345678!' }],
    ['non-string name', { ...valid, name: 42 }],
  ])('rejects %s with 400 VALIDATION_ERROR', async (_label, body) => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await testDb.user.count()).toBe(0);
  });

  it('refuses client-assigned roles (no self-promotion to ADMIN)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, role: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await testDb.user.count()).toBe(0);
  });

  it('rejects unexpected fields (mass assignment)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, passwordHash: 'x' });
    expect(res.status).toBe(400);
  });
});
