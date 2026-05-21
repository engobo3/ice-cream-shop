import type { Order } from '../models/Schemas';

/**
 * Firestore timestamps come back as one of:
 *   - the SDK's Timestamp class (has `.seconds`, `.nanoseconds`, `.toDate()`)
 *   - a plain `{ seconds, nanoseconds }` object (after JSON serialization)
 *   - a JS Date (rare, set by client code)
 *   - null / undefined (not yet written, or missing field)
 *
 * Our Zod schemas type this as the union `{seconds, nanoseconds} | Date | null`.
 * Optional chaining doesn't narrow through it. Use this helper anywhere you
 * want a real Date object out of a timestamp-shaped field.
 */
export type AnyTimestamp = Order['timestamp'];

export const timestampToDate = (ts: AnyTimestamp): Date | null => {
    if (!ts) return null;
    if (ts instanceof Date) return ts;
    if ('seconds' in ts) return new Date(ts.seconds * 1000);
    return null;
};
