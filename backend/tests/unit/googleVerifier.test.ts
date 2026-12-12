import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { describe, expect, it } from 'vitest';
import { googleVerifier } from '../../src/modules/auth/google.js';

// Exercises the real google-auth-library checks (signature, aud, iss, exp) with a local key
// standing in for Google's published signing certificates.
const CLIENT_ID = 'eventra-test.apps.googleusercontent.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const client = new OAuth2Client(CLIENT_ID);
client.getFederatedSignonCertsAsync = async () => ({
  certs: { k1: publicKey.export({ type: 'spki', format: 'pem' }).toString() },
  format: 'PEM' as Awaited<ReturnType<OAuth2Client['getFederatedSignonCertsAsync']>>['format'],
});
const verify = googleVerifier(CLIENT_ID, client);

function idToken(claims: Record<string, unknown> = {}, opts: jwt.SignOptions = {}) {
  return jwt.sign(
    { email: 'Nisha@Gmail.com', email_verified: true, name: 'Nisha Iyer', ...claims },
    privateKey,
    {
      algorithm: 'RS256',
      keyid: 'k1',
      issuer: 'https://accounts.google.com',
      audience: CLIENT_ID,
      subject: 'g-1',
      expiresIn: '5m',
      ...opts,
    },
  );
}

describe('googleVerifier (real library, local signing key)', () => {
  it('accepts a valid token and normalises the profile', async () => {
    expect(await verify(idToken())).toEqual({
      sub: 'g-1',
      email: 'nisha@gmail.com',
      emailVerified: true,
      name: 'Nisha Iyer',
      hostedDomain: undefined,
    });
  });

  it('passes through the Workspace hosted domain (hd)', async () => {
    expect((await verify(idToken({ email: 'a@acme.in', hd: 'acme.in' }))).hostedDomain).toBe(
      'acme.in',
    );
  });

  it.each([
    // google-auth-library allows 5 minutes of clock skew, so expire well beyond it.
    ['an expired token', () => idToken({}, { expiresIn: -600 })],
    [
      'a token issued for another app (wrong audience)',
      () => idToken({}, { audience: 'someone-else.apps.googleusercontent.com' }),
    ],
    ['a token from another issuer', () => idToken({}, { issuer: 'https://evil.example.com' })],
    [
      'a token signed with another key',
      () =>
        jwt.sign(
          { email: 'x@gmail.com' },
          generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey,
          {
            algorithm: 'RS256',
            keyid: 'k1',
            audience: CLIENT_ID,
            issuer: 'accounts.google.com',
            subject: 'g-2',
            expiresIn: '5m',
          },
        ),
    ],
    ['garbage', () => 'not-a-jwt'],
  ])('rejects %s with 401', async (_label, make) => {
    await expect(verify(make())).rejects.toMatchObject({ status: 401 });
  });
});
