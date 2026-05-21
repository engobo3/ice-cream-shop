import { collection, getDocs, addDoc, deleteDoc, doc, query, where, orderBy, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import type { Shift, TransactionResult } from '../models/Schemas';

const COLLECTION = 'shifts';

const VARIANCE_TOLERANCE_DOLLARS = 0.5;
const PENDING_CHANGE_TOLERANCE_DOLLARS = 0.5;

export type ShiftCloseBreakdown = {
    cashSales: number;
    totalPayouts: number;
    totalSpent: number;
    totalReturns: number;
};

export type ShiftCloseResult =
    | {
        status: 'PENDING_CHANGE';
        pendingChange: number;
        totalPayouts: number;
        totalSpent: number;
        totalReturns: number;
    }
    | {
        status: 'MATCH' | 'DISCREPANCY';
        declaredCash: number;
        expectedCash: number;
        variance: number;
        breakdown: ShiftCloseBreakdown;
    };

const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

const parseLegacyAmount = (raw: unknown): number => {
    if (raw == null) return 0;
    if (typeof raw === 'number') return raw / 100;
    if (typeof raw === 'string') return parseFloat(raw) || 0;
    // Fail loud on unexpected shapes (e.g. a Firestore Timestamp accidentally
    // written into amountTendered / changeGiven). Silently returning 0 here
    // would zero out a real payment in the variance calculation.
    throw new Error(`parseLegacyAmount: unsupported value type ${typeof raw}: ${JSON.stringify(raw)}`);
};

export const ShiftService = {
    async getByDate(date: string): Promise<Shift[]> {
        const q = query(collection(db, COLLECTION), where('date', '==', date));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Shift);
    },

    async getByDateRange(startDate: string, endDate: string): Promise<Shift[]> {
        const q = query(
            collection(db, COLLECTION),
            where('date', '>=', startDate),
            where('date', '<=', endDate),
            orderBy('date')
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Shift);
    },

    async getStaffUsers(): Promise<{ id: string; email: string; role: string; name?: string }[]> {
        const q = query(
            collection(db, 'users'),
            where('role', 'in', ['employee', 'manager'])
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({
            id: d.id,
            email: d.data().email,
            role: d.data().role,
            name: d.data().name,
        }));
    },

    async create(shift: { userId: string; email: string; name?: string; date: string; role: string; createdBy: string; notes?: string }): Promise<string> {
        const existing = await getDocs(query(
            collection(db, COLLECTION),
            where('userId', '==', shift.userId),
            where('date', '==', shift.date)
        ));
        if (!existing.empty) {
            throw new Error('Cet employé est déjà programmé pour cette date.');
        }

        const docRef = await addDoc(collection(db, COLLECTION), {
            ...shift,
            createdAt: serverTimestamp(),
        });
        return docRef.id;
    },

    async delete(shiftId: string): Promise<void> {
        await deleteDoc(doc(db, COLLECTION, shiftId));
    },

    async recordPayout({ amount, reason, userId }: { amount: number; reason: string; userId: string }): Promise<TransactionResult> {
        try {
            const ref = await addDoc(collection(db, 'cash_movements'), {
                type: 'payout',
                amount,
                reason,
                timestamp: serverTimestamp(),
                user: userId,
            });
            return { success: true, id: ref.id };
        } catch (error) {
            console.error('ShiftService.recordPayout:', error);
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },

    async recordReturn({ amount, reason, userId }: { amount: number; reason: string; userId: string }): Promise<TransactionResult> {
        try {
            const ref = await addDoc(collection(db, 'cash_movements'), {
                type: 'return',
                amount,
                reason,
                timestamp: serverTimestamp(),
                user: userId,
            });
            return { success: true, id: ref.id };
        } catch (error) {
            console.error('ShiftService.recordReturn:', error);
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },

    /**
     * Reconciles today's cash drawer:
     * - cash sales (from orders.paymentDetails) − payouts + returns = expected drawer
     * - if payouts > (receipts + returns) the shift cannot close until the change comes back
     * Writes a shift_closes audit doc on MATCH/DISCREPANCY. Returns structured result.
     *
     * NOTE on atomicity: the three reads run in parallel via Promise.all to
     * minimize the inconsistency window, but they are not transactionally
     * atomic. The Firebase Web SDK does not allow queries inside transactions,
     * so a new order/movement/procurement record arriving between the reads
     * can produce an off-by-one variance. In practice closeShift runs once a
     * day with one user; for true atomicity move this to a Cloud Function
     * using the Admin SDK.
     */
    async closeShift({ declaredCash }: { declaredCash: number }): Promise<ShiftCloseResult> {
        const today = startOfToday();

        const [salesSnap, movesSnap, procSnap] = await Promise.all([
            getDocs(query(
                collection(db, 'orders'),
                where('timestamp', '>=', today),
                where('paymentMethod', '==', 'cash'),
            )),
            getDocs(query(
                collection(db, 'cash_movements'),
                where('timestamp', '>=', today),
            )),
            getDocs(query(
                collection(db, 'procurement_logs'),
                where('timestamp', '>=', today),
            )),
        ]);

        let cashSales = 0;
        salesSnap.docs.forEach(d => {
            const details = d.data().paymentDetails;
            if (!details) return;
            const tendered = parseLegacyAmount(details.amountTendered);
            const change = parseLegacyAmount(details.changeGiven);
            cashSales += (tendered - change);
        });

        let totalPayouts = 0;
        let totalReturns = 0;
        movesSnap.docs.forEach(d => {
            const data = d.data();
            if (data.type === 'payout') totalPayouts += (data.amount || 0);
            if (data.type === 'return') totalReturns += (data.amount || 0);
        });

        let totalSpent = 0;
        procSnap.docs.forEach(d => { totalSpent += (d.data().totalPrice || 0); });

        const pendingChange = totalPayouts - (totalSpent + totalReturns);
        if (pendingChange > PENDING_CHANGE_TOLERANCE_DOLLARS) {
            return {
                status: 'PENDING_CHANGE',
                pendingChange,
                totalPayouts,
                totalSpent,
                totalReturns,
            };
        }

        const expectedCash = cashSales - totalPayouts + totalReturns;
        const variance = declaredCash - expectedCash;
        const status: 'MATCH' | 'DISCREPANCY' = Math.abs(variance) < VARIANCE_TOLERANCE_DOLLARS ? 'MATCH' : 'DISCREPANCY';

        await addDoc(collection(db, 'shift_closes'), {
            timestamp: serverTimestamp(),
            declaredCash,
            expectedCash,
            variance,
            status,
            details: { cashSales, totalPayouts, totalSpent, totalReturns },
        });

        return {
            status,
            declaredCash,
            expectedCash,
            variance,
            breakdown: { cashSales, totalPayouts, totalSpent, totalReturns },
        };
    },
};
