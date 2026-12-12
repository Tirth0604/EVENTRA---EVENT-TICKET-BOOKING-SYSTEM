import { OAuth2Client } from 'google-auth-library';
import { AppError } from '../../errors/AppError.js';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  /** Google Workspace domain (the `hd` claim), when the account belongs to one. */
  hostedDomain?: string;
}

export type VerifyGoogleToken = (credential: string) => Promise<GoogleProfile>;

/**
 * Google is authoritative for an address only when it is a Gmail address or belongs to a
 * Workspace domain (hd). For other addresses `email_verified` means "was verified once",
 * not "this person controls the mailbox today".
 * https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
 */
export const googleIsAuthoritative = (p: GoogleProfile) =>
  p.emailVerified && (Boolean(p.hostedDomain) || /@(gmail|googlemail)\.com$/.test(p.email));

/** Verifies a Google Identity Services ID token (signature, issuer, expiry, audience = our client ID). */
export function googleVerifier(
  clientId: string,
  client = new OAuth2Client(clientId),
): VerifyGoogleToken {
  return async (idToken) => {
    const fail = () => AppError.unauthorized('Google sign-in failed. Please try again.');
    const ticket = await client.verifyIdToken({ idToken, audience: clientId }).catch(() => {
      throw fail();
    });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email) throw fail();
    return {
      sub: p.sub,
      email: p.email.toLowerCase(),
      emailVerified: p.email_verified === true,
      name: p.name || p.email.split('@')[0]!,
      hostedDomain: p.hd,
    };
  };
}
