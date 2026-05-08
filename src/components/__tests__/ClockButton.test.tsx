import { vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ClockButton from '../ClockButton';

const mockClockInOut = vi.fn();
const mockStartLunch = vi.fn();
const mockEndLunch = vi.fn();

vi.mock('../../context/UserContext', () => ({
    useUser: vi.fn(() => ({
        userProfile: null,
        clockInOut: mockClockInOut,
        startLunch: mockStartLunch,
        endLunch: mockEndLunch,
    })),
}));

// We need to re-import to change the mock per test
import { useUser } from '../../context/UserContext';

beforeEach(() => { vi.clearAllMocks(); });

describe('ClockButton', () => {
    it('renders nothing when no userProfile', () => {
        vi.mocked(useUser).mockReturnValueOnce({
            userProfile: null,
            loadingProfile: false,
            clockInOut: mockClockInOut,
            startLunch: mockStartLunch,
            endLunch: mockEndLunch,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
        });

        const { container } = render(<ClockButton />);
        expect(container.innerHTML).toBe('');
    });

    it('shows "Pointer" when not clocked in', () => {
        vi.mocked(useUser).mockReturnValueOnce({
            userProfile: { points: 0, isClockedIn: false, isOnLunch: false },
            loadingProfile: false,
            clockInOut: mockClockInOut,
            startLunch: mockStartLunch,
            endLunch: mockEndLunch,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
        });

        render(<ClockButton />);
        expect(screen.getByText('Pointer')).toBeDefined();
    });

    it('shows "Pause" and "Fin Quart" when clocked in and working', () => {
        vi.mocked(useUser).mockReturnValueOnce({
            userProfile: { points: 0, isClockedIn: true, isOnLunch: false },
            loadingProfile: false,
            clockInOut: mockClockInOut,
            startLunch: mockStartLunch,
            endLunch: mockEndLunch,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
        });

        render(<ClockButton />);
        expect(screen.getByText('Pause')).toBeDefined();
        expect(screen.getByText('Fin Quart')).toBeDefined();
    });

    it('shows "Fin Pause" when on lunch', () => {
        vi.mocked(useUser).mockReturnValueOnce({
            userProfile: { points: 0, isClockedIn: true, isOnLunch: true },
            loadingProfile: false,
            clockInOut: mockClockInOut,
            startLunch: mockStartLunch,
            endLunch: mockEndLunch,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
        });

        render(<ClockButton />);
        expect(screen.getByText('Fin Pause')).toBeDefined();
    });

    it('calls clockInOut when "Pointer" is clicked', () => {
        vi.mocked(useUser).mockReturnValueOnce({
            userProfile: { points: 0, isClockedIn: false, isOnLunch: false },
            loadingProfile: false,
            clockInOut: mockClockInOut,
            startLunch: mockStartLunch,
            endLunch: mockEndLunch,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
        });

        render(<ClockButton />);
        fireEvent.click(screen.getByText('Pointer'));
        expect(mockClockInOut).toHaveBeenCalledOnce();
    });
});
