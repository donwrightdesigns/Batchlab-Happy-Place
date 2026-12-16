import { NextResponse } from 'next/server';
import { extractBearerToken, verifyFirebaseIdToken, type VerifiedUser } from './auth-server';
import { checkRateLimit, RATE_LIMITS, type RateLimitRule } from './rate-limit';

/**
 * Gate for every billable API route.
 *
 * These routes spend real money on Gemini / P-Video / SpicyAPI, so an
 * unauthenticated caller who discovers the deployment URL can bill the
 * project's keys without limit. Firestore rules never covered this surface.
 */

export type GuardTier = keyof typeof RATE_LIMITS;

export interface GuardOptions {
  /** Which budget this route draws from. */
  tier: GuardTier;
  /** How much of the budget one call consumes. */
  cost?: number;
}

export type GuardResult =
  | { ok: true; user: VerifiedUser }
  | { ok: false; response: NextResponse };

/**
 * Escape hatch for local development only. Never set this in a deployed
 * environment: it removes the only thing standing between your API keys and
 * anyone who can reach the URL.
 */
let warnedAboutOpenAccess = false;

function unauthenticatedAccessAllowed(): boolean {
  const allowed = process.env.BATCHLAB_ALLOW_UNAUTHENTICATED === 'true';
  if (allowed && !warnedAboutOpenAccess) {
    warnedAboutOpenAccess = true;
    console.warn(
      '[batchlab] BATCHLAB_ALLOW_UNAUTHENTICATED=true - /api routes are accepting ' +
        'unauthenticated calls and are rate limited by IP only. Safe while the ' +
        'deployment URL is private; unset this before sharing or publishing.'
    );
  }
  return allowed;
}

export async function requireUser(
  req: Request,
  options: GuardOptions
): Promise<GuardResult> {
  const rule: RateLimitRule = RATE_LIMITS[options.tier];
  const cost = options.cost ?? 1;

  let user: VerifiedUser | null = null;

  try {
    user = await verifyFirebaseIdToken(extractBearerToken(req));
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unable to verify credentials right now. Please retry.' },
        { status: 503 }
      )
    };
  }

  if (!user) {
    if (!unauthenticatedAccessAllowed()) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Sign in required.' },
          { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } }
        )
      };
    }
    // Dev mode: still rate limited, but x-forwarded-for is set by the client
    // and trivially rotated, so per-address buckets are not a real control.
    // Everything unauthenticated therefore shares one bucket: the limit holds
    // even when the header is spoofed.
    user = { uid: 'anon:shared' };
  }

  const limit = checkRateLimit(`${options.tier}:${user.uid}`, rule, cost);
  if (!limit.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Rate limit reached. Try again in ${limit.retryAfterSeconds}s.`
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(limit.retryAfterSeconds),
            'X-RateLimit-Remaining': String(limit.remaining)
          }
        }
      )
    };
  }

  return { ok: true, user };
}
