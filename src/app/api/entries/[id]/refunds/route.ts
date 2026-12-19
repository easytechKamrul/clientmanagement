import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import Entry from '@/models/Entry';
import { sendWhatsAppNotification } from '@/lib/whatsapp';
import { today, received, refunded } from '@/lib/money';
import { validAmount, validDate } from '@/lib/validate';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(request);
    const { amount, date } = await request.json();
    const value = validAmount(amount);
    if (value === null || value <= 0) {
      return NextResponse.json({ message: 'Enter a refund amount greater than zero' }, { status: 400 });
    }

    await connectDB();
    const { id } = await context.params;
    const entry = await Entry.findById(id);
    if (!entry) return NextResponse.json({ message: 'Entry not found' }, { status: 404 });

    const refundDate = date === undefined || date === '' ? today() : validDate(date);
    if (!refundDate) return NextResponse.json({ message: 'Invalid refund date' }, { status: 400 });
    if (refunded(entry) + value > received(entry)) {
      return NextResponse.json({ message: 'Refund cannot exceed the amount received' }, { status: 400 });
    }
    entry.refunds.push({ date: refundDate, amount: value });
    entry.updateHistory = entry.updateHistory || [];
    entry.updateHistory.push({ date: refundDate, description: `Refund recorded: £${value}` });
    await entry.save();
    await sendWhatsAppNotification(entry, 'refund_received', value);
    return NextResponse.json(entry.toObject());
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = message === 'FORBIDDEN' ? 403 : message === 'UNAUTHORIZED' ? 401 : 500;
    const response = status === 403 ? 'Access denied' : status === 401 ? 'Authentication required' : 'Request failed';
    return NextResponse.json({ message: response }, { status });
  }
}