import {
    collection, addDoc, runTransaction, doc, serverTimestamp, updateDoc, query, where, orderBy, getDocs, onSnapshot
} from 'firebase/firestore';
import type { Unsubscribe, DocumentReference } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';
import type { CartItem, Order } from '../models/Schemas';

type OrderInput = Omit<Order, 'id' | 'timestamp' | 'totalCost'>;
type CreateOrderResult = { success: boolean; orderId?: string; error?: string };

export type CreateOrderViaFunctionInput = {
    items: CartItem[];
    paymentMethod: 'cash' | 'card' | 'mobile_money';
    paymentDetails?: Order['paymentDetails'];
    customerName?: string;
    customerPhone?: string;
};

export type CreateOrderViaFunctionResult =
    | { success: true; orderId: string; orderNumber: number; totalPrice: number; totalCost: number }
    | { success: false; error: string };

export type CreateWebOrderViaFunctionInput = {
    items: CartItem[];
    pickup: { name: string; phone: string };
    paymentMethod: 'card' | 'mobile_money';
    paymentDetails?: Order['paymentDetails'];
    redeemPoints?: boolean;
};

export type CreateWebOrderViaFunctionResult =
    | {
        success: true;
        orderId: string;
        orderNumber: number;
        finalPrice: number;
        pointsEarned: number;
        pointsRedeemed: number;
    }
    | { success: false; error: string };

interface BatchData {
    qty: number;
    costPerUnit?: number;
    receivedDate?: { seconds: number } | null;
}

