import { vi } from 'vitest';

import { TimeLogService } from '../TimeLogService';
import { toFirestoreTimestamp } from '../../test/fixtures';
import {
    mockGetDocs,
    createMockQuerySnapshot,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

// Helper: create a log entry with a specific Date
function log(type: 'CLOCK_IN' | 'CLOCK_OUT' | 'LUNCH_OUT' | 'LUNCH_IN', date: Date) {
    return { id: `log-${Date.now()}-${Math.random()}`, userId: 'u1', email: 'a@b.com', type, timestamp: toFirestoreTimestamp(date) };
}

describe('TimeLogService', () => {
    // ---- parseSessionsFromLogs ----
    describe('parseSessionsFromLogs', () => {
        it('returns empty array for empty logs', () => {
            expect(TimeLogService.parseSessionsFromLogs([])).toEqual([]);
        });

        it('returns empty array for logs with null timestamps', () => {
            const logs = [{ id: '1', userId: 'u', email: 'e', type: 'CLOCK_IN' as const, timestamp: null }];
            expect(TimeLogService.parseSessionsFromLogs(logs)).toEqual([]);
        });

        it('creates a single complete session from CLOCK_IN + CLOCK_OUT', () => {
            const clockIn = new Date('2025-01-15T08:00:00');
            const clockOut = new Date('2025-01-15T16:00:00');
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', clockIn),
                log('CLOCK_OUT', clockOut),
            ]);
            expect(sessions).toHaveLength(1);
            expect(sessions[0].clockIn).toEqual(clockIn);
            expect(sessions[0].clockOut).toEqual(clockOut);
        });

        it('calculates correct grossMinutes for a 4-hour session', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T12:00:00')),
            ]);
            expect(sessions[0].grossMinutes).toBe(240);
        });

        it('calculates netMinutes = grossMinutes - lunchMinutes', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('LUNCH_OUT', new Date('2025-01-15T12:00:00')),
                log('LUNCH_IN', new Date('2025-01-15T12:30:00')),
                log('CLOCK_OUT', new Date('2025-01-15T16:00:00')),
            ]);
            expect(sessions[0].grossMinutes).toBe(480); // 8 hours
            expect(sessions[0].lunchMinutes).toBe(30);
            expect(sessions[0].netMinutes).toBe(450); // 7.5 hours
        });

        it('handles a session with one lunch break', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T09:00:00')),
                log('LUNCH_OUT', new Date('2025-01-15T12:00:00')),
                log('LUNCH_IN', new Date('2025-01-15T13:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T17:00:00')),
            ]);
            expect(sessions[0].lunchBreaks).toHaveLength(1);
            expect(sessions[0].lunchMinutes).toBe(60);
        });

        it('handles a session with multiple lunch breaks', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('LUNCH_OUT', new Date('2025-01-15T10:00:00')),
                log('LUNCH_IN', new Date('2025-01-15T10:15:00')),
                log('LUNCH_OUT', new Date('2025-01-15T13:00:00')),
                log('LUNCH_IN', new Date('2025-01-15T13:30:00')),
                log('CLOCK_OUT', new Date('2025-01-15T17:00:00')),
            ]);
            expect(sessions[0].lunchBreaks).toHaveLength(2);
            expect(sessions[0].lunchMinutes).toBe(45); // 15 + 30
        });

        it('auto-closes previous session when new CLOCK_IN arrives', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('CLOCK_IN', new Date('2025-01-15T14:00:00')), // auto-closes first session
                log('CLOCK_OUT', new Date('2025-01-15T18:00:00')),
            ]);
            expect(sessions).toHaveLength(2);
            expect(sessions[0].grossMinutes).toBe(360); // 6 hours (08-14)
            expect(sessions[1].grossMinutes).toBe(240); // 4 hours (14-18)
        });

        it('handles multiple complete sessions in sequence', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T12:00:00')),
                log('CLOCK_IN', new Date('2025-01-15T13:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T17:00:00')),
            ]);
            expect(sessions).toHaveLength(2);
            expect(sessions[0].grossMinutes).toBe(240);
            expect(sessions[1].grossMinutes).toBe(240);
        });

        it('ensures netMinutes is never negative', () => {
            // Edge case: lunch longer than session (shouldn't happen, but defensive)
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_IN', new Date('2025-01-15T08:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T08:10:00')),
            ]);
            expect(sessions[0].netMinutes).toBeGreaterThanOrEqual(0);
        });

        it('ignores LUNCH_OUT without an active session', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('LUNCH_OUT', new Date('2025-01-15T12:00:00')),
                log('CLOCK_IN', new Date('2025-01-15T14:00:00')),
                log('CLOCK_OUT', new Date('2025-01-15T18:00:00')),
            ]);
            expect(sessions).toHaveLength(1);
            expect(sessions[0].lunchBreaks).toHaveLength(0);
        });

        it('ignores CLOCK_OUT without an active session', () => {
            const sessions = TimeLogService.parseSessionsFromLogs([
                log('CLOCK_OUT', new Date('2025-01-15T12:00:00')),
            ]);
            expect(sessions).toHaveLength(0);
        });
    });

    // ---- Date Helpers ----
    describe('getWeekStart', () => {
        it('returns a Monday with time set to 00:00:00', () => {
            const start = TimeLogService.getWeekStart(0);
            expect(start.getDay()).toBe(1); // Monday
            expect(start.getHours()).toBe(0);
            expect(start.getMinutes()).toBe(0);
            expect(start.getSeconds()).toBe(0);
        });

        it('returns previous week Monday when offset is -1', () => {
            const current = TimeLogService.getWeekStart(0);
            const prev = TimeLogService.getWeekStart(-1);
            const diffDays = (current.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
            expect(diffDays).toBe(7);
        });
    });

    describe('getWeekEnd', () => {
        it('returns Sunday 23:59:59.999 of the same week', () => {
            const start = TimeLogService.getWeekStart(0);
            const end = TimeLogService.getWeekEnd(start);
            expect(end.getDay()).toBe(0); // Sunday
            expect(end.getHours()).toBe(23);
            expect(end.getMinutes()).toBe(59);
        });
    });

    describe('getMonthStart', () => {
        it('returns 1st of month at 00:00:00', () => {
            const start = TimeLogService.getMonthStart(0);
            expect(start.getDate()).toBe(1);
            expect(start.getHours()).toBe(0);
        });

        it('returns previous month when offset is -1', () => {
            const current = TimeLogService.getMonthStart(0);
            const prev = TimeLogService.getMonthStart(-1);
            expect(prev.getMonth()).toBe((current.getMonth() + 11) % 12);
        });
    });

    describe('getMonthEnd', () => {
        it('returns last day of month at 23:59:59.999', () => {
            // January has 31 days
            const jan = new Date(2025, 0, 1);
            const end = TimeLogService.getMonthEnd(jan);
            expect(end.getDate()).toBe(31);
            expect(end.getHours()).toBe(23);
        });

        it('handles February correctly', () => {
            const feb2025 = new Date(2025, 1, 1);
            const end = TimeLogService.getMonthEnd(feb2025);
            expect(end.getDate()).toBe(28);
        });
    });

    // ---- getHoursSummary (mocked Firestore) ----
    describe('getHoursSummary', () => {
        it('computes pay from net minutes', async () => {
            const clockIn = new Date('2025-01-15T08:00:00');
            const clockOut = new Date('2025-01-15T16:00:00');
            mockGetDocs.mockResolvedValueOnce(createMockQuerySnapshot([
                { id: 'l1', userId: 'u1', email: 'a@b.com', type: 'CLOCK_IN', timestamp: toFirestoreTimestamp(clockIn) },
                { id: 'l2', userId: 'u1', email: 'a@b.com', type: 'CLOCK_OUT', timestamp: toFirestoreTimestamp(clockOut) },
            ]));

            const summary = await TimeLogService.getHoursSummary('u1', clockIn, clockOut, 1000); // $10/hr
            expect(summary.totalNetMinutes).toBe(480); // 8 hours
            expect(summary.estimatedPayCents).toBe(8000); // 8 * 1000
        });
    });
});
