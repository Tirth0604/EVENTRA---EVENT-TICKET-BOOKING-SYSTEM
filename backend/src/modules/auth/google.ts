import { OAuth2Client } from 'google-auth-library';
import { AppError } from '../../errors/AppError.js';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export type VerifyGoogleToken = (credential: string) => Promise<GoogleProfile>;

/** Verifies a Google Identity Services ID token (signature, issuer, expiry, audience = our client ID). */
export function googleVerifier(clientId: string): VerifyGoogleToken {
  const client = new OAuth2Client(clientId);
  return async (idToken) => {
    const fail = () => AppError.unauthorized('Google sign-in failed. Please try again.');
    const ticket = await client.verifyIdToken({ idToken, audience: clientId }).catch(() => {
      throw fail();
    });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email) throw fail();
    return { sub: p.sub, email: p.email.toLowerCase(), emailVerified: p.email_verified === true, name: p.name || p.email.split('@')[0]! };
  };
}
