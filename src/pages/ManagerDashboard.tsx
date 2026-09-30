import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, getDocs, where, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { FlavorService } from '../services/FlavorService';
import { Link } from 'react-router-dom';
import type { Flavor, Order, UserProfile } from '../models/Schemas';
import { timestampToDate } from '../utils/timestamp';

interface DashboardStats {
    todayRevenue: number;
    todayOrders: number;
    todayAvgOrder: number;
    cashRevenue: number;
    mobileRevenue: number;
    cardRevenue: number;
}

type WithId<T> = T & { id: string };
// `name` is set by some signup flows but isn't in the UserProfile schema yet.
type StaffUser = WithId<UserProfile> & { name?: string };
type RecentOrder = WithId<Order>;
type LowStockAlert = { name: string; total: number };

const ManagerDashboard: React.FC = () => {
    const [activeFlavors, setActiveFlavors] = useState<Flavor[]>([]);
    const [stats, setStats] = useState<DashboardStats>({
        todayRevenue: 0, todayOrders: 0, todayAvgOrder: 0,
        cashRevenue: 0, mobileRevenue: 0, cardRevenue: 0
    });
    const [clockedInStaff, setClockedInStaff] = useState<StaffUser[]>([]);
    const [lowStockAlerts, setLowStockAlerts] = useState<LowStockAlert[]>([]);
    const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
    const [allStaff, setAllStaff] = useState<StaffUser[]>([]);
    const [loading, setLoading] = useState(true);

    const loadDashboard = async () => {
        try {
            await Promise.all([
                loadActiveFlavors(),
                loadTodayStats(),
                loadStaff(),
                loadLowStock(),
                loadAllStaff(),
            ]);
        } catch (err) {
            console.error('Dashboard load error:', err);
        }
        setLoading(false);
    };

    const loadActiveFlavors = async () => {
        try {
            const flavors = await FlavorService.getActive();
            setActiveFlavors(flavors);
        } catch { /* ignore */ }
    };

    const loadTodayStats = async () => {
        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const ordersSnap = await getDocs(
                query(collection(db, 'orders'), orderBy('timestamp', 'desc'))
            );
            const allOrders = ordersSnap.docs.map(d => ({ id: d.id, ...d.data() }) as RecentOrder);

            const todayOrders = allOrders.filter(o => {
                const orderTime = timestampToDate(o.timestamp);
                return orderTime !== null && orderTime >= today;
            });

            let totalRev = 0, cashRev = 0, mobileRev = 0, cardRev = 0;
            for (const o of todayOrders) {
                const amount = o.totalPrice || 0;
                totalRev += amount;
                if (o.paymentMethod === 'cash') cashRev += amount;
                else if (o.paymentMethod === 'mobile_money') mobileRev += amount;
                else if (o.paymentMethod === 'card') cardRev += amount;
            }

            setStats({
                todayRevenue: totalRev,
                todayOrders: todayOrders.length,
                todayAvgOrder: todayOrders.length > 0 ? Math.round(totalRev / todayOrders.length) : 0,
                cashRevenue: cashRev,
                mobileRevenue: mobileRev,
                cardRevenue: cardRev,
            });

            // Recent orders (last 5)
            setRecentOrders(allOrders.slice(0, 5));
        } catch (err) {
            console.error('Error loading orders:', err);
        }
    };

    const loadStaff = async () => {
        try {
            const usersSnap = await getDocs(
                query(collection(db, 'users'), where('isClockedIn', '==', true))
            );
            setClockedInStaff(usersSnap.docs.map(d => ({ id: d.id, ...d.data() }) as StaffUser));
        } catch { /* ignore */ }
    };

    const loadLowStock = async () => {
        try {
            const batchesSnap = await getDocs(collection(db, 'inventory_batches'));
            // Aggregate stock per flavor
            const stockMap: Record<string, { name: string; total: number }> = {};
            batchesSnap.docs.forEach(d => {
                const data = d.data();
                const key = data.flavorId || data.flavorName;
                if (!stockMap[key]) stockMap[key] = { name: data.flavorName || key, total: 0 };
                stockMap[key].total += data.qty || 0;
            });
            const alerts = Object.values(stockMap).filter(s => s.total <= 10);
            setLowStockAlerts(alerts);
        } catch { /* ignore */ }
    };

    const loadAllStaff = async () => {
        try {
            const usersSnap = await getDocs(collection(db, 'users'));
            const staff = usersSnap.docs
                .map(d => ({ id: d.id, ...d.data() }) as StaffUser)
                .filter(u => u.role === 'employee' || u.role === 'manager');
            setAllStaff(staff);
        } catch { /* ignore */ }
    };

    useEffect(() => {
        void loadDashboard();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
    }, []);

    const handleSalaryUpdate = async (userId: string, salaryCents: number) => {
        try {
            await updateDoc(doc(db, 'users', userId), { monthlySalary: salaryCents });
            setAllStaff(prev => prev.map(u =>
                u.id === userId ? { ...u, monthlySalary: salaryCents } : u
            ));
        } catch (err) {
            console.error('Error updating salary:', err);
            alert('Erreur lors de la mise à jour du salaire.');
        }
    };

    const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;

    const formatTime = (timestamp: RecentOrder['timestamp']) => {
        const date = timestampToDate(timestamp);
        if (!date) return '';
        return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    };

    if (loading) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center', paddingTop: '4rem' }}>
                <p>Chargement du tableau de bord...</p>
            </div>
        );
    }

    const cardStyle: React.CSSProperties = {
        backgroundColor: 'white',
        borderRadius: '12px',
        padding: '1.25rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    };

    const statCardStyle: React.CSSProperties = {
        ...cardStyle,
        textAlign: 'center',
        flex: '1 1 0',
        minWidth: '140px',
    };

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '0.5rem' }}>Tableau de Bord</h1>
            <p style={{ color: '#666', marginBottom: '2rem' }}>
                {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>

            {/* Quick Links */}
            <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                {[
                    { to: '/manager/pos', label: 'POS', icon: '🧾' },
                    { to: '/manager/store', label: 'Saveurs', icon: '🍦' },
                    { to: '/manager/warehouse', label: 'Entrepôt', icon: '📦' },
                    { to: '/manager/accounting', label: 'Comptabilité', icon: '📊' },
                    { to: '/manager/schedule', label: 'Planning', icon: '📅' },
                    { to: '/manager/buyer', label: 'Achats', icon: '🛒' },
                    { to: '/manager/payroll', label: 'Paie', icon: '💰' },
                    { to: '/manager/predictions', label: 'Predictions', icon: '🔮' },
                ].map(link => (
                    <Link
                        key={link.to}
                        to={link.to}
                        style={{
                            ...cardStyle,
                            textDecoration: 'none',
                            color: 'var(--color-text)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.75rem 1.25rem',
                            fontWeight: 600,
                            fontSize: '0.95rem',
                            transition: 'box-shadow 0.2s',
                        }}
                    >
                        <span style={{ fontSize: '1.2rem' }}>{link.icon}</span>
                        {link.label}
                    </Link>
                ))}
            </div>

            {/* Today's Stats Row */}
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                <div style={statCardStyle}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.25rem' }}>Ventes du Jour</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--color-primary)' }}>{fmt(stats.todayRevenue)}</div>
                </div>
                <div style={statCardStyle}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.25rem' }}>Commandes</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{stats.todayOrders}</div>
                </div>
                <div style={statCardStyle}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '0.25rem' }}>Panier Moyen</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{fmt(stats.todayAvgOrder)}</div>
                </div>
            </div>

            {/* Two column layout */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>

                {/* Active Flavors */}
                <div style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h3 style={{ margin: 0 }}>Saveurs du Jour</h3>
                        <Link to="/manager/store" style={{ fontSize: '0.85rem', color: 'var(--color-primary)' }}>Modifier</Link>
                    </div>
                    {activeFlavors.length === 0 ? (
                        <p style={{ color: '#999', fontSize: '0.9rem' }}>
                            Aucune saveur active. <Link to="/manager/store">Sélectionnez 2 saveurs</Link>
                        </p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {activeFlavors.map(f => (
                                <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <img
                                        src={f.image}
                                        alt={f.name}
                                        style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }}
                                    />
                                    <div>
                                        <div style={{ fontWeight: 600 }}>{f.name}</div>
                                        <div style={{ fontSize: '0.8rem', color: '#666' }}>{fmt(f.price)}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Payment Breakdown */}
                <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 1rem 0' }}>Paiements du Jour</h3>
                    {stats.todayOrders === 0 ? (
                        <p style={{ color: '#999', fontSize: '0.9rem' }}>Aucune vente aujourd'hui.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {[
                                { label: 'Cash', value: stats.cashRevenue, color: '#28a745' },
                                { label: 'Mobile Money', value: stats.mobileRevenue, color: '#fd7e14' },
                                { label: 'Carte', value: stats.cardRevenue, color: '#007bff' },
                            ].map(p => (
                                <div key={p.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: p.color }} />
                                        <span style={{ fontSize: '0.9rem' }}>{p.label}</span>
                                    </div>
                                    <span style={{ fontWeight: 600 }}>{fmt(p.value)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Staff On Clock */}
                <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 1rem 0' }}>Équipe en Service</h3>
                    {clockedInStaff.length === 0 ? (
                        <p style={{ color: '#999', fontSize: '0.9rem' }}>Personne n'est en service.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {clockedInStaff.map(s => (
                                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0' }}>
                                    <span style={{ fontSize: '0.9rem' }}>{s.email || s.name || s.id}</span>
                                    <span style={{ fontSize: '0.8rem', color: '#28a745', fontWeight: 600 }}>
                                        {s.lastClockTime ? `depuis ${formatTime(s.lastClockTime)}` : 'En service'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                    <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', backgroundColor: '#f0f0f0', borderRadius: '8px', fontSize: '0.85rem', color: '#555' }}>
                        {clockedInStaff.length} employé{clockedInStaff.length !== 1 ? 's' : ''} en service
                    </div>
                </div>

                {/* Low Stock Alerts */}
                <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 1rem 0' }}>Alertes Stock</h3>
                    {lowStockAlerts.length === 0 ? (
                        <div style={{ padding: '0.75rem', backgroundColor: '#d4edda', borderRadius: '8px', color: '#155724', fontSize: '0.9rem' }}>
                            Tous les stocks sont OK
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {lowStockAlerts.map((a, i) => (
                                <div key={i} style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    padding: '0.5rem 0.75rem',
                                    backgroundColor: a.total <= 0 ? '#f8d7da' : '#fff3cd',
                                    borderRadius: '8px',
                                    fontSize: '0.9rem',
                                }}>
                                    <span>{a.name}</span>
                                    <span style={{ fontWeight: 600, color: a.total <= 0 ? '#dc3545' : '#856404' }}>
                                        {a.total <= 0 ? 'Rupture' : `${a.total} restant${a.total > 1 ? 's' : ''}`}
                                    </span>
                                </div>
                            ))}
                            <Link to="/manager/warehouse" style={{ fontSize: '0.85rem', color: 'var(--color-primary)', marginTop: '0.25rem' }}>
                                Voir l'entrepôt
                            </Link>
                        </div>
                    )}
                </div>

                {/* Staff Salaries */}
                <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 1rem 0' }}>Salaires du Personnel</h3>
                    {allStaff.length === 0 ? (
                        <p style={{ color: '#999', fontSize: '0.9rem' }}>Aucun employé trouvé.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {allStaff.map(s => (
                                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0', borderBottom: '1px solid #f0f0f0' }}>
                                    <div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{s.email || s.name || s.id}</div>
                                        <span style={{
                                            fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px',
                                            backgroundColor: s.role === 'manager' ? '#fd7e14' : '#0d6efd', color: 'white'
                                        }}>
                                            {s.role}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                        <input
                                            type="number"
                                            defaultValue={Math.round((s.monthlySalary || 0) / 100)}
                                            onBlur={(e) => handleSalaryUpdate(s.id, Math.round(parseFloat(e.target.value) * 100) || 0)}
                                            style={{ width: '90px', padding: '0.35rem', borderRadius: '4px', border: '1px solid #ddd', textAlign: 'right' }}
                                        />
                                        <span style={{ fontSize: '0.75rem', color: '#888' }}>$/mois</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Recent Orders */}
            <div style={{ ...cardStyle, marginTop: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0 }}>Dernières Commandes</h3>
                </div>
                {recentOrders.length === 0 ? (
                    <p style={{ color: '#999', fontSize: '0.9rem' }}>Aucune commande.</p>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                                    <th style={{ padding: '0.5rem' }}>Heure</th>
                                    <th style={{ padding: '0.5rem' }}>Articles</th>
                                    <th style={{ padding: '0.5rem' }}>Total</th>
                                    <th style={{ padding: '0.5rem' }}>Paiement</th>
                                    <th style={{ padding: '0.5rem' }}>Source</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentOrders.map(o => (
                                    <tr key={o.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                                        <td style={{ padding: '0.5rem' }}>{formatTime(o.timestamp)}</td>
                                        <td style={{ padding: '0.5rem' }}>
                                            {o.items?.map(item => `${item.name} x${item.quantity}`).join(', ') || '-'}
                                        </td>
                                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{fmt(o.totalPrice || 0)}</td>
                                        <td style={{ padding: '0.5rem' }}>
                                            <span style={{
                                                padding: '0.15rem 0.5rem',
                                                borderRadius: '12px',
                                                fontSize: '0.8rem',
                                                backgroundColor: o.paymentMethod === 'cash' ? '#d4edda' : o.paymentMethod === 'mobile_money' ? '#fff3cd' : '#cce5ff',
                                                color: o.paymentMethod === 'cash' ? '#155724' : o.paymentMethod === 'mobile_money' ? '#856404' : '#004085',
                                            }}>
                                                {o.paymentMethod === 'mobile_money' ? 'Mobile' : o.paymentMethod === 'cash' ? 'Cash' : 'Carte'}
                                            </span>
                                        </td>
                                        <td style={{ padding: '0.5rem', textTransform: 'uppercase', fontSize: '0.8rem', color: '#999' }}>
                                            {o.source || 'pos'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ManagerDashboard;
