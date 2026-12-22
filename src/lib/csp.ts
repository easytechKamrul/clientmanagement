// Content-Security-Policy shared by next.config.ts (public pages) and proxy.ts (admin pages).
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const isDev = process.env.NODE_ENV === 'development';

/**
 * With a nonce only scripts rendered by this app may run. Public pages are static and
 * cannot carry a per-request nonce, so they fall back to 'unsafe-inline'; they show no user data.
 */
export function contentSecurityPolicy(nonce?: string) {
  const script = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'";
  return [
    "default-src 'self'",
    // apis.google.com is loaded by Firebase for the Google sign-in popup.
    `script-src 'self' ${script} https://apis.google.com${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com${isDev ? ' ws:' : ''}`,
    `frame-src https://www.youtube-nocookie.com${authDomain ? ` https://${authDomain}` : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
