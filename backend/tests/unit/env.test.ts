import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const base = { DATABASE_URL: 'postgresql://u@localhost:5432/db', JWT_SECRET: 'x'.repeat(40) };

describe('environment validation', () => {
  it('applies safe defaults', () => {
    const env = loadEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      JWT_EXPIRES_IN: '2h',
      COOKIE_SECURE: false,
    });
  });

  it('parses booleans and numbers', () => {
    expect(loadEnv({ ...base, COOKIE_SECURE: 'true', PORT: '8080' })).toMatchObject({
      COOKIE_SECURE: true,
      PORT: 8080,
    });
  });

  it('fails fast with a readable message on weak or missing secrets', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ JWT_SECRET: 'x'.repeat(40) })).toThrow(/DATABASE_URL/);
  });
});

describe('production configuration', () => {
  const prod = {
    ...base,
    NODE_ENV: 'production',
    APP_URL: 'https://tickets.example.com',
    CORS_ORIGINS: 'https://tickets.example.com',
    COOKIE_SECURE: 'true',
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_USER: 'bookings@example.com',
    SMTP_PASS: 'app-password',
    MAIL_FROM: 'Eventra <bookings@example.com>',
  };

  it('accepts a complete production configuration', () => {
    expect(loadEnv(prod)).toMatchObject({ NODE_ENV: 'production', COOKIE_SECURE: true });
  });

  it.each([
    ['SMTP_HOST', { SMTP_HOST: undefined }],
    ['SMTP_USER', { SMTP_USER: undefined }],
    ['SMTP_PASS', { SMTP_PASS: undefined }],
    ['MAIL_FROM', { MAIL_FROM: undefined }],
    ['APP_URL', { APP_URL: 'http://tickets.example.com' }],
    ['APP_URL', { APP_URL: undefined }],
    ['CORS_ORIGINS', { CORS_ORIGINS: 'http://localhost:5173' }],
    ['COOKIE_SECURE', { COOKIE_SECURE: 'false' }],
  ])('refuses to start without a production-safe %s', (key, patch) => {
    expect(() => loadEnv({ ...prod, ...patch })).toThrow(new RegExp(key));
  });
});

describe('local preview of a production build', () => {
  const preview = {
    ...base,
    NODE_ENV: 'production',
    LOCAL_PREVIEW: 'true',
    APP_URL: 'http://localhost:8080',
    CORS_ORIGINS: 'http://localhost:8080',
  };

  it('allows plain http and no SMTP when every address is localhost', () => {
    expect(loadEnv(preview)).toMatchObject({ NODE_ENV: 'production', LOCAL_PREVIEW: true, COOKIE_SECURE: false });
  });

  it('is refused when the app is reachable on a real host', () => {
    expect(() => loadEnv({ ...preview, APP_URL: 'http://tickets.example.com' })).toThrow(/LOCAL_PREVIEW/);
    expect(() => loadEnv({ ...preview, CORS_ORIGINS: 'http://localhost:8080,http://tickets.example.com' })).toThrow(/LOCAL_PREVIEW/);
  });

  it('is off unless set, so production checks still apply by default', () => {
    const { LOCAL_PREVIEW: _ignored, ...rest } = preview;
    expect(() => loadEnv(rest)).toThrow(/Invalid production configuration/);
  });
});
