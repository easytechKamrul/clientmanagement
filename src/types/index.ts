export type EntryStatus = 'Complete' | 'Progress' | 'Due Later' | 'Pending' | 'Cancelled';
export interface Payment { date: string; amount: number }
export interface EntryUpdate { date: string; description: string; by?: string }
export interface DealAdjustment { date: string; amount: number }
export interface Entry { _id: string; __v?: number; date: string; updateHistory?: EntryUpdate[]; client: string; service: string; status: EntryStatus; deal: number; advance: number; payments: Payment[]; refunds?: Payment[]; commission: number; reference?: string; email?: string; phone?: string; notes?: string; startedDate?: string; commissionDate?: string; commissionPaid?: boolean; advanceDate?: string; dealAdjustments?: DealAdjustment[]; createdAt?: string; updatedAt?: string }
export type EntryInput = Omit<Entry, '_id' | 'createdAt' | 'updatedAt'>;
export const STATUSES: EntryStatus[] = ['Complete', 'Progress', 'Due Later', 'Pending', 'Cancelled'];
