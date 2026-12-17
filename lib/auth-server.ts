import { createVerify } from 'crypto';
import firebaseConfig from '@/firebase-applet-config.json';

/**
 * Server-side Firebase ID token verification.
 *
 * Deliberately dependency-free: firebase-admin pulls in a very large tree and
 * needs a service-account credential, neither of which this applet has. A
 * Firebase ID token is a plain RS256 JWT signed by Google, so we verify it
 * against Google's published x509 certificates using Node's crypto module.
 */

const PROJECT_ID = firebaseConfig.projectId;
const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;
const CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(CERT_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google signing certificates (HTTP ${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;

  // Respect Google's cache header so we refresh on their rotation schedule.
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAge = Number(/max-age=(\d+)/.exec(cacheControl)?.[1] || 3600);
  certCache = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAge) * 1000
  };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded + '='.repeat((4 - (padded.length % 4)) % 4), 'base64');
}

/**
 * Returns the verified user, or null when the token is missing/invalid.
 * Never throws for an untrusted token — only for infrastructure failures.
 */
export async function verifyFirebaseIdToken(
  idToken: string | null | undefined
): Promise<VerifiedUser | null> {
  if (!idToken || typeof idToken !== 'string') return null;

  const segments = idToken.split('.');
  if (segments.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = segments;

  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  };
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;

  // Claim checks before the (more expensive) signature check.
  const nowSeconds = Math.floor(Date.now() / 1000);
  const skew = 60; // tolerate minor clock drift between Google and this host
  if (payload.aud !== PROJECT_ID) return null;
  if (payload.iss !== ISSUER) return null;
  if (!payload.sub || typeof payload.sub !== 'string') return null;
  if (typeof payload.exp !== 'number' || payload.exp + skew < nowSeconds) return null;
  if (typeof payload.iat !== 'number' || payload.iat - skew > nowSeconds) return null;

  let certs: Record<string, string>;
  try {
    certs = await getGoogleCerts();
  } catch (err) {
    // An infrastructure failure must not read as a valid token.
    console.error('Unable to load Google signing certificates:', err);
    throw err;
  }

  const cert = certs[header.kid];
  if (!cert) return null;

  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const valid = verifier.verify(cert, base64UrlDecode(signatureB64));
  if (!valid) return null;

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}
