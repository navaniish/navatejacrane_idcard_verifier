type Bucket = {
  count: number;
  resetAt: number;
};

const globalForRate = globalThis as unknown as { __navatejaRateBuckets?: Map<string, Bucket> };

function getBuckets(): Map<string, Bucket> {
  if (!globalForRate.__navatejaRateBuckets) {
    globalForRate.__navatejaRateBuckets = new Map<string, Bucket>();
  }
  return globalForRate.__navatejaRateBuckets;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const buckets = getBuckets();
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    // Opportunistic cleanup so memory stays bounded
    if (buckets.size > 5000) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  current.count += 1;
  const allowed = current.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - current.count),
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

export function resetRateLimitsForTests(): void {
  getBuckets().clear();
}
