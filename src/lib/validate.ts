// Server-side input validation. Everything from the browser is untrusted:
// types, lengths, ranges and date formats are re-checked here on every request.
export const MAX_AMOUNT = 10_000_000;
export const MAX_PAYMENTS = 1000;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Trimmed string within max length, or null if not a string / too long. */
export function validString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length <= maxLength ? trimmed : null;
}

/** Finite amount 0..MAX_AMOUNT (number or numeric string), or null. */
export function validAmount(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT ? amount : null;
}

/** Signed amount within ±MAX_AMOUNT (deal adjustments), or null. */
export function validSignedAmount(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && Math.abs(amount) <= MAX_AMOUNT ? amount : null;
}

/** Real calendar date in YYYY-MM-DD form, or null. */
export function validDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  const real =
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d);
  return real ? `${y}-${m}-${d}` : null;
}

export interface MoneyItem { date: string; amount: number }

/** Payments/refunds array: capped, each item a real date + valid amount. */
export function validMoneyItems(value: unknown): MoneyItem[] | null {
  if (!Array.isArray(value) || value.length > MAX_PAYMENTS) return null;
  const items: MoneyItem[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const date = validDate(item.date);
    const amount = validAmount(item.amount);
    if (!date || amount === null) return null;
    items.push({ date, amount });
  }
  return items;
}

/** Deal adjustments array: capped, real dates, signed amounts. */
export function validAdjustments(value: unknown): MoneyItem[] | null {
  if (!Array.isArray(value) || value.length > MAX_PAYMENTS) return null;
  const items: MoneyItem[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const date = validDate(item.date);
    const amount = validSignedAmount(item.amount);
    if (!date || amount === null) return null;
    if (amount !== 0) items.push({ date, amount });
  }
  return items;
}

export const STRING_LIMITS = {
  client: 200,
  service: 200,
  email: 200,
  phone: 50,
  reference: 200,
  notes: 2000,
} as const;
