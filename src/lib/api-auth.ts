import { NextRequest } from 'next/server';
import { allowedAdminEmail, verifyIdToken } from './firebase-admin';
import { enforceRateLimit } from './rate-limit';

export async function requireAdmin(request: NextRequest) {
  enforceRateLimit(request, 'api', 240);
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new Error('UNAUTHORIZED');
  try {
    const decoded = await verifyIdToken(token);
    const email = decoded.email?.trim().toLowerCase();
    if (!email || !decoded.email_verified || !allowedAdminEmail(email)) throw new Error('FORBIDDEN');
    return { userId: email };
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') throw error;
    throw new Error('UNAUTHORIZED');
  }
}
