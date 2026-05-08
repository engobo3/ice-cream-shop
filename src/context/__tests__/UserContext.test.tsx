import { vi } from 'vitest';

import { render, act } from '@testing-library/react';
import { UserProvider, useUser } from '../UserContext';
import {
    mockOnSnapshot, mockUpdateDoc, mockSetDoc, mockAddDoc, mockIncrement,
} from '../../test/firebaseMocks';

// Mock AuthContext
const mockCurrentUser = { uid: 'user-1', email: 'test@test.com' };
vi.mock('../AuthContext', () => ({
    useAuth: vi.fn(() => ({ currentUser: mockCurrentUser, loading: false })),
}));

beforeEach(() => { vi.clearAllMocks(); });

// Helper: simulate onSnapshot for user profile
function setupUserSnapshot(data: Record<string, unknown>) {
    mockOnSnapshot.mockImplementation((_ref: unknown, cb: (snap: { exists: () => boolean; data: () => typeof data }) => void) => {
        cb({ exists: () => true, data: () => data });
        return vi.fn();
    });
}

describe('UserContext', () => {
    describe('addPoints', () => {
        it('calls updateDoc with increment', async () => {
            setupUserSnapshot({ points: 100, tier: 'Bronze', role: 'customer' });
            mockUpdateDoc.mockResolvedValue(undefined);

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            await act(async () => {
                await hook!.addPoints(50);
            });

            expect(mockUpdateDoc).toHaveBeenCalled();
            expect(mockIncrement).toHaveBeenCalledWith(50);
        });
    });

    describe('redeemPoints', () => {
        it('returns false when points < amount', async () => {
            setupUserSnapshot({ points: 20, tier: 'Bronze', role: 'customer' });

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            let result: boolean | undefined;
            await act(async () => {
                result = await hook!.redeemPoints(50);
            });

            expect(result).toBe(false);
            expect(mockUpdateDoc).not.toHaveBeenCalled();
        });

        it('calls updateDoc with negative increment on success', async () => {
            setupUserSnapshot({ points: 100, tier: 'Bronze', role: 'customer' });
            mockUpdateDoc.mockResolvedValue(undefined);

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            let result: boolean | undefined;
            await act(async () => {
                result = await hook!.redeemPoints(50);
            });

            expect(result).toBe(true);
            expect(mockIncrement).toHaveBeenCalledWith(-50);
        });
    });

    describe('clockInOut', () => {
        it('creates CLOCK_IN log when not clocked in', async () => {
            setupUserSnapshot({ points: 0, isClockedIn: false, role: 'employee' });
            mockAddDoc.mockResolvedValue({ id: 'log-1' });
            mockUpdateDoc.mockResolvedValue(undefined);

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            await act(async () => {
                await hook!.clockInOut();
            });

            expect(mockAddDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ type: 'CLOCK_IN', userId: 'user-1' })
            );
        });

        it('creates CLOCK_OUT log when clocked in', async () => {
            setupUserSnapshot({ points: 0, isClockedIn: true, role: 'employee' });
            mockAddDoc.mockResolvedValue({ id: 'log-1' });
            mockUpdateDoc.mockResolvedValue(undefined);

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            await act(async () => {
                await hook!.clockInOut();
            });

            expect(mockAddDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ type: 'CLOCK_OUT', userId: 'user-1' })
            );
        });
    });

    describe('startLunch', () => {
        it('creates LUNCH_OUT log when clocked in', async () => {
            setupUserSnapshot({ points: 0, isClockedIn: true, isOnLunch: false, role: 'employee' });
            mockAddDoc.mockResolvedValue({ id: 'log-1' });
            mockUpdateDoc.mockResolvedValue(undefined);

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            await act(async () => {
                await hook!.startLunch();
            });

            expect(mockAddDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ type: 'LUNCH_OUT' })
            );
        });

        it('does nothing when not clocked in', async () => {
            setupUserSnapshot({ points: 0, isClockedIn: false, role: 'employee' });

            let hook: ReturnType<typeof useUser>;
            function Grabber() { hook = useUser(); return null; }

            await act(async () => {
                render(<UserProvider><Grabber /></UserProvider>);
            });

            await act(async () => {
                await hook!.startLunch();
            });

            expect(mockAddDoc).not.toHaveBeenCalled();
        });
    });
});
