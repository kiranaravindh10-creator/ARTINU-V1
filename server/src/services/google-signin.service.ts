import { createPublicKey, type KeyObject } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '@/config/env';
import { unauthorized } from '@/utils/errors';
import { logger } from '@/utils/logger';

/**
 * "Continue with Google" on the sign-in page.
 *
 * The page uses Google's own button (Google Identity Services). When someone
 * picks their Google account, Google hands the page a signed ID token, and the
 * page sends it here. This file checks that token the way Google documents:
 * signed by one of Google's published keys, issued by Google, meant for
 * ARTINU's client ID, not expired, and for an email address Google has
 * verified. Only then is the email trusted.
 *
 * No client secret is involved - the ID token flow needs only the client ID,
 * which is public by design (it is in the page). It is set on the API as
 * GOOGLE_CLIENT_ID; until it is, the button stays hidden.
 */

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'] as [string, ...string[]];

interface GoogleJwk {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

let keys = new Map<string, KeyObject>();
let keysUntil = 0;
let loading: Promise<void> | null = null;

/** Google's signing keys, kept for as long as Google's own cache header says. */
async function loadKeys(force = false): Promise<void> {
  if (!force && keys.size && Date.now() < keysUntil) return;
  if (loading) return loading;
  loading = (async () => {
    const response = await fetch(CERTS_URL, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Google keys responded ${response.status}`);
    const body = (await response.json()) as { keys?: GoogleJwk[] };
    const next = new Map<string, KeyObject>();
    for (const key of body.keys ?? []) {
      if (key.kty !== 'RSA' || !key.kid) continue;
      next.set(key.kid, createPublicKey({ key: { kty: 'RSA', n: key.n, e: key.e }, format: 'jwk' }));
    }
    const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 3600);
    keys = next;
    keysUntil = Date.now() + Math.max(300, maxAge) * 1000;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export function googleClientId(): string | null {
  return env.GOOGLE_CLIENT_ID?.trim() || null;
}

export interface GoogleIdentity {
  email: string;
  name: string | null;
  picture: string | null;
  subject: string;
}

/** The verified identity in a Google ID token, or an error the person can read. */
export async function verifyGoogleIdToken(credential: string): Promise<GoogleIdentity> {
  const clientId = googleClientId();
  if (!clientId) throw unauthorized('Google sign-in is not switched on yet.');

  const decoded = jwt.decode(credential, { complete: true });
  const kid = decoded && typeof decoded === 'object' ? decoded.header.kid : undefined;
  if (!kid) throw unauthorized('That Google sign-in did not work. Please try again.');

  try {
    await loadKeys();
    if (!keys.has(kid)) await loadKeys(true); // Google rotates its keys
  } catch (error) {
    logger.warn('Could not load Google sign-in keys', error);
    throw unauthorized('Google sign-in is unavailable right now. Please use your email and password.');
  }
  const key = keys.get(kid);
  if (!key) throw unauthorized('That Google sign-in did not work. Please try again.');

  let claims: jwt.JwtPayload;
  try {
    claims = jwt.verify(credential, key, {
      algorithms: ['RS256'],
      audience: clientId,
      issuer: ISSUERS,
      clockTolerance: 60,
    }) as jwt.JwtPayload;
  } catch {
    throw unauthorized('That Google sign-in has expired or is not valid. Please try again.');
  }

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  if (!email || !verified) {
    throw unauthorized('Google has not verified the email on that account, so it cannot be used to sign in.');
  }
  return {
    email,
    name: typeof claims.name === 'string' ? claims.name : null,
    picture: typeof claims.picture === 'string' ? claims.picture : null,
    subject: String(claims.sub ?? ''),
  };
}
