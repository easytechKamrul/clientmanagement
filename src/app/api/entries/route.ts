import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import Entry, { ENTRY_STATUSES, type EntryStatus } from '@/models/Entry';
import { sendWhatsAppStatusNotification } from '@/lib/whatsapp';
import { isPaidInFull, today } from '@/lib/money';
import { isRecord, validString, validAmount, validDate, validMoneyItems, validAdjustments, STRING_LIMITS } from '@/lib/validate';

function failure(error: unknown) { 
  const message = error instanceof Error ? error.message : ''; 
  return NextResponse.json({ 
    message: message === 'FORBIDDEN' ? 'Access denied' : message === 'UNAUTHORIZED' ? 'Authentication required' : 'Request failed' 
  }, { status: message === 'FORBIDDEN' ? 403 : message === 'UNAUTHORIZED' ? 401 : 500 }); 
}

export async function GET(request: NextRequest) {
  try { 
    await requireAdmin(request); 
    await connectDB(); 
    return NextResponse.json(await Entry.find().sort({ activityAt: -1, date: -1, createdAt: -1 }).lean()); 
  }
  catch (error) { 
    return failure(error); 
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body: unknown = await request.json();
    if (!isRecord(body)) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
    const invalid = () => NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
    const client = validString(body.client, STRING_LIMITS.client);
    if (!client) return NextResponse.json({ message: 'Client name is required' }, { status: 400 });
    if (body.status !== undefined && !ENTRY_STATUSES.includes(body.status as EntryStatus)) return NextResponse.json({ message: 'Invalid entry status' }, { status: 400 });
    const service = body.service === undefined ? 'Not set' : validString(body.service, STRING_LIMITS.service);
    const reference = body.reference === undefined ? '' : validString(body.reference, STRING_LIMITS.reference);
    const email = body.email === undefined ? '' : validString(body.email, STRING_LIMITS.email);
    const phone = body.phone === undefined ? '' : validString(body.phone, STRING_LIMITS.phone);
    const notes = body.notes === undefined ? '' : validString(body.notes, STRING_LIMITS.notes);
    const date = body.date === undefined ? today() : validDate(body.date);
    const deal = body.deal === undefined ? 0 : validAmount(body.deal);
    const advance = body.advance === undefined ? 0 : validAmount(body.advance);
    const commission = body.commission === undefined ? 0 : validAmount(body.commission);
    const payments = body.payments === undefined ? [] : validMoneyItems(body.payments);
    const refunds = body.refunds === undefined ? [] : validMoneyItems(body.refunds);
    const dealAdjustments = body.dealAdjustments === undefined ? [] : validAdjustments(body.dealAdjustments);
    const startedDate = body.startedDate === undefined || body.startedDate === '' ? undefined : validDate(body.startedDate);
    const commissionDate = body.commissionDate === undefined || body.commissionDate === '' ? undefined : validDate(body.commissionDate);
    const advanceDate = body.advanceDate === undefined || body.advanceDate === '' ? undefined : validDate(body.advanceDate);
    if (service === null || reference === null || email === null || phone === null || notes === null || !date ||
        deal === null || advance === null || commission === null || !payments || !refunds || !dealAdjustments ||
        startedDate === null || commissionDate === null || advanceDate === null) return invalid();

    await connectDB();
    const requestedStatus = (body.status as EntryStatus) || 'Progress';
    const status = isPaidInFull({ deal, advance, payments }) ? 'Complete' : requestedStatus;

    const entry = await Entry.create({
      date,
      client,
      service: service || 'Not set',
      status,
      deal,
      advance,
      payments,
      refunds,
      commission,
      reference,
      email,
      phone,
      notes,
      startedDate: startedDate ?? (status === 'Progress' ? today()
        : ['Due Later', 'Complete'].includes(status) ? date
        : undefined),
      commissionDate: commission > 0 ? (commissionDate ?? today()) : undefined,
      commissionPaid: commission > 0 ? body.commissionPaid === true : undefined,
      advanceDate: advance > 0 ? (advanceDate ?? today()) : undefined,
      dealAdjustments
    });

    await sendWhatsAppStatusNotification(entry);
    return NextResponse.json(entry.toObject(), { status: 201 });
  } catch (error) { 
    return failure(error); 
  }
}
