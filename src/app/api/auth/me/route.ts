import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { failure } from '@/lib/api-response';

export async function GET(request: NextRequest) {
  try { return NextResponse.json(await requireAdmin(request)); }
  catch (error) { return failure(error); }
}
