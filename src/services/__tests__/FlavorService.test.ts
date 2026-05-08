import { vi } from 'vitest';

import { FlavorService } from '../FlavorService';
import {
    mockGetDocs, mockAddDoc, mockUpdateDoc,
    createMockQuerySnapshot,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

describe('FlavorService', () => {
    describe('getAll', () => {
        it('returns all flavors from snapshot', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'f1', name: 'Chocolat', price: 300, active: true },
                { id: 'f2', name: 'Vanille', price: 300, active: false },
            ]));

            const result = await FlavorService.getAll();
            expect(result).toHaveLength(2);
            expect(result[0].id).toBe('f1');
            expect(result[0].name).toBe('Chocolat');
        });

        it('maps doc.id into returned objects', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'abc123', name: 'Test' },
            ]));

            const result = await FlavorService.getAll();
            expect(result[0].id).toBe('abc123');
        });

        it('returns empty array when no documents', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([]));
            const result = await FlavorService.getAll();
            expect(result).toEqual([]);
        });
    });

    describe('getActive', () => {
        it('returns flavors from query result', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'f1', name: 'Chocolat', price: 300, active: true },
            ]));

            const result = await FlavorService.getActive();
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Chocolat');
        });
    });

    describe('add', () => {
        it('returns document ID on success', async () => {
            mockAddDoc.mockResolvedValueOnce({ id: 'new-flavor-id' });

            const id = await FlavorService.add({
                name: 'Mangue',
                price: 350,
                popular: false,
                stock: 0,
                active: true,
            });

            expect(id).toBe('new-flavor-id');
            expect(mockAddDoc).toHaveBeenCalledOnce();
        });

        it('rejects invalid data (missing name)', async () => {
            await expect(
                FlavorService.add({ name: '', price: 300, popular: false, stock: 0, active: true })
            ).rejects.toThrow();
        });
    });

    describe('update', () => {
        it('calls updateDoc with correct ref and partial data', async () => {
            mockUpdateDoc.mockResolvedValueOnce(undefined);
            await FlavorService.update('f1', { price: 400 });
            expect(mockUpdateDoc).toHaveBeenCalledWith(expect.anything(), { price: 400 });
        });
    });
});
