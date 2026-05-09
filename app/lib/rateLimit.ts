// Tiny in-memory sliding-window rate limiter.
//
// Per-process. Good enough for a portfolio site where the worst case is one
// person hammering the demos. If this site ever needs distributed limits
// (multi-region, autoscale), swap the buckets Map for Vercel KV / Upstash.
//
// Each bucket counts requests inside a window. Once `count > limit`, the
// bucket is "tripped" until `resetAt` passes, at which point the next
// request opens a fresh window.

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// Clean up entries that have been expired for >5 minutes so the Map doesn't
// grow unbounded. Cheap O(n) sweep on each call — n is small in practice.
function sweep(now: number) {
  if (buckets.size < 256) return;
  for (const [k, b] of buckets) {
    if (b.resetAt + 5 * 60_000 < now) buckets.delete(k);
  }
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt < now) {
    const fresh: Bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, fresh);
    return { ok: true, remaining: limit - 1, resetAt: fresh.resetAt, retryAfterSeconds: 0 };
  }
  existing.count += 1;
  if (existing.count > limit) {
    return {
      ok: false,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return {
    ok: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: 0,
  };
}

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip");
  if (real) return real;
  return "anon";
}

export function rateLimitResponse(rl: RateLimitResult): Response {
  return new Response(
    JSON.stringify({
      error: "rate_limited",
      message: "Calma aí — você atingiu o limite dessa demo. Tente de novo em alguns minutos.",
      retryAfterSeconds: rl.retryAfterSeconds,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(rl.retryAfterSeconds),
      },
    },
  );
}
