import { vi } from 'vitest';

import { OrderService } from '../OrderService';
import {
    mockGetDocs, mockAddDoc, mockUpdateDoc, mockOnSnapshot, mockRunTransaction,
    createMockQuerySnapshot,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

describe('OrderService', () => {
    describe('createOrderClientSide', () => {
        it('creates order document and returns success with orderId', async () => {
            mockAddDoc.mockResolvedValueOnce({ id: 'new-order-id' });

            const result = await OrderService.createOrderClientSide({
                userId: 'user-1',
                items: [],
                totalPrice: 300,
                totalCost: 100,
                discountAmount: 0,
                status: 'PENDING_PAYMENT',
                paymentMethod: 'cash',
                source: 'pos',
            } as any);

            expect(result.success).toBe(true);
            expect(result.orderId).toBe('new-order-id');
            expect(mockAddDoc).toHaveBeenCalledOnce();
        });

        it('returns error on Firestore failure', async () => {
            mockAddDoc.mockRejectedValueOnce(new Error('Firestore down'));

            const result = await OrderService.createOrderClientSide({
                userId: 'user-1', items: [], totalPrice: 0,
                totalCost: 0, discountAmount: 0, status: 'PENDING_PAYMENT',
                paymentMethod: 'cash', source: 'pos',
            } as any);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Firestore down');
        });
    });

    describe('createOrder (transactional)', () => {
        it('creates order within transaction', async () => {
            mockRunTransaction.mockImplementationOnce(async (_db: unknown, cb: (tx: { set: ReturnType<typeof vi.fn> }) => unknown) => {
                const mockTx = { set: vi.fn() };
                return cb(mockTx);
            });

            const result = await OrderService.createOrder({
                userId: 'user-1', items: [], totalPrice: 300,
                discountAmount: 0, status: 'PENDING_PAYMENT',
                paymentMethod: 'cash', source: 'pos',
            } as any);

            expect(result.success).toBe(true);
        });

        it('returns error on transaction failure', async () => {
            mockRunTransaction.mockRejectedValueOnce(new Error('Transaction failed'));

            const result = await OrderService.createOrder({
                userId: 'user-1', items: [], totalPrice: 300,
                discountAmount: 0, status: 'PENDING_PAYMENT',
                paymentMethod: 'cash', source: 'pos',
            } as any);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Transaction failed');
        });
    });

    describe('updateStatus', () => {
        it('calls updateDoc with correct status', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.updateStatus('order-123', 'FULFILLED');
            expect(mockUpdateDoc).toHaveBeenCalledWith(expect.anything(), { status: 'FULFILLED' });
        });
    });

    describe('stage transitions', () => {
        it('markPreparing writes PREPARING + preparingAt', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.markPreparing('order-1');
            expect(mockUpdateDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ status: 'PREPARING' }),
            );
            const payload = mockUpdateDoc.mock.calls[0][1];
            expect(payload).toHaveProperty('preparingAt');
        });

        it('markReady writes READY_FOR_PICKUP + readyAt', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.markReady('order-2');
            expect(mockUpdateDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ status: 'READY_FOR_PICKUP' }),
            );
            expect(mockUpdateDoc.mock.calls[0][1]).toHaveProperty('readyAt');
        });

        it('markCompleted writes COMPLETED + completedAt', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.markCompleted('order-3');
            expect(mockUpdateDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ status: 'COMPLETED' }),
            );
            expect(mockUpdateDoc.mock.calls[0][1]).toHaveProperty('completedAt');
        });

        it('cancelOrder writes CANCELLED + cancelledAt without reason', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.cancelOrder('order-4');
            const payload = mockUpdateDoc.mock.calls[0][1];
            expect(payload).toMatchObject({ status: 'CANCELLED' });
            expect(payload).toHaveProperty('cancelledAt');
            expect(payload).not.toHaveProperty('cancelReason');
        });

        it('cancelOrder includes cancelReason when provided', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await OrderService.cancelOrder('order-5', 'Out of stock');
            const payload = mockUpdateDoc.mock.calls[0][1];
            expect(payload.cancelReason).toBe('Out of stock');
        });
    });

    describe('subscribeUserOrders', () => {
        it('calls onSnapshot and returns unsubscribe', () => {
            const unsub = vi.fn();
            mockOnSnapshot.mockReturnValueOnce(unsub);

            const result = OrderService.subscribeUserOrders('user-1', () => {});
            expect(mockOnSnapshot).toHaveBeenCalledOnce();
            expect(result).toBe(unsub);
        });
    });

    describe('generateOrderNumber', () => {
        it('returns 1 when no orders exist today', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([]));
            const num = await OrderService.generateOrderNumber();
            expect(num).toBe(1);
        });

        it('returns snap.size + 1 when orders exist', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'o1' }, { id: 'o2' }, { id: 'o3' },
            ]));
            const num = await OrderService.generateOrderNumber();
            expect(num).toBe(4);
        });
    });

    describe('subscribeTodayOrders', () => {
        it('calls onSnapshot and returns unsubscribe function', () => {
            const unsub = vi.fn();
            mockOnSnapshot.mockReturnValueOnce(unsub);

            const result = OrderService.subscribeTodayOrders(() => {});
            expect(mockOnSnapshot).toHaveBeenCalledOnce();
            expect(result).toBe(unsub);
        });
    });

    describe('subscribeOrder', () => {
        it('returns unsubscribe function', () => {
            const unsub = vi.fn();
            mockOnSnapshot.mockReturnValueOnce(unsub);

            const result = OrderService.subscribeOrder('order-1', () => {});
            expect(result).toBe(unsub);
        });
    });
});
