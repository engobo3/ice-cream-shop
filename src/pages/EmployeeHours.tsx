import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';
import { TimeLogService } from '../services/TimeLogService';
import type { WorkSession, HoursSummary } from '../services/TimeLogService';

const DAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

function formatMinutes(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `${h}h ${m.toString().padStart(2, '0')}m`;
}

function formatCents(cents: number): string {
    return `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $`;
}

function formatTime(date: Date): string {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date): string {
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

// Group sessions by day of the month
function groupSessionsByDay(sessions: WorkSession[]): Map<number, WorkSession[]> {
    const days = new Map<number, WorkSession[]>();
    for (const s of sessions) {
        const dayOfMonth = s.clockIn.getDate();
        if (!days.has(dayOfMonth)) days.set(dayOfMonth, []);
        days.get(dayOfMonth)!.push(s);
    }
    return days;
}

const EmployeeHours: React.FC = () => {
    const { currentUser } = useAuth();
    const { userProfile } = useUser();
    const [monthOffset, setMonthOffset] = useState(0);
    const [todaySummary, setTodaySummary] = useState<HoursSummary | null>(null);
    const [monthSummary, setMonthSummary] = useState<HoursSummary | null>(null);
    const [loading, setLoading] = useState(true);

    const monthlySalary = userProfile?.monthlySalary || 0;

    useEffect(() => {
        if (!currentUser) return;
        setLoading(true);

        const load = async () => {
            try {
                const [today, month] = await Promise.all([
                    TimeLogService.getTodaySummary(currentUser.uid, 0),
                    TimeLogService.getMonthSummary(currentUser.uid, 0, monthOffset),
                ]);
                setTodaySummary(today);
                setMonthSummary(month);
            } catch (err) {
                console.error('Error loading hours:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [currentUser, monthOffset]);

    const monthStart = TimeLogService.getMonthStart(monthOffset);
    const monthLabel = `${MONTHS_FR[monthStart.getMonth()]} ${monthStart.getFullYear()}`;

    const dayGroups = monthSummary ? groupSessionsByDay(monthSummary.sessions) : new Map();

    // Get days that had work sessions, sorted
    const workedDays = Array.from(dayGroups.keys()).sort((a, b) => a - b);

    if (loading) return <div className="container section-padding">Chargement...</div>;

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '2rem' }}>Mes Heures & Paie</h1>

            {/* Salary warning */}
            {monthlySalary === 0 && (
                <div style={{
                    padding: '0.75rem 1rem',
                    backgroundColor: '#fff3cd',
                    border: '1px solid #ffc107',
                    borderRadius: '8px',
                    marginBottom: '1.5rem',
                    color: '#856404'
                }}>
                    Salaire mensuel non défini. Contactez votre gérant pour le configurer.
                </div>
            )}

            {/* Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                {/* Today */}
                <div style={{ background: 'white', borderRadius: '8px', padding: '1.25rem', borderLeft: '4px solid #28a745', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.5rem' }}>Aujourd'hui</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                        {todaySummary ? formatMinutes(todaySummary.totalNetMinutes) : '—'}
                    </div>
                </div>

                {/* This Month Hours */}
                <div style={{ background: 'white', borderRadius: '8px', padding: '1.25rem', borderLeft: '4px solid #007bff', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.5rem' }}>
                        Heures {monthLabel}
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                        {monthSummary ? formatMinutes(monthSummary.totalNetMinutes) : '—'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#888', marginTop: '0.25rem' }}>
                        {workedDays.length} jour{workedDays.length > 1 ? 's' : ''} travaillé{workedDays.length > 1 ? 's' : ''}
                    </div>
                </div>

                {/* Monthly Salary */}
                <div style={{ background: 'white', borderRadius: '8px', padding: '1.25rem', borderLeft: '4px solid var(--color-primary, #D35400)', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.5rem' }}>Salaire Mensuel</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                        {monthlySalary > 0 ? formatCents(monthlySalary) : 'Non défini'}
                    </div>
                </div>
            </div>

            {/* Month Navigator */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <button onClick={() => setMonthOffset(m => m - 1)} className="btn btn-outline" style={{ padding: '0.4rem 0.8rem' }}>
                    ← Précédent
                </button>
                <span style={{ fontWeight: 600, fontSize: '1.1rem' }}>{monthLabel}</span>
                <button
                    onClick={() => setMonthOffset(m => Math.min(m + 1, 0))}
                    className="btn btn-outline"
                    style={{ padding: '0.4rem 0.8rem' }}
                    disabled={monthOffset >= 0}
                >
                    Suivant →
                </button>
            </div>

            {/* Monthly Breakdown Table */}
            <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', marginBottom: '2rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '550px' }}>
                    <thead>
                        <tr style={{ backgroundColor: '#f8f9fa', textAlign: 'left' }}>
                            <th style={{ padding: '0.75rem' }}>Date</th>
                            <th style={{ padding: '0.75rem' }}>Arrivée</th>
                            <th style={{ padding: '0.75rem' }}>Départ</th>
                            <th style={{ padding: '0.75rem' }}>Pause</th>
                            <th style={{ padding: '0.75rem' }}>Heures Nettes</th>
                        </tr>
                    </thead>
                    <tbody>
                        {workedDays.length === 0 ? (
                            <tr>
                                <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>
                                    Aucun pointage pour ce mois.
                                </td>
                            </tr>
                        ) : (
                            <>
                                {workedDays.map(dayNum => {
                                    const daySessions = dayGroups.get(dayNum) || [];
                                    const dayDate = new Date(monthStart.getFullYear(), monthStart.getMonth(), dayNum);
                                    const isToday = new Date().toDateString() === dayDate.toDateString();
                                    const dayName = DAYS_FR[dayDate.getDay() === 0 ? 6 : dayDate.getDay() - 1];
                                    const netMin = daySessions.reduce((s: number, x: WorkSession) => s + x.netMinutes, 0);
                                    const lunchMin = daySessions.reduce((s: number, x: WorkSession) => s + x.lunchMinutes, 0);

                                    return (
                                        <tr key={dayNum} style={{
                                            borderBottom: '1px solid #eee',
                                            backgroundColor: isToday ? '#f0f9ff' : undefined,
                                        }}>
                                            <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                                                {dayName} {formatDate(dayDate)}
                                                {isToday && <span style={{ color: '#007bff', fontSize: '0.75rem', marginLeft: '0.5rem' }}>Aujourd'hui</span>}
                                            </td>
                                            <td style={{ padding: '0.75rem' }}>
                                                {formatTime(daySessions[0].clockIn)}
                                            </td>
                                            <td style={{ padding: '0.75rem' }}>
                                                {daySessions[daySessions.length - 1].clockOut
                                                    ? formatTime(daySessions[daySessions.length - 1].clockOut!)
                                                    : <span style={{ color: '#28a745', fontStyle: 'italic' }}>En cours</span>}
                                            </td>
                                            <td style={{ padding: '0.75rem' }}>
                                                {lunchMin > 0 ? formatMinutes(lunchMin) : '—'}
                                            </td>
                                            <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                                                {formatMinutes(netMin)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {/* Totals Row */}
                                <tr style={{ backgroundColor: '#f8f9fa', fontWeight: 700 }}>
                                    <td style={{ padding: '0.75rem' }}>Total du Mois</td>
                                    <td style={{ padding: '0.75rem' }}></td>
                                    <td style={{ padding: '0.75rem' }}></td>
                                    <td style={{ padding: '0.75rem' }}>
                                        {monthSummary && monthSummary.totalLunchMinutes > 0 ? formatMinutes(monthSummary.totalLunchMinutes) : '—'}
                                    </td>
                                    <td style={{ padding: '0.75rem' }}>
                                        {monthSummary ? formatMinutes(monthSummary.totalNetMinutes) : '—'}
                                    </td>
                                </tr>
                            </>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Session History */}
            {monthSummary && monthSummary.sessions.length > 0 && (
                <div>
                    <h3 style={{ marginBottom: '1rem' }}>Historique des Pointages</h3>
                    <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ backgroundColor: '#f8f9fa', textAlign: 'left' }}>
                                    <th style={{ padding: '0.75rem' }}>Date</th>
                                    <th style={{ padding: '0.75rem' }}>Arrivée</th>
                                    <th style={{ padding: '0.75rem' }}>Pauses</th>
                                    <th style={{ padding: '0.75rem' }}>Départ</th>
                                    <th style={{ padding: '0.75rem' }}>Durée Nette</th>
                                </tr>
                            </thead>
                            <tbody>
                                {monthSummary.sessions.map((session, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid #eee' }}>
                                        <td style={{ padding: '0.75rem' }}>
                                            {session.clockIn.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>
                                            <span style={{ ...badgeStyle, backgroundColor: '#28a745' }}>
                                                {formatTime(session.clockIn)}
                                            </span>
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>
                                            {session.lunchBreaks.length > 0
                                                ? session.lunchBreaks.map((b, bi) => (
                                                    <span key={bi} style={{ marginRight: '0.5rem' }}>
                                                        <span style={{ ...badgeStyle, backgroundColor: '#fd7e14' }}>
                                                            {formatTime(b.start)}
                                                        </span>
                                                        {' → '}
                                                        <span style={{ ...badgeStyle, backgroundColor: '#007bff' }}>
                                                            {b.end ? formatTime(b.end) : 'En cours'}
                                                        </span>
                                                    </span>
                                                ))
                                                : '—'}
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>
                                            {session.clockOut
                                                ? <span style={{ ...badgeStyle, backgroundColor: '#dc3545' }}>{formatTime(session.clockOut)}</span>
                                                : <span style={{ color: '#28a745', fontStyle: 'italic' }}>En cours</span>}
                                        </td>
                                        <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                                            {formatMinutes(session.netMinutes)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

const badgeStyle: React.CSSProperties = {
    padding: '2px 8px',
    borderRadius: '4px',
    color: 'white',
    fontSize: '0.8rem',
    fontWeight: 600,
};

export default EmployeeHours;