export const OrderService = {
    /**
     * Creates an order atomically:
     * 1. Pre-reads candidate inventory batches per item (FIFO by receivedDate)
     * 2. Inside a transaction: re-reads batches, validates stock, deducts qty,
     *    computes COGS from costPerUnit, then writes the order document.
     * Aborts if any item has insufficient stock — no partial writes.
     *
     * KNOWN LIMITATION: The Firebase Web SDK does not allow queries inside
     * `runTransaction` (only `tx.get(docRef)`). The pre-read step therefore
     * captures a *snapshot* of batches at call time. If a new batch arrives
     * between pre-read and the transaction commit, it is invisible to this
     * call — a sale can fail with "Stock insuffisant" even though stock is
     * available. For the safer server-authoritative path that uses the
     * Admin SDK and queries inside the transaction, see
     * `createOrderViaFunction` (controlled by VITE_USE_CLOUD_ORDER_FN).
     */
    async createOrder(orderData: OrderInput): Promise<CreateOrderResult> {
        try {
            // Pre-read candidate batches for each item (FIFO order by receivedDate).
            // The transaction re-reads these specific refs and will retry if any change.
            const candidatesByItem = await Promise.all(
                orderData.items.map(async (item) => {
                    const q = query(
                        collection(db, 'inventory_batches'),
                        where('flavorId', '==', item.flavorId),
                        where('qty', '>', 0),
                    );
                    const snap = await getDocs(q);
                    const sortedRefs = snap.docs
                        .slice()
                        .sort((a, b) => {
                            const at = (a.data() as BatchData).receivedDate?.seconds ?? 0;
                            const bt = (b.data() as BatchData).receivedDate?.seconds ?? 0;
                            return at - bt;
                        })
                        .map(d => d.ref);
                    return { item, refs: sortedRefs };
                })
            );

            const orderId = await runTransaction(db, async (transaction) => {
                let totalCost = 0;
                const writes: Array<{ ref: DocumentReference; newQty: number }> = [];

                // All reads first (Firestore transactions require reads before writes).
                for (const { item, refs } of candidatesByItem) {
                    let remaining = item.quantity;
                    for (const ref of refs) {
                        if (remaining <= 0) break;
                        const snap = await transaction.get(ref);
                        if (!snap.exists()) continue;
                        const data = snap.data() as BatchData;
                        if (data.qty <= 0) continue;
                        const deduction = Math.min(data.qty, remaining);
                        totalCost += (data.costPerUnit ?? 0) * deduction;
                        writes.push({ ref, newQty: data.qty - deduction });
                        remaining -= deduction;
                    }
                    if (remaining > 0) {
                        throw new Error(`Stock insuffisant pour ${item.name}`);
                    }
                }

                // Then all writes.
                for (const w of writes) {
                    transaction.update(w.ref, { qty: w.newQty });
                }

                const orderRef = doc(collection(db, 'orders'));
                transaction.set(orderRef, {
                    ...orderData,
                    totalCost,
                    timestamp: serverTimestamp(),
                });
                return orderRef.id;
            });

            return { success: true, orderId };
        } catch (error) {
            console.error('OrderService.createOrder:', error);
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },

    /**
     * Calls the `createPosOrder` Cloud Function. The server recomputes prices
     * from the flavor docs, applies the active sale discount, generates the
     * order number atomically with the write, and deducts inventory FIFO —
     * the client cannot tamper with totalPrice or the deducted batches.
     *
     * Requires the function to be deployed (`firebase deploy --only functions:createPosOrder`).
     */
    async createOrderViaFunction(input: CreateOrderViaFunctionInput): Promise<CreateOrderViaFunctionResult> {
        try {
            const call = httpsCallable<CreateOrderViaFunctionInput, {
                orderId: string;
                orderNumber: number;
                totalPrice: number;
                totalCost: number;
            }>(functions, 'createPosOrder');
            const res = await call(input);
            return { success: true, ...res.data };
        } catch (error) {
            console.error('OrderService.createOrderViaFunction:', error);
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },

    /**
     * Calls the `createWebOrder` Cloud Function for the customer self-service
     * (Cart.tsx) flow. The server validates prices, atomically applies any
     * loyalty-point redemption, awards new points, and writes a single
     * PENDING_PAYMENT order — no half-written state if any step fails.
     *
     * Requires the function to be deployed (`firebase deploy --only functions:createWebOrder`).
     */
    async createWebOrderViaFunction(input: CreateWebOrderViaFunctionInput): Promise<CreateWebOrderViaFunctionResult> {
        try {
            const call = httpsCallable<CreateWebOrderViaFunctionInput, {
                orderId: string;
                orderNumber: number;
                finalPrice: number;
                pointsEarned: number;
                pointsRedeemed: number;
            }>(functions, 'createWebOrder');
            const res = await call(input);
            return { success: true, ...res.data };
        } catch (error) {
            console.error('OrderService.createWebOrderViaFunction:', error);
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },

    async updateStatus(orderId: string, newStatus: string): Promise<void> {
        await updateDoc(doc(db, 'orders', orderId), { status: newStatus });
    },

    async generateOrderNumber(): Promise<number> {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const q = query(
            collection(db, 'orders'),
            where('timestamp', '>=', today),
            orderBy('timestamp', 'asc')
        );
        const snap = await getDocs(q);
        return snap.size + 1;
    },

    subscribeTodayOrders(callback: (orders: Array<Order & { id: string }>) => void): Unsubscribe {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const q = query(
            collection(db, 'orders'),
            where('timestamp', '>=', today),
            orderBy('timestamp', 'desc')
        );
        return onSnapshot(q, (snap) => {
            const orders = snap.docs.map(d => {
                const data = d.data();
                return {
                    ...data,
                    id: d.id,
                    timestamp: data.timestamp,
                } as Order & { id: string };
            });
            callback(orders);
        });
    },

    subscribeOrder(orderId: string, callback: (order: (Order & { id: string }) | null) => void): Unsubscribe {
        return onSnapshot(doc(db, 'orders', orderId), (snap) => {
            if (snap.exists()) {
                callback({ ...snap.data(), id: snap.id } as Order & { id: string });
            } else {
                callback(null);
            }
        });
    },

    /**
     * Creates an order document WITHOUT deducting inventory.
     * Used by the customer web flow (Cart.tsx) where orders start as PENDING_PAYMENT
     * and inventory should not be reserved until payment is confirmed.
     * For in-person sales (POS), use `createOrder` which deducts atomically.
     */
    async createOrderClientSide(orderData: Omit<Order, 'id' | 'timestamp'>): Promise<CreateOrderResult> {
        try {
            const docRef = await addDoc(collection(db, 'orders'), {
                ...orderData,
                timestamp: serverTimestamp(),
            });
            return { success: true, orderId: docRef.id };
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Erreur inconnue';
            return { success: false, error: message };
        }
    },
};
