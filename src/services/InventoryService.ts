import { collection, addDoc, query, where, getDocs, serverTimestamp, writeBatch, doc, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import type { InventoryBatch, TransactionResult } from '../models/Schemas';

export const InventoryService = {
    // 1. Stow (Receive) Item
    async stowItem(data: {
        flavorId: string;
        flavorName: string;
        bin: string;
        qty: number;
        userId: string;
    }): Promise<TransactionResult> {
        try {
            // 1. Create Batch (FIFO State)
            const batchPayload = {
                flavorId: data.flavorId,
                flavorName: data.flavorName, // Denormalized
                bin: data.bin,
                qty: data.qty,
                receivedDate: serverTimestamp(),
                timestamp: serverTimestamp(), // Legacy compat
                costPerUnit: 0 // Default 0 cents for now until we track COGS locally
            };

            const batchRef = await addDoc(collection(db, 'inventory_batches'), batchPayload);

            // 2. Log Event
            const eventPayload = {
                type: 'stow',
                batchId: batchRef.id,
                flavorId: data.flavorId,
                flavorName: data.flavorName,
                bin: data.bin,
                qty: data.qty,
                userId: data.userId,
                timestamp: serverTimestamp()
            };
            await addDoc(collection(db, 'inventory_events'), eventPayload);

            return { success: true, id: batchRef.id };
        } catch (error: any) {
            console.error("Stow error:", error);
            return { success: false, error: error.message };
        }
    },

    // 2. Get Bin Contents (for Audit)
    async getBinContents(bin: string): Promise<InventoryBatch[]> {
        try {
            const q = query(
                collection(db, 'inventory_batches'),
                where('bin', '==', bin),
                where('qty', '>', 0)
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryBatch));
        } catch (error) {
            console.error("Error fetching bin:", error);
            return [];
        }
    },

    // 3. Confirm Audit (Cycle Count)
    async confirmAudit(
        bin: string,
        adjustments: { batchId: string, actualQty: number, expectedQty: number, flavorName: string }[],
        userId: string
    ): Promise<TransactionResult> {
        try {
            const batch = writeBatch(db);

            for (const adj of adjustments) {
                if (adj.actualQty !== adj.expectedQty) {
                    const delta = adj.actualQty - adj.expectedQty;
                    const batchRef = doc(db, 'inventory_batches', adj.batchId);

                    // Update Batch
                    batch.update(batchRef, { qty: adj.actualQty });

                    // Log Adjustment Event
                    const eventRef = doc(collection(db, 'inventory_events'));
                    batch.set(eventRef, {
                        type: 'audit_adjustment',
                        bin: bin,
                        batchId: adj.batchId,
                        flavorName: adj.flavorName,
                        qty: delta, // Change amount
                        delta: delta,
                        prevQty: adj.expectedQty,
                        newQty: adj.actualQty,
                        timestamp: serverTimestamp(),
                        userId: userId
                    });
                }
            }

            await batch.commit();
            return { success: true };
        } catch (error: any) {
            console.error("Audit error:", error);
            return { success: false, error: error.message };
        }
    },

    // 4. Find Items (Pick)
    async findItems(queryText: string): Promise<InventoryBatch[]> {
        if (!queryText) return [];
        try {
            // Try optimized query first
            const q = query(
                collection(db, 'inventory_batches'),
                where('flavorName', '>=', queryText),
                where('flavorName', '<=', queryText + '\uf8ff'),
                where('qty', '>', 0),
                orderBy('flavorName'),
                orderBy('timestamp', 'asc') // FIFO
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryBatch));
        } catch (e) {
            console.warn("Falling back to client-side filtering for pick search");
            // Fallback for missing index
            const qSimple = query(collection(db, 'inventory_batches'), where('qty', '>', 0));
            const snapshot = await getDocs(qSimple);
            return snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() } as any))
                .filter(d => d.flavorName?.toLowerCase().includes(queryText.toLowerCase()))
                .sort((a, b) => a.timestamp?.seconds - b.timestamp?.seconds);
        }
    }
};
