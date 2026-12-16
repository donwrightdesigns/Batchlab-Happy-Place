/**
 * Cost-weighted sliding-window rate limiter.
 *
 * In-memory, so the budget is per server instance: on a multi-instance
 * deployment the effective ceiling is (limit x instances). That is still a
 * hard bound on runaway spend from a single credential, which is the point.
 * Swap the store for Firestore or Redis if you need an exact global budget.
 */

interface Hit {
  at: number;
  cost: number;
}

const buckets = new Map<string, Hit[]>();
let lastSweep = 0;

export interface RateLimitRule {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Total cost permitted inside one window. */
  maxCost: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Generation is billable and slow; text helpers are cheap. */
export const RATE_LIMITS = {
  /**
   * Sized for this app's actual workload, not a generic API.
   *
   * A batch of 50 images at concurrency 3 is an ordinary session here, so a
   * budget that allowed only ten generations a minute turned the limiter into
   * an outage for the primary use case. The ceiling exists to bound runaway
   * spend - a loop, a stuck retry, a stolen token - not to pace normal work,
   * so it sits far above what a human batch produces and well below what an
   * abusive client would.
   */
  generation: { windowMs: 60_000, maxCost: 600 } satisfies RateLimitRule,
  text: { windowMs: 60_000, maxCost: 120 } satisfies RateLimitRule,
  polling: { windowMs: 60_000, maxCost: 600 } satisfies RateLimitRule
};

function sweep(now: number) {
  // Drop fully-expired buckets occasionally so idle users don't accumulate.
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  const cutoff = now - 10 * 60_000;
  for (const [key, hits] of buckets) {
    if (hits.length === 0 || hits[hits.length - 1].at < cutoff) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(
  key: string,
  rule: RateLimitRule,
  cost = 1
): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const windowStart = now - rule.windowMs;
  const hits = (buckets.get(key) || []).filter((h) => h.at > windowStart);

  const used = hits.reduce((sum, h) => sum + h.cost, 0);

  if (used + cost > rule.maxCost) {
    const oldest = hits[0]?.at ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + rule.windowMs - now) / 1000)
    );
    buckets.set(key, hits);
    return { allowed: false, remaining: Math.max(0, rule.maxCost - used), retryAfterSeconds };
  }

  hits.push({ at: now, cost });
  buckets.set(key, hits);
  return {
    allowed: true,
    remaining: Math.max(0, rule.maxCost - used - cost),
    retryAfterSeconds: 0
  };
}
