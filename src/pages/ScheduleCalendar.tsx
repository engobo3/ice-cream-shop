import React, { useEffect, useState } from 'react';
import { ShiftService } from '../services/ShiftService';
import { useAuth } from '../context/AuthContext';
import type { Shift } from '../models/Schemas';

const DAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS_FR = ['Janv', 'Fév', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];

const toDateStr = (d: Date): string => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getMonday = (d: Date): Date => {
    const date = new Date(d);
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + diff);
    date.setHours(0, 0, 0, 0);
    return date;
};

const getWeekDates = (monday: Date): Date[] => {
    return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return d;
    });
};

const ScheduleCalendar: React.FC = () => {
    const { currentUser } = useAuth();
    const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [staff, setStaff] = useState<{ id: string; email: string; role: string; name?: string }[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Form state
    const [selectedStaff, setSelectedStaff] = useState('');
    const [selectedDate, setSelectedDate] = useState('');
    const [notes, setNotes] = useState('');

    const todayStr = toDateStr(new Date());
    const weekDates = getWeekDates(weekStart);
    const startStr = toDateStr(weekDates[0]);
    const endStr = toDateStr(weekDates[6]);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await ShiftService.getByDateRange(startStr, endStr);
            setShifts(data);
        } catch (err) {
            console.error('Error loading shifts:', err);
        }
        setLoading(false);
    };

    useEffect(() => {
        void loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- loadData is recreated every render; weekStart is the real trigger
    }, [weekStart]);

    useEffect(() => {
        ShiftService.getStaffUsers().then(setStaff).catch(console.error);
    }, []);

    const handleAddShift = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedStaff || !selectedDate || !currentUser) return;

        const staffMember = staff.find(s => s.id === selectedStaff);
        if (!staffMember) return;

        setSaving(true);
        try {
            const id = await ShiftService.create({
                userId: staffMember.id,
                email: staffMember.email,
                name: staffMember.name,
                date: selectedDate,
                role: staffMember.role as 'employee' | 'manager',
                createdBy: currentUser.uid,
                notes: notes || undefined,
            });
            setShifts(prev => [...prev, {
                id,
                userId: staffMember.id,
                email: staffMember.email,
                name: staffMember.name,
                date: selectedDate,
                role: staffMember.role as 'employee' | 'manager',
                createdBy: currentUser.uid,
                notes: notes || undefined,
            } as Shift]);
            setSelectedStaff('');
            setNotes('');
        } catch (err: any) {
            alert(err.message || 'Erreur lors de l\'ajout.');
        }
        setSaving(false);
    };

    const handleDeleteShift = async (shiftId: string) => {
        if (!window.confirm('Supprimer ce quart?')) return;
        try {
            await ShiftService.delete(shiftId);
            setShifts(prev => prev.filter(s => s.id !== shiftId));
        } catch (err) {
            console.error('Error deleting shift:', err);
        }
    };

    const handleQuickAdd = (dateStr: string) => {
        setSelectedDate(dateStr);
        document.getElementById('shift-form')?.scrollIntoView({ behavior: 'smooth' });
    };

    const prevWeek = () => {
        const d = new Date(weekStart);
        d.setDate(d.getDate() - 7);
        setWeekStart(d);
    };

    const nextWeek = () => {
        const d = new Date(weekStart);
        d.setDate(d.getDate() + 7);
        setWeekStart(d);
    };

    const goToday = () => setWeekStart(getMonday(new Date()));

    const cardStyle: React.CSSProperties = {
        backgroundColor: 'white',
        borderRadius: '12px',
        padding: '1.25rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    };

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '0.5rem' }}>Planning de la Semaine</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>
                Programmez les quarts de travail de votre équipe.
            </p>

            {/* Week Navigation */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                <button onClick={prevWeek} className="btn" style={{ padding: '0.4rem 1rem' }}>&#8592;</button>
                <span style={{ fontWeight: 600, fontSize: '1.1rem' }}>
                    {weekDates[0].getDate()} {MONTHS_FR[weekDates[0].getMonth()]} — {weekDates[6].getDate()} {MONTHS_FR[weekDates[6].getMonth()]} {weekDates[6].getFullYear()}
                </span>
                <button onClick={nextWeek} className="btn" style={{ padding: '0.4rem 1rem' }}>&#8594;</button>
                <button onClick={goToday} className="btn" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}>Aujourd'hui</button>
            </div>

            {/* Weekly Grid */}
            {loading ? (
                <p>Chargement...</p>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: '0.5rem',
                    marginBottom: '2rem',
                    overflowX: 'auto',
                }}>
                    {weekDates.map((date, i) => {
                        const dateStr = toDateStr(date);
                        const isToday = dateStr === todayStr;
                        const dayShifts = shifts.filter(s => s.date === dateStr);

                        return (
                            <div
                                key={dateStr}
                                style={{
                                    ...cardStyle,
                                    padding: '0.75rem',
                                    minWidth: '120px',
                                    backgroundColor: isToday ? 'var(--color-secondary, #FFF3E6)' : 'white',
                                    border: isToday ? '2px solid var(--color-primary)' : '1px solid #eee',
                                }}
                            >
                                <div style={{
                                    fontWeight: 700,
                                    fontSize: '0.85rem',
                                    marginBottom: '0.5rem',
                                    color: isToday ? 'var(--color-primary)' : '#333',
                                }}>
                                    {DAYS_FR[i]} {date.getDate()}
                                </div>

                                {dayShifts.length === 0 ? (
                                    <div style={{ fontSize: '0.8rem', color: '#bbb', marginBottom: '0.5rem' }}>—</div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '0.5rem' }}>
                                        {dayShifts.map(s => (
                                            <div
                                                key={s.id}
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    padding: '0.3rem 0.5rem',
                                                    backgroundColor: '#f8f9fa',
                                                    borderRadius: '6px',
                                                    fontSize: '0.8rem',
                                                }}
                                            >
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '80px' }}>
                                                    {s.name || s.email?.split('@')[0]}
                                                </span>
                                                <button
                                                    onClick={() => s.id && handleDeleteShift(s.id)}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        color: '#dc3545',
                                                        cursor: 'pointer',
                                                        fontSize: '0.85rem',
                                                        padding: '0 2px',
                                                    }}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <button
                                    onClick={() => handleQuickAdd(dateStr)}
                                    style={{
                                        width: '100%',
                                        background: 'none',
                                        border: '1px dashed #ccc',
                                        borderRadius: '6px',
                                        padding: '0.25rem',
                                        cursor: 'pointer',
                                        fontSize: '0.8rem',
                                        color: '#999',
                                    }}
                                >
                                    + Ajouter
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Shift Form */}
            <div id="shift-form" style={{ ...cardStyle, maxWidth: '500px' }}>
                <h3 style={{ margin: '0 0 1rem 0' }}>Ajouter un Quart</h3>
                <form onSubmit={handleAddShift} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.25rem', fontSize: '0.9rem' }}>Employé</label>
                        <select
                            value={selectedStaff}
                            onChange={e => setSelectedStaff(e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #ddd', fontSize: '0.9rem' }}
                        >
                            <option value="">— Choisir —</option>
                            {staff.map(s => (
                                <option key={s.id} value={s.id}>
                                    {s.name || s.email} ({s.role})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.25rem', fontSize: '0.9rem' }}>Date</label>
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={e => setSelectedDate(e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #ddd', fontSize: '0.9rem' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.25rem', fontSize: '0.9rem' }}>Notes (optionnel)</label>
                        <input
                            type="text"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="Ex: Ouvrir le magasin, Fermer..."
                            style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #ddd', fontSize: '0.9rem' }}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={saving || !selectedStaff || !selectedDate}
                        className="btn"
                        style={{
                            backgroundColor: 'var(--color-primary)',
                            color: 'white',
                            padding: '0.7rem',
                            fontSize: '1rem',
                            opacity: saving ? 0.7 : 1,
                        }}
                    >
                        {saving ? 'Enregistrement...' : 'Enregistrer'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default ScheduleCalendar;
