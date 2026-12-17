import { NextResponse } from 'next/server';
import { extractBearerToken, verifyFirebaseIdToken, type VerifiedUser } from './auth-server';
import { checkRateLimit, RATE_LIMITS, type RateLimitRule } from './rate-limit';
import { checkAllowlist, parseAllowedEmails } from './allowlist';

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
        'unauthenticated calls, which share one rate-limit bucket and skip the ' +
        'account allowlist. Safe while the deployment URL is private; unset ' +
        'this before sharing or publishing.'
    );
  }
  return allowed;
}

/**
 * Optional allowlist of the accounts permitted to spend this project's API
 * keys, as a comma-separated BATCHLAB_ALLOWED_EMAILS. The matching itself
 * lives in ./allowlist so it can be tested directly; this wrapper only reads
 * the environment and turns a refusal into a response.
 */
let warnedAboutOpenAllowlist = false;

/** Returns a 403 response when this user is not on the allowlist, else null. */
function allowlistDenial(user: VerifiedUser): NextResponse | null {
  const allowed = parseAllowedEmails(process.env.BATCHLAB_ALLOWED_EMAILS);
  const verdict = checkAllowlist(user, allowed);

  if (verdict.allowed) {
    if (verdict.reason === 'no-allowlist-configured' && !warnedAboutOpenAllowlist) {
      warnedAboutOpenAllowlist = true;
      console.warn(
        '[batchlab] BATCHLAB_ALLOWED_EMAILS is unset - any account that can ' +
          'sign in to this Firebase project may spend its API keys. Set it to ' +
          'a comma-separated list of the addresses you want to admit.'
      );
    }
    return null;
  }

  // One message for every rejection: which condition failed is not the
  // caller's business, and saying so would confirm whether an address is on
  // the list. The reason is logged instead, where the operator can see it.
  console.warn(`[batchlab] Rejected account ${user.uid}: ${verdict.reason}`);
  return NextResponse.json(
    { error: 'This account is not permitted to use this deployment.' },
    { status: 403 }
  );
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
    user = { uid: 'anon:shared', emailVerified: false };
  } else {
    const denial = allowlistDenial(user);
    if (denial) return { ok: false, response: denial };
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
