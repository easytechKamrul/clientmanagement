import { Document, model, models, Schema } from 'mongoose';

export type EntryStatus = 'Complete' | 'Progress' | 'Due Later' | 'Pending' | 'Cancelled';
export const ENTRY_STATUSES: EntryStatus[] = ['Complete', 'Progress', 'Due Later', 'Pending', 'Cancelled'];

export interface IPayment {
  date: string;
  amount: number;
}

export interface IEntryUpdate {
  date: string;
  description: string;
  by?: string;
}

export interface IDealAdjustment {
  date: string;
  amount: number;
}

export interface IEntry extends Document {
  date: string;
  updateHistory: IEntryUpdate[];
  client: string;
  service: string;
  status: EntryStatus;
  deal: number;
  advance: number;
  payments: IPayment[];
  refunds: IPayment[];
  commission: number;
  reference?: string;
  email?: string;
  phone?: string;
  notes?: string;
  startedDate?: string;
  commissionDate?: string;
  commissionPaid?: boolean;
  advanceDate?: string;
  dealAdjustments: IDealAdjustment[];
  createdBy?: string;
  deletedAt?: Date;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>({
  date: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 }
}, { _id: false });

const dealAdjustmentSchema = new Schema<IDealAdjustment>({
  date: { type: String, required: true },
  amount: { type: Number, required: true }
}, { _id: false });

const updateSchema = new Schema<IEntryUpdate>({
  date: { type: String, required: true },
  description: { type: String, required: true },
  by: String
}, { _id: false });

const entrySchema = new Schema<IEntry>({
  date: { type: String, required: true },
  client: { type: String, required: true, trim: true },
  service: { type: String, required: true, trim: true },
  status: { type: String, enum: ENTRY_STATUSES, default: 'Progress' },
  deal: { type: Number, min: 0, default: 0 },
  advance: { type: Number, min: 0, default: 0 },
  payments: { type: [paymentSchema], default: [] },
  refunds: { type: [paymentSchema], default: [] },
  updateHistory: { type: [updateSchema], default: [] },
  commission: { type: Number, min: 0, default: 0 },
  reference: { type: String, default: '', trim: true },
  email: { type: String, default: '', trim: true },
  phone: { type: String, default: '', trim: true },
  notes: { type: String, default: '', trim: true },
  startedDate: String,
  commissionDate: String,
  commissionPaid: Boolean,
  advanceDate: String,
  dealAdjustments: { type: [dealAdjustmentSchema], default: [] },
  createdBy: String,
  deletedAt: Date,
  deletedBy: String,
}, { timestamps: true, optimisticConcurrency: true });

// Deleted entries are removed permanently after 30 days; active ones have no deletedAt.
entrySchema.index({ deletedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

if (models.Entry && (!models.Entry.schema.path('deletedAt') || !models.Entry.schema.path('updateHistory') || !models.Entry.schema.path('refunds') || !models.Entry.schema.path('commissionDate') || !models.Entry.schema.path('advanceDate') || !models.Entry.schema.path('dealAdjustments') || !models.Entry.schema.path('commissionPaid'))) delete models.Entry;

export default models.Entry || model<IEntry>('Entry', entrySchema);
