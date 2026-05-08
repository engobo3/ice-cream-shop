import { collection, query, where, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';

interface TimeLog {
    id: string;
    userId: string;
    email: string;
    type: 'CLOCK_IN' | 'CLOCK_OUT' | 'LUNCH_OUT' | 'LUNCH_IN';
    timestamp: { seconds: number; nanoseconds: number } | null;
}

interface LunchBreak {
    start: Date;
    end: Date | null;
}

export interface WorkSession {
    clockIn: Date;
    clockOut: Date | null;
    lunchBreaks: LunchBreak[];
    grossMinutes: number;
    lunchMinutes: number;
    netMinutes: number;
}

export interface HoursSummary {
    sessions: WorkSession[];
    totalNetMinutes: number;
    totalGrossMinutes: number;
    totalLunchMinutes: number;
    estimatedPayCents: number;
}

function toDate(ts: { seconds: number; nanoseconds: number } | null): Date | null {
    if (!ts || !ts.seconds) return null;
    return new Date(ts.seconds * 1000);
}

function getWeekStart(weekOffset: number = 0): Date {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Sun, 1=Mon
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset + (weekOffset * 7));
    monday.setHours(0, 0, 0, 0);
    return monday;
}

function getWeekEnd(weekStart: Date): Date {
    const sunday = new Date(weekStart);
    sunday.setDate(weekStart.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    return sunday;
}

function getMonthStart(monthOffset: number = 0): Date {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

function getMonthEnd(monthStart: Date): Date {
    const d = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
    d.setHours(23, 59, 59, 999);
    return d;
}

function parseSessionsFromLogs(logs: TimeLog[]): WorkSession[] {
    const sessions: WorkSession[] = [];
    let current: WorkSession | null = null;

    for (const log of logs) {
        const date = toDate(log.timestamp);
        if (!date) continue;

        switch (log.type) {
            case 'CLOCK_IN':
                // Close any unclosed previous session
                if (current && !current.clockOut) {
                    current.clockOut = date;
                    finalize(current);
                }
                current = {
                    clockIn: date,
                    clockOut: null,
                    lunchBreaks: [],
                    grossMinutes: 0,
                    lunchMinutes: 0,
                    netMinutes: 0,
                };
                sessions.push(current);
                break;

            case 'LUNCH_OUT':
                if (current && !current.clockOut) {
                    current.lunchBreaks.push({ start: date, end: null });
                }
                break;

            case 'LUNCH_IN':
                if (current && !current.clockOut) {
                    const openBreak = current.lunchBreaks.find(b => !b.end);
                    if (openBreak) {
                        openBreak.end = date;
                    }
                }
                break;

            case 'CLOCK_OUT':
                if (current && !current.clockOut) {
                    current.clockOut = date;
                    finalize(current);
                    current = null;
                }
                break;
        }
    }

    // If still clocked in, use now as provisional
    if (current && !current.clockOut) {
        finalize(current, new Date());
    }

    return sessions;
}

function finalize(session: WorkSession, provisionalEnd?: Date) {
    const end = session.clockOut || provisionalEnd || new Date();
    session.grossMinutes = (end.getTime() - session.clockIn.getTime()) / 60000;

    session.lunchMinutes = session.lunchBreaks.reduce((total, b) => {
        const bEnd = b.end || provisionalEnd || new Date();
        return total + (bEnd.getTime() - b.start.getTime()) / 60000;
    }, 0);

    session.netMinutes = Math.max(0, session.grossMinutes - session.lunchMinutes);
}

export const TimeLogService = {
    async getLogsForUser(userId: string, startDate: Date, endDate: Date): Promise<TimeLog[]> {
        const q = query(
            collection(db, 'time_logs'),
            where('userId', '==', userId),
            where('timestamp', '>=', Timestamp.fromDate(startDate)),
            where('timestamp', '<=', Timestamp.fromDate(endDate)),
            orderBy('timestamp', 'asc')
        );
        const snap = await getDocs(q);
        return snap.docs.map(d => ({ id: d.id, ...d.data() } as TimeLog));
    },

    parseSessionsFromLogs,

    async getHoursSummary(userId: string, startDate: Date, endDate: Date, hourlyRateCents: number): Promise<HoursSummary> {
        const logs = await this.getLogsForUser(userId, startDate, endDate);
        const sessions = parseSessionsFromLogs(logs);

        const totalNetMinutes = sessions.reduce((s, x) => s + x.netMinutes, 0);
        const totalGrossMinutes = sessions.reduce((s, x) => s + x.grossMinutes, 0);
        const totalLunchMinutes = sessions.reduce((s, x) => s + x.lunchMinutes, 0);
        const estimatedPayCents = Math.round((totalNetMinutes / 60) * hourlyRateCents);

        return { sessions, totalNetMinutes, totalGrossMinutes, totalLunchMinutes, estimatedPayCents };
    },

    async getTodaySummary(userId: string, hourlyRateCents: number): Promise<HoursSummary> {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        return this.getHoursSummary(userId, start, end, hourlyRateCents);
    },

    async getWeekSummary(userId: string, hourlyRateCents: number, weekOffset: number = 0): Promise<HoursSummary> {
        const start = getWeekStart(weekOffset);
        const end = getWeekEnd(start);
        return this.getHoursSummary(userId, start, end, hourlyRateCents);
    },

    async getMonthSummary(userId: string, hourlyRateCents: number, monthOffset: number = 0): Promise<HoursSummary> {
        const start = getMonthStart(monthOffset);
        const end = getMonthEnd(start);
        return this.getHoursSummary(userId, start, end, hourlyRateCents);
    },

    getWeekStart,
    getWeekEnd,
    getMonthStart,
    getMonthEnd,
};
