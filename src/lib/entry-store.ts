import type { NextResponse } from 'next/server';
import Entry, { type IEntry } from '@/models/Entry';

const MAX_ATTEMPTS = 5;

export const findActiveEntry = (id: string) => Entry.findOne({ _id: id, deletedAt: null });

/**
 * Load an entry, apply a change and save it. If another request saved first, the
 * save is refused (optimistic concurrency) and the change runs again on fresh data,
 * so limits such as "refund <= received" are always checked against the latest state.
 * `apply` may return a response to stop without saving.
 */
export async function changeEntry(id: string, apply: (entry: IEntry) => NextResponse | void): Promise<IEntry | NextResponse | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const entry = await findActiveEntry(id);
    if (!entry) return null;
    const stop = apply(entry);
    if (stop) return stop;
    try {
      await entry.save();
      return entry;
    } catch (error) {
      if (!(error instanceof Error && error.name === 'VersionError')) throw error;
    }
  }
  throw new Error('CONFLICT');
}
