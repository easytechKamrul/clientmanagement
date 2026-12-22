import type { Entry } from '@/types';
export const n = (value: unknown) => Number(value) || 0;
export const received = (entry: Pick<Entry, 'advance' | 'payments'>) => n(entry.advance) + (entry.payments || []).reduce((sum, payment) => sum + n(payment.amount), 0);
export const refunded = (entry: Pick<Entry, 'refunds'>) => (entry.refunds || []).reduce((sum, refund) => sum + n(refund.amount), 0);
export const retained = (entry: Pick<Entry, 'advance' | 'payments' | 'refunds'>) => received(entry) - refunded(entry);
export const remaining = (entry: Pick<Entry, 'deal' | 'advance' | 'payments'>) => Math.max(0, n(entry.deal) - received(entry));
export const isPaidInFull = (entry: Pick<Entry, 'deal' | 'advance' | 'payments'>) => n(entry.deal) > 0 && received(entry) >= n(entry.deal);
export const money = (value: unknown) => `£${n(value).toLocaleString('en-GB')}`;
export const monthKey = (date: string) => (date || '').slice(0, 7);
export const monthName = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const prettyDate = (date?: string) => date ? new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const jobDate = (entry: Pick<Entry, 'date' | 'startedDate'>) => entry.startedDate || entry.date;
export const legacyCommissionDate = (entry: Pick<Entry, 'date' | 'updateHistory'>) => {
  const updates = (entry.updateHistory || []).filter((update) => update.description.includes('Commission updated'));
  return updates.length ? updates[updates.length - 1].date : entry.date;
};
export const commissionDateOf = (entry: Pick<Entry, 'date' | 'updateHistory' | 'commissionDate'>) => entry.commissionDate || legacyCommissionDate(entry);
export const advanceDateOf = (entry: Pick<Entry, 'date' | 'advanceDate'>) => entry.advanceDate || entry.date;
export const baseDeal = (entry: Pick<Entry, 'deal' | 'dealAdjustments'>) => n(entry.deal) - (entry.dealAdjustments || []).reduce((sum, adj) => sum + n(adj.amount), 0);
export const dealInMonth = (entry: Entry, month: string) => {
  if (['Pending', 'Cancelled'].includes(entry.status)) return 0;
  if (month === 'all') return n(entry.deal);
  let total = monthKey(jobDate(entry)) === month ? baseDeal(entry) : 0;
  total += (entry.dealAdjustments || []).filter((adj) => monthKey(adj.date) === month).reduce((sum, adj) => sum + n(adj.amount), 0);
  return total;
};
export const commissionDue = (entry: Entry) => entry.status !== 'Pending' && entry.commissionPaid === false ? n(entry.commission) : 0;
export const commissionInMonth = (entry: Entry, month: string) => {
  if (entry.status === 'Pending') return 0;
  if (entry.commissionPaid === false) return 0;
  if (month === 'all') return n(entry.commission);
  return monthKey(commissionDateOf(entry)) === month ? n(entry.commission) : 0;
};
