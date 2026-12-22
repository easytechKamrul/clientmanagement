import { NextRequest } from 'next/server';

// Fixed-window limiter kept in memory. On serverless each instance counts on its
// own, so treat this as a first layer and add a Vercel Firewall rule for a hard limit.
const WINDOW_MS = 60_000;
const MAX_KEYS = 10_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function clientIp(request: NextRequest) {
  // Vercel sets x-real-ip itself; the forwarded header is the fallback elsewhere.
  return request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}

/** Throws RATE_LIMITED once an IP goes over `limit` requests a minute for `scope`. */
export function enforceRateLimit(request: NextRequest, scope: string, limit: number) {
  const now = Date.now();
  if (hits.size >= MAX_KEYS) {
    for (const [key, hit] of hits) if (hit.resetAt <= now) hits.delete(key);
    if (hits.size >= MAX_KEYS) hits.clear();
  }
  const key = `${scope}:${clientIp(request)}`;
  const hit = hits.get(key);
  if (!hit || hit.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  hit.count += 1;
  if (hit.count > limit) throw new Error('RATE_LIMITED');
}
