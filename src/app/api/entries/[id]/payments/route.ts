import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import { fail, failure, readJson } from '@/lib/api-response';
import { changeEntry } from '@/lib/entry-store';
import type { EntryStatus } from '@/models/Entry';
import { sendWhatsAppNotification, sendWhatsAppStatusNotification } from '@/lib/whatsapp';
import { isPaidInFull, today } from '@/lib/money';
import { isRecord, validAmount, validDate } from '@/lib/validate';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(request);
    const body = await readJson(request);
    if (!isRecord(body)) return fail(400, 'Invalid payment data');
    const value = validAmount(body.amount);
    if (value === null || value <= 0) return fail(400, 'Enter a payment amount greater than zero');
    const paymentDate = body.date === undefined || body.date === '' ? today() : validDate(body.date);
    if (!paymentDate) return fail(400, 'Invalid payment date');

    await connectDB();
    const { id } = await context.params;
    let oldStatus: EntryStatus | undefined;
    const entry = await changeEntry(id, (current) => {
      if (current.status === 'Cancelled') return fail(400, 'Cannot add payment to a cancelled entry');
      oldStatus = current.status;
      current.payments.push({ date: paymentDate, amount: value });
      current.updateHistory.push({ date: paymentDate, description: `Payment recorded: £${value}`, by: admin.userId });
      if (isPaidInFull(current) && current.status !== 'Complete') {
        current.status = 'Complete';
        if (!current.startedDate) current.startedDate = today();
        current.updateHistory.push({ date: today(), description: `Status: ${oldStatus} -> Complete`, by: admin.userId });
      }
    });
    if (!entry) return fail(404, 'Entry not found');
    if (entry instanceof NextResponse) return entry;

    await sendWhatsAppNotification(entry, 'payment_received', value);
    if (oldStatus !== entry.status) await sendWhatsAppStatusNotification(entry);
    return NextResponse.json(entry.toObject());
  } catch (error) { return failure(error); }
}
