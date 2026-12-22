import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import Entry, { ENTRY_STATUSES } from '@/models/Entry';
import { sendWhatsAppStatusNotification } from '@/lib/whatsapp';
import { isPaidInFull, today } from '@/lib/money';
import { isRecord, validString, validAmount, validDate, validMoneyItems, STRING_LIMITS } from '@/lib/validate';

function failure(error: unknown) { const message = error instanceof Error ? error.message : ''; return NextResponse.json({ message: message === 'FORBIDDEN' ? 'Access denied' : message === 'UNAUTHORIZED' ? 'Authentication required' : 'Request failed' }, { status: message === 'FORBIDDEN' ? 403 : message === 'UNAUTHORIZED' ? 401 : 500 }); }

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(request); await connectDB(); const { id } = await context.params; const entry = await Entry.findById(id);
    if (!entry) return NextResponse.json({ message: 'Entry not found' }, { status: 404 });
    const raw: unknown = await request.json();
    if (!isRecord(raw)) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
    const body = raw as {
      status?: string; client?: string; service?: string; reference?: string; email?: string; phone?: string; notes?: string;
      deal?: number; advance?: number; commission?: number;
      startedDate?: string; commissionDate?: string; advanceDate?: string; commissionPaid?: boolean;
      payments?: { date: string; amount: number }[]; refunds?: { date: string; amount: number }[];
    };
    if (body.status !== undefined && !ENTRY_STATUSES.includes(body.status as never)) return NextResponse.json({ message: 'Invalid entry status' }, { status: 400 });
    for (const field of ['client', 'service', 'reference', 'email', 'phone', 'notes'] as const) {
      if (body[field] !== undefined) {
        const value = validString(body[field], STRING_LIMITS[field]);
        if (value === null || (field === 'client' && !value)) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
        body[field] = value;
      }
    }
    for (const field of ['deal', 'advance', 'commission'] as const) {
      if (body[field] !== undefined) {
        const value = validAmount(body[field]);
        if (value === null) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
        body[field] = value;
      }
    }
    for (const field of ['startedDate', 'commissionDate', 'advanceDate'] as const) {
      if (body[field] !== undefined && body[field] !== '') {
        const value = validDate(body[field]);
        if (!value) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
        body[field] = value;
      }
    }
    if (body.payments !== undefined) {
      const payments = validMoneyItems(body.payments);
      if (!payments) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
      body.payments = payments;
    }
    if (body.refunds !== undefined) {
      const refunds = validMoneyItems(body.refunds);
      if (!refunds) return NextResponse.json({ message: 'Invalid entry data' }, { status: 400 });
      body.refunds = refunds;
    }
    const oldStatus = entry.status;
    const changes: string[] = [];
    if (body.status !== undefined && body.status !== entry.status) changes.push(`Status: ${entry.status} -> ${body.status}`);
    if (body.client !== undefined && body.client.trim() !== entry.client) changes.push('Client updated');
    if (body.service !== undefined && body.service.trim() !== entry.service) changes.push('Service updated');
    if (body.deal !== undefined && (Number(body.deal) || 0) !== entry.deal) changes.push('Deal updated');
    if (body.advance !== undefined && (Number(body.advance) || 0) !== entry.advance) changes.push('Advance updated');
    if (body.commission !== undefined && (Number(body.commission) || 0) !== entry.commission) changes.push('Commission updated');
    if (body.commissionPaid !== undefined && body.commissionPaid !== (entry.commissionPaid !== false)) changes.push(body.commissionPaid ? 'Commission paid' : 'Commission marked unpaid');
    if (body.reference !== undefined && body.reference !== entry.reference) changes.push('Reference updated');
    if (body.email !== undefined && body.email !== entry.email) changes.push('Email updated');
    if (body.phone !== undefined && body.phone !== entry.phone) changes.push('Phone updated');
    if (body.notes !== undefined && body.notes !== entry.notes) changes.push('Notes updated');
    if (body.payments !== undefined && JSON.stringify(body.payments) !== JSON.stringify(entry.payments)) changes.push('Payments updated');
    const startedBeforeEdit = entry.startedDate;
    const oldDeal = entry.deal;
    const oldAdvance = entry.advance;
    const oldCommission = entry.commission;
    if (body.client !== undefined) entry.client = body.client.trim(); if (body.service !== undefined) entry.service = body.service.trim();
    if (typeof body.startedDate === 'string' && body.startedDate.trim() && body.startedDate !== entry.startedDate) { entry.startedDate = body.startedDate; changes.push('Work started date updated'); }
    if (body.status !== undefined) { const wasPending = entry.status === 'Pending'; entry.status = body.status as typeof entry.status; if (wasPending && ['Progress', 'Due Later', 'Complete'].includes(entry.status) && !entry.startedDate) entry.startedDate = today(); }
    if (body.deal !== undefined) { const newDeal = Number(body.deal) || 0; if (newDeal !== oldDeal && startedBeforeEdit) { entry.dealAdjustments = entry.dealAdjustments || []; entry.dealAdjustments.push({ date: today(), amount: newDeal - oldDeal }); } entry.deal = newDeal; }
    if (body.advance !== undefined) { const newAdvance = Number(body.advance) || 0; entry.advance = newAdvance; if (newAdvance <= 0) entry.advanceDate = undefined; else if (typeof body.advanceDate === 'string' && body.advanceDate.trim()) entry.advanceDate = body.advanceDate; else if (newAdvance !== oldAdvance) entry.advanceDate = today(); }
    else if (typeof body.advanceDate === 'string' && body.advanceDate.trim() && entry.advance > 0) entry.advanceDate = body.advanceDate;
    if (body.payments !== undefined) entry.payments = body.payments;
    if (body.refunds !== undefined) entry.refunds = body.refunds;
    if (body.commission !== undefined) { const newCommission = Number(body.commission) || 0; entry.commission = newCommission; if (newCommission <= 0) entry.commissionDate = undefined; else if (typeof body.commissionDate === 'string' && body.commissionDate.trim()) entry.commissionDate = body.commissionDate; else if (newCommission !== oldCommission) entry.commissionDate = today(); }
    else if (typeof body.commissionDate === 'string' && body.commissionDate.trim() && entry.commission > 0) entry.commissionDate = body.commissionDate;
    if (body.commissionPaid !== undefined && entry.commission > 0) { const wasPaid = entry.commissionPaid !== false; entry.commissionPaid = body.commissionPaid === true; if (!wasPaid && entry.commissionPaid && !(typeof body.commissionDate === 'string' && body.commissionDate.trim())) entry.commissionDate = today(); }
    if (body.reference !== undefined) entry.reference = body.reference; if (body.email !== undefined) entry.email = body.email; if (body.phone !== undefined) entry.phone = body.phone; if (body.notes !== undefined) entry.notes = body.notes;
    const statusWasExplicitlyChanged = body.status !== undefined && body.status !== oldStatus;
    if (isPaidInFull(entry) && !statusWasExplicitlyChanged && entry.status !== 'Complete') {
      changes.push(`Status: ${entry.status} -> Complete`);
      entry.status = 'Complete';
    }
    if (changes.length === 0) changes.push('Entry edited');
    entry.updateHistory = entry.updateHistory || [];
    entry.updateHistory.push({ date: today(), description: changes.join(', ') });
    await entry.save();
    if (oldStatus !== entry.status) await sendWhatsAppStatusNotification(entry);
    return NextResponse.json(entry.toObject());
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try { const admin = await requireAdmin(request); await connectDB(); const { id } = await context.params; const entry = await Entry.findByIdAndDelete(id); if (entry) console.info(`[audit] entry deleted id=${id} by=${admin.userId}`); if (!entry) return NextResponse.json({ message: 'Entry not found' }, { status: 404 }); return NextResponse.json({ message: 'Deleted', id }); }
  catch (error) { return failure(error); }
}
