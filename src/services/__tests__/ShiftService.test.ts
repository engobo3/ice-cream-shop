import { vi } from 'vitest';

import { ShiftService } from '../ShiftService';
import {
    mockGetDocs, mockAddDoc, mockDeleteDoc,
    createMockQuerySnapshot,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

describe('ShiftService', () => {
    describe('getByDate', () => {
        it('returns mapped shifts from query', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 's1', userId: 'u1', email: 'a@b.com', date: '2025-01-15', role: 'employee' },
            ]));

            const result = await ShiftService.getByDate('2025-01-15');
            expect(result).toHaveLength(1);
            expect(result[0].id).toBe('s1');
        });
    });

    describe('getByDateRange', () => {
        it('returns shifts within range', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 's1', date: '2025-01-15' },
                { id: 's2', date: '2025-01-16' },
            ]));

            const result = await ShiftService.getByDateRange('2025-01-15', '2025-01-20');
            expect(result).toHaveLength(2);
        });
    });

    describe('getStaffUsers', () => {
        it('returns mapped staff users', async () => {
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'u1', email: 'emp@test.com', role: 'employee', name: 'Jean' },
                { id: 'u2', email: 'mgr@test.com', role: 'manager', name: 'Marie' },
            ]));

            const result = await ShiftService.getStaffUsers();
            expect(result).toHaveLength(2);
            expect(result[0].email).toBe('emp@test.com');
            expect(result[1].role).toBe('manager');
        });
    });

    describe('create', () => {
        it('creates shift document and returns ID', async () => {
            // No existing shifts (duplicate check)
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([]));
            mockAddDoc.mockResolvedValueOnce({ id: 'new-shift-id' });

            const id = await ShiftService.create({
                userId: 'u1', email: 'a@b.com', date: '2025-01-15',
                role: 'employee', createdBy: 'manager-1',
            });

            expect(id).toBe('new-shift-id');
        });

        it('throws on duplicate (same userId + date)', async () => {
            // Existing shift found
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'existing', userId: 'u1', date: '2025-01-15' },
            ]));

            await expect(
                ShiftService.create({
                    userId: 'u1', email: 'a@b.com', date: '2025-01-15',
                    role: 'employee', createdBy: 'manager-1',
                })
            ).rejects.toThrow('Cet employé est déjà programmé pour cette date.');
        });
    });

    describe('delete', () => {
        it('calls deleteDoc', async () => {
            mockDeleteDoc.mockResolvedValueOnce(undefined);
            await ShiftService.delete('shift-123');
            expect(mockDeleteDoc).toHaveBeenCalledOnce();
        });
    });
});
