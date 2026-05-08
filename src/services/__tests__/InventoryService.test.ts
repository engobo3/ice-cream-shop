import { vi } from 'vitest';

import { InventoryService } from '../InventoryService';
import {
    mockGetDocs, mockAddDoc, mockWriteBatch,
    createMockQuerySnapshot,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

describe('InventoryService', () => {
    describe('stowItem', () => {
        it('creates inventory_batch and inventory_event documents', async () => {
            mockAddDoc
                .mockResolvedValueOnce({ id: 'batch-123' })  // batch
                .mockResolvedValueOnce({ id: 'event-123' }); // event

            const result = await InventoryService.stowItem({
                flavorId: 'f1',
                flavorName: 'Chocolat',
                bin: 'A1',
                qty: 10,
                userId: 'user-1',
            });

            expect(result.success).toBe(true);
            expect(result.id).toBe('batch-123');
            expect(mockAddDoc).toHaveBeenCalledTimes(2);
        });

        it('returns error on Firestore failure', async () => {
            mockAddDoc.mockRejectedValueOnce(new Error('Network error'));

            const result = await InventoryService.stowItem({
                flavorId: 'f1', flavorName: 'Chocolat', bin: 'A1', qty: 5, userId: 'u1',
            });

            expect(result.success).toBe(false);
            expect(result.error).toBe('Network error');
        });
    });

    describe('getBinContents', () => {
        it('returns mapped batches with IDs', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'b1', flavorId: 'f1', flavorName: 'Chocolat', qty: 10, bin: 'A1' },
                { id: 'b2', flavorId: 'f2', flavorName: 'Vanille', qty: 5, bin: 'A1' },
            ]));

            const result = await InventoryService.getBinContents('A1');
            expect(result).toHaveLength(2);
            expect(result[0].id).toBe('b1');
        });

        it('returns empty array on error', async () => {
            mockGetDocs.mockRejectedValueOnce(new Error('fail'));
            const result = await InventoryService.getBinContents('X9');
            expect(result).toEqual([]);
        });
    });

    describe('confirmAudit', () => {
        it('uses writeBatch for atomic operations', async () => {
            const batchMock = { update: vi.fn(), set: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) };
            mockWriteBatch.mockReturnValueOnce(batchMock);

            const result = await InventoryService.confirmAudit('A1', [
                { batchId: 'b1', actualQty: 8, expectedQty: 10, flavorName: 'Chocolat' },
            ], 'user-1');

            expect(result.success).toBe(true);
            expect(batchMock.update).toHaveBeenCalledOnce();
            expect(batchMock.set).toHaveBeenCalledOnce();
            expect(batchMock.commit).toHaveBeenCalledOnce();
        });

        it('skips batches where actual == expected', async () => {
            const batchMock = { update: vi.fn(), set: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) };
            mockWriteBatch.mockReturnValueOnce(batchMock);

            await InventoryService.confirmAudit('A1', [
                { batchId: 'b1', actualQty: 10, expectedQty: 10, flavorName: 'Chocolat' },
            ], 'user-1');

            expect(batchMock.update).not.toHaveBeenCalled();
            expect(batchMock.set).not.toHaveBeenCalled();
        });
    });

    describe('findItems', () => {
        it('returns empty array for empty query', async () => {
            const result = await InventoryService.findItems('');
            expect(result).toEqual([]);
        });

        it('returns matched items from query', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'b1', flavorId: 'f1', flavorName: 'Chocolat', qty: 10 },
            ]));

            const result = await InventoryService.findItems('Choco');
            expect(result).toHaveLength(1);
        });
    });
});
