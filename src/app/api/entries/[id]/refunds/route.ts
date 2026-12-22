import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import { fail, failure, readJson } from '@/lib/api-response';
import { changeEntry } from '@/lib/entry-store';
import { sendWhatsAppNotification } from '@/lib/whatsapp';
import { today, received, refunded } from '@/lib/money';
import { isRecord, validAmount, validDate } from '@/lib/validate';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(request);
    const body = await readJson(request);
    if (!isRecord(body)) return fail(400, 'Invalid refund data');
    const value = validAmount(body.amount);
    if (value === null || value <= 0) return fail(400, 'Enter a refund amount greater than zero');
    const refundDate = body.date === undefined || body.date === '' ? today() : validDate(body.date);
    if (!refundDate) return fail(400, 'Invalid refund date');

    await connectDB();
    const { id } = await context.params;
    const entry = await changeEntry(id, (current) => {
      if (refunded(current) + value > received(current)) return fail(400, 'Refund cannot exceed the amount received');
      current.refunds.push({ date: refundDate, amount: value });
      current.updateHistory.push({ date: refundDate, description: `Refund recorded: £${value}`, by: admin.userId });
    });
    if (!entry) return fail(404, 'Entry not found');
    if (entry instanceof NextResponse) return entry;

    await sendWhatsAppNotification(entry, 'refund_received', value);
    return NextResponse.json(entry.toObject());
  } catch (error) { return failure(error); }
}
