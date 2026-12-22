import { NextRequest, NextResponse } from 'next/server';
import { allowedAdminEmail, verifyIdToken } from '@/lib/firebase-admin';
import { fail, failure, readJson } from '@/lib/api-response';
import { enforceRateLimit } from '@/lib/rate-limit';
import { isRecord } from '@/lib/validate';

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'login', 20);
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.idToken !== 'string' || !body.idToken) return fail(400, 'Firebase ID token is required');
    const decoded = await verifyIdToken(body.idToken).catch(() => null);
    if (!decoded) return fail(401, 'Invalid Firebase ID token');
    const email = decoded.email?.trim().toLowerCase();
    if (!decoded.email_verified || !allowedAdminEmail(email)) return fail(403, 'Access denied. This email is not an authorised admin.');
    return NextResponse.json({ userId: email });
  } catch (error) { return failure(error); }
}
