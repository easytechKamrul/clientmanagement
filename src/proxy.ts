import { NextRequest, NextResponse } from 'next/server';
import { contentSecurityPolicy } from '@/lib/csp';

/** Strict, per-request nonce CSP for the admin area. Access control itself lives in requireAdmin(). */
export function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  // Next.js reads the nonce from this request header and adds it to its own scripts.
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

// Keep in step with the public-page pattern in next.config.ts.
export const config = {
  matcher: ['/admin/:path*', '/dashboard/:path*', '/ledger/:path*', '/notifications/:path*', '/login'],
};
