import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { ShiftService } from '../services/ShiftService';
import type { Shift } from '../models/Schemas';

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

const toDateStr = (d: Date): string => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const TodayTeam: React.FC = () => {
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [clockedInIds, setClockedInIds] = useState<Set<string>>(new Set());
    const [collapsed, setCollapsed] = useState(false);
    const [loading, setLoading] = useState(true);

    const today = new Date();
    const todayStr = toDateStr(today);
    const dayName = DAYS_FR[today.getDay()];

    useEffect(() => {
        const load = async () => {
            try {
                const [todayShifts, clockedInSnap] = await Promise.all([
                    ShiftService.getByDate(todayStr),
                    getDocs(query(collection(db, 'users'), where('isClockedIn', '==', true)))
                ]);
                setShifts(todayShifts);
                setClockedInIds(new Set(clockedInSnap.docs.map(d => d.id)));
            } catch (err) {
                console.error('TodayTeam load error:', err);
            }
            setLoading(false);
        };
        load();
    }, [todayStr]);

    const clockedInCount = shifts.filter(s => clockedInIds.has(s.userId)).length;

    if (loading) return null;

    return (
        <div style={{
            margin: '1rem',
            backgroundColor: 'white',
            borderRadius: '12px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
            overflow: 'hidden',
        }}>
            {/* Header — always visible */}
            <button
                onClick={() => setCollapsed(!collapsed)}
                style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.75rem 1rem',
                    backgroundColor: '#f8f9fa',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                }}
            >
                <span>Equipe du Jour — {dayName} {today.getDate()}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{
                        padding: '0.15rem 0.6rem',
                        borderRadius: '12px',
                        fontSize: '0.8rem',
                        backgroundColor: shifts.length === 0 ? '#f8d7da' : clockedInCount === shifts.length ? '#d4edda' : '#fff3cd',
                        color: shifts.length === 0 ? '#721c24' : clockedInCount === shifts.length ? '#155724' : '#856404',
                    }}>
                        {shifts.length === 0 ? 'Pas de planning' : `${clockedInCount}/${shifts.length} en service`}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#999' }}>{collapsed ? '▼' : '▲'}</span>
                </div>
            </button>

            {/* Body — collapsible */}
            {!collapsed && (
                <div style={{ padding: '0.75rem 1rem' }}>
                    {shifts.length === 0 ? (
                        <p style={{ fontSize: '0.85rem', color: '#999', margin: 0 }}>
                            Aucun quart programmé aujourd'hui.
                        </p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                            {shifts.map(s => {
                                const isClockedIn = clockedInIds.has(s.userId);
                                return (
                                    <div
                                        key={s.id}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '0.4rem 0',
                                            borderBottom: '1px solid #f0f0f0',
                                        }}
                                    >
                                        <span style={{ fontSize: '0.9rem' }}>
                                            {s.name || s.email?.split('@')[0]}
                                            {s.notes && <span style={{ color: '#999', fontSize: '0.8rem', marginLeft: '0.5rem' }}>({s.notes})</span>}
                                        </span>
                                        <span style={{
                                            padding: '0.15rem 0.6rem',
                                            borderRadius: '12px',
                                            fontSize: '0.75rem',
                                            fontWeight: 600,
                                            backgroundColor: isClockedIn ? '#d4edda' : '#fff3cd',
                                            color: isClockedIn ? '#155724' : '#856404',
                                        }}>
                                            {isClockedIn ? 'En service' : 'Pas encore'}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default TodayTeam;
