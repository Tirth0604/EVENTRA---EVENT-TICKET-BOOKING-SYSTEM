import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const base = { DATABASE_URL: 'postgresql://u@localhost:5432/db', JWT_SECRET: 'x'.repeat(40) };

describe('environment validation', () => {
  it('applies safe defaults', () => {
    const env = loadEnv(base);
    expect(env).toMatchObject({ NODE_ENV: 'development', PORT: 4000, JWT_EXPIRES_IN: '2h', COOKIE_SECURE: false });
  });

  it('parses booleans and numbers', () => {
    expect(loadEnv({ ...base, COOKIE_SECURE: 'true', PORT: '8080' })).toMatchObject({ COOKIE_SECURE: true, PORT: 8080 });
  });

  it('fails fast with a readable message on weak or missing secrets', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ JWT_SECRET: 'x'.repeat(40) })).toThrow(/DATABASE_URL/);
  });
});
