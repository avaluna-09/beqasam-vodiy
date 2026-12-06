import "server-only";

/**
 * Simple in-memory rate limiter for checkout (per IP).
 * Suitable for a single-instance boutique deployment; for multi-instance
 * production use a shared store (e.g. Upstash/Redis).
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 10;

export function checkRateLimitWithLimit(
  key: string,
  maxRequests = MAX_REQUESTS,
  windowMs = WINDOW_MS
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  bucket.count += 1;
  if (bucket.count > maxRequests) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/** Backwards-compatible checkout limiter: 10 requests / 10 minutes. */
export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  return checkRateLimitWithLimit(key, MAX_REQUESTS, WINDOW_MS);
}

// occasional cleanup so the map does not grow unbounded
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (now > bucket.resetAt) buckets.delete(key);
  }
}, WINDOW_MS).unref?.();