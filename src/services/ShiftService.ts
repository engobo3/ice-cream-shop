import { collection, getDocs, addDoc, deleteDoc, doc, query, where, orderBy, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import type { Shift } from '../models/Schemas';

const COLLECTION = 'shifts';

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
        // Duplicate prevention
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
};
