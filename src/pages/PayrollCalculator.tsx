import React, { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { TimeLogService } from '../services/TimeLogService';
import type { HoursSummary } from '../services/TimeLogService';

const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

interface StaffPayroll {
    id: string;
    email: string;
    name?: string;
    role: string;
    monthlySalary: number; // cents
    hours: HoursSummary | null;
    daysWorked: number;
    bonus: number; // cents, editable
    deduction: number; // cents, editable
    netPay: number; // cents
}

function formatCents(cents: number): string {
    return `$${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}`;
}

function formatMinutes(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `${h}h ${m.toString().padStart(2, '0')}m`;
}

const PayrollCalculator: React.FC = () => {
    const [monthOffset, setMonthOffset] = useState(0);
    const [staffPayroll, setStaffPayroll] = useState<StaffPayroll[]>([]);
    const [loading, setLoading] = useState(true);
    const [confirmed, setConfirmed] = useState(false);

    const monthStart = TimeLogService.getMonthStart(monthOffset);
    const monthLabel = `${MONTHS_FR[monthStart.getMonth()]} ${monthStart.getFullYear()}`;

    const loadPayroll = async () => {
        setLoading(true);
        try {
            // Load all staff users
            const usersSnap = await getDocs(collection(db, 'users'));
            const staff = usersSnap.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .filter((u: any) => u.role === 'employee' || u.role === 'manager');

            // Load hours for each staff member
            const start = TimeLogService.getMonthStart(monthOffset);
            const end = TimeLogService.getMonthEnd(start);

            const payrollData: StaffPayroll[] = await Promise.all(
                staff.map(async (s: any) => {
                    let hours: HoursSummary | null = null;
                    try {
                        hours = await TimeLogService.getHoursSummary(s.id, start, end, 0);
                    } catch { /* ignore index errors on first run */ }

                    // Count distinct days worked
                    const daysWorked = hours
                        ? new Set(hours.sessions.map(sess => sess.clockIn.toDateString())).size
                        : 0;

                    const salary = s.monthlySalary || 0;

                    return {
                        id: s.id,
                        email: s.email || s.id,
                        name: s.name,
                        role: s.role,
                        monthlySalary: salary,
                        hours,
                        daysWorked,
                        bonus: 0,
                        deduction: 0,
                        netPay: salary,
                    };
                })
            );

            setStaffPayroll(payrollData);
        } catch (err) {
            console.error('Error loading payroll:', err);
        }
        setLoading(false);
    };

    useEffect(() => {
        void loadPayroll();
        setConfirmed(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- loadPayroll is recreated every render; monthOffset is the real trigger
    }, [monthOffset]);

    const updateBonus = (id: string, bonus: number) => {
        setStaffPayroll(prev => prev.map(s =>
            s.id === id ? { ...s, bonus, netPay: s.monthlySalary + bonus - s.deduction } : s
        ));
    };

    const updateDeduction = (id: string, deduction: number) => {
        setStaffPayroll(prev => prev.map(s =>
            s.id === id ? { ...s, deduction, netPay: s.monthlySalary + s.bonus - deduction } : s
        ));
    };

    // Totals
    const totalSalary = staffPayroll.reduce((s, p) => s + p.monthlySalary, 0);
    const totalBonus = staffPayroll.reduce((s, p) => s + p.bonus, 0);
    const totalDeduction = staffPayroll.reduce((s, p) => s + p.deduction, 0);
    const totalNet = staffPayroll.reduce((s, p) => s + p.netPay, 0);
    const totalHours = staffPayroll.reduce((s, p) => s + (p.hours?.totalNetMinutes || 0), 0);

    if (loading) return <div className="container section-padding">Chargement de la paie...</div>;

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '0.5rem' }}>Calculateur de Paie</h1>
            <p style={{ color: '#666', marginBottom: '2rem' }}>Préparez la paie mensuelle de votre équipe.</p>

            {/* Month Navigator */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <button onClick={() => setMonthOffset(m => m - 1)} className="btn btn-outline" style={{ padding: '0.4rem 0.8rem' }}>
                    ← Précédent
                </button>
                <span style={{ fontWeight: 700, fontSize: '1.2rem' }}>{monthLabel}</span>
                <button
                    onClick={() => setMonthOffset(m => Math.min(m + 1, 0))}
                    className="btn btn-outline"
                    style={{ padding: '0.4rem 0.8rem' }}
                    disabled={monthOffset >= 0}
                >
                    Suivant →
                </button>
            </div>

            {/* Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                <div style={summaryCard}>
                    <div style={{ fontSize: '0.8rem', color: '#666' }}>Effectif</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{staffPayroll.length}</div>
                    <div style={{ fontSize: '0.75rem', color: '#888' }}>employé{staffPayroll.length > 1 ? 's' : ''}</div>
                </div>
                <div style={summaryCard}>
                    <div style={{ fontSize: '0.8rem', color: '#666' }}>Total Heures</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatMinutes(totalHours)}</div>
                </div>
                <div style={summaryCard}>
                    <div style={{ fontSize: '0.8rem', color: '#666' }}>Salaires Bruts</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#007bff' }}>{formatCents(totalSalary)}</div>
                </div>
                <div style={{ ...summaryCard, borderLeft: '4px solid #28a745' }}>
                    <div style={{ fontSize: '0.8rem', color: '#666' }}>Total Net à Payer</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#28a745' }}>{formatCents(totalNet)}</div>
                </div>
            </div>

            {/* Payroll Table */}
            <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', marginBottom: '2rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '800px' }}>
                    <thead>
                        <tr style={{ backgroundColor: '#f8f9fa', textAlign: 'left', fontSize: '0.85rem' }}>
                            <th style={thStyle}>Employé</th>
                            <th style={thStyle}>Jours</th>
                            <th style={thStyle}>Heures</th>
                            <th style={thStyle}>Salaire Base</th>
                            <th style={thStyle}>Primes</th>
                            <th style={thStyle}>Déductions</th>
                            <th style={thStyle}>Net à Payer</th>
                        </tr>
                    </thead>
                    <tbody>
                        {staffPayroll.length === 0 ? (
                            <tr>
                                <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>
                                    Aucun employé trouvé.
                                </td>
                            </tr>
                        ) : (
                            <>
                                {staffPayroll.map(p => (
                                    <tr key={p.id} style={{ borderBottom: '1px solid #eee' }}>
                                        <td style={tdStyle}>
                                            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{p.name || p.email}</div>
                                            <span style={{
                                                fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px',
                                                backgroundColor: p.role === 'manager' ? '#fd7e14' : '#0d6efd', color: 'white'
                                            }}>
                                                {p.role}
                                            </span>
                                        </td>
                                        <td style={tdStyle}>
                                            <span style={{ fontWeight: 600 }}>{p.daysWorked}</span>
                                            <span style={{ fontSize: '0.75rem', color: '#888' }}> j</span>
                                        </td>
                                        <td style={tdStyle}>
                                            {p.hours ? formatMinutes(p.hours.totalNetMinutes) : '—'}
                                            {p.hours && p.hours.totalLunchMinutes > 0 && (
                                                <div style={{ fontSize: '0.7rem', color: '#fd7e14' }}>
                                                    dont {formatMinutes(p.hours.totalLunchMinutes)} pause
                                                </div>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            {p.monthlySalary > 0 ? (
                                                <span style={{ fontWeight: 600 }}>{formatCents(p.monthlySalary)}</span>
                                            ) : (
                                                <span style={{ color: '#dc3545', fontSize: '0.8rem' }}>Non défini</span>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                                <span style={{ fontSize: '0.8rem', color: '#888' }}>$</span>
                                                <input
                                                    type="number"
                                                    defaultValue={0}
                                                    min={0}
                                                    onChange={(e) => updateBonus(p.id, Math.round(parseFloat(e.target.value || '0') * 100))}
                                                    style={inputStyle}
                                                />
                                            </div>
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                                <span style={{ fontSize: '0.8rem', color: '#888' }}>$</span>
                                                <input
                                                    type="number"
                                                    defaultValue={0}
                                                    min={0}
                                                    onChange={(e) => updateDeduction(p.id, Math.round(parseFloat(e.target.value || '0') * 100))}
                                                    style={inputStyle}
                                                />
                                            </div>
                                        </td>
                                        <td style={{ ...tdStyle, fontWeight: 700, color: '#28a745', fontSize: '1rem' }}>
                                            {formatCents(p.netPay)}
                                        </td>
                                    </tr>
                                ))}

                                {/* Totals Row */}
                                <tr style={{ backgroundColor: '#f8f9fa', fontWeight: 700, borderTop: '2px solid #dee2e6' }}>
                                    <td style={tdStyle}>TOTAL</td>
                                    <td style={tdStyle}></td>
                                    <td style={tdStyle}>{formatMinutes(totalHours)}</td>
                                    <td style={tdStyle}>{formatCents(totalSalary)}</td>
                                    <td style={{ ...tdStyle, color: '#28a745' }}>{totalBonus > 0 ? `+${formatCents(totalBonus)}` : '—'}</td>
                                    <td style={{ ...tdStyle, color: '#dc3545' }}>{totalDeduction > 0 ? `-${formatCents(totalDeduction)}` : '—'}</td>
                                    <td style={{ ...tdStyle, color: '#28a745', fontSize: '1.1rem' }}>{formatCents(totalNet)}</td>
                                </tr>
                            </>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <button
                    onClick={() => {
                        setConfirmed(true);
                        alert(`Paie de ${monthLabel} confirmée.\nTotal net: ${formatCents(totalNet)}\n${staffPayroll.length} employé(s)`);
                    }}
                    className="btn btn-primary"
                    style={{ padding: '0.75rem 2rem' }}
                    disabled={confirmed || staffPayroll.length === 0}
                >
                    {confirmed ? 'Paie Confirmée' : 'Confirmer la Paie'}
                </button>
                <button
                    onClick={() => window.print()}
                    className="btn btn-outline"
                    style={{ padding: '0.75rem 2rem' }}
                >
                    Imprimer
                </button>
            </div>

            {confirmed && (
                <div style={{
                    marginTop: '1.5rem',
                    padding: '1rem',
                    backgroundColor: '#d4edda',
                    border: '1px solid #c3e6cb',
                    borderRadius: '8px',
                    color: '#155724'
                }}>
                    Paie de <strong>{monthLabel}</strong> confirmée. Total net: <strong>{formatCents(totalNet)}</strong> pour {staffPayroll.length} employé{staffPayroll.length > 1 ? 's' : ''}.
                </div>
            )}
        </div>
    );
};

const summaryCard: React.CSSProperties = {
    background: 'white',
    borderRadius: '8px',
    padding: '1.25rem',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    textAlign: 'center',
};

const thStyle: React.CSSProperties = {
    padding: '0.75rem',
    fontWeight: 600,
};

const tdStyle: React.CSSProperties = {
    padding: '0.75rem',
};

const inputStyle: React.CSSProperties = {
    width: '70px',
    padding: '0.3rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    textAlign: 'right',
};

export default PayrollCalculator;
