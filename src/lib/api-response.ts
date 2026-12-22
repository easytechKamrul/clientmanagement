import { NextRequest, NextResponse } from 'next/server';

const MAX_BODY_CHARS = 256_000;

const KNOWN: Record<string, [number, string]> = {
  UNAUTHORIZED: [401, 'Authentication required'],
  FORBIDDEN: [403, 'Access denied'],
  RATE_LIMITED: [429, 'Too many requests. Please wait a minute and try again.'],
  INVALID_JSON: [400, 'Invalid request data'],
  BODY_TOO_LARGE: [413, 'Request is too large'],
  CONFLICT: [409, 'This entry was changed by someone else. Close this form, open the entry again and repeat your change.'],
};

export const fail = (status: number, message: string) => NextResponse.json({ message }, { status });

/** One error-to-response mapping for every API route. Internal details stay in the server log. */
export function failure(error: unknown) {
  const err = error instanceof Error ? error : new Error('Unknown error');
  const known = KNOWN[err.message];
  if (known) {
    const response = fail(...known);
    if (known[0] === 429) response.headers.set('Retry-After', '60');
    return response;
  }
  if (err.name === 'VersionError') return fail(...KNOWN.CONFLICT);
  if (err.name === 'CastError') return fail(400, 'Invalid id');
  // Validation messages can contain client data, so only their name is logged.
  console.error('[api] request failed', err.name === 'ValidationError' ? err.name : `${err.name}: ${err.message}`);
  return fail(500, 'Request failed');
}

/** JSON body with a size cap; malformed JSON becomes a 400 instead of a 500. */
export async function readJson(request: NextRequest): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_CHARS) throw new Error('BODY_TOO_LARGE');
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) throw new Error('BODY_TOO_LARGE');
  try { return JSON.parse(raw); } catch { throw new Error('INVALID_JSON'); }
}
