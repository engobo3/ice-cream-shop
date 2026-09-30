import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, getDocs, addDoc, serverTimestamp, updateDoc, doc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import SalesInsights from '../components/SalesInsights';
import type { Order, Expense } from '../models/Schemas';
import { timestampToDate } from '../utils/timestamp';

type WithId<T> = T & { id: string };
type HourlyTrafficBucket = { hour: number; count: number };

const Accounting: React.FC = () => {
    const { currentUser, loading: authLoading } = useAuth();
    const navigate = useNavigate();
    const [orders, setOrders] = useState<WithId<Order>[]>([]);
    const [expenses, setExpenses] = useState<WithId<Expense>[]>([]);
    const [loading, setLoading] = useState(true);

    // Simple Expense Form State
    const [expenseForm, setExpenseForm] = useState({ description: '', amount: '', type: 'Autre' });
    const [receiptFile, setReceiptFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);

    const [stats, setStats] = useState({
        totalRevenue: 0,
        totalCOGS: 0,
        grossProfit: 0,
        totalExpenses: 0,
        netProfit: 0,
        totalOrders: 0,
        averageOrderValue: 0,
        cashRevenue: 0,
        mobileRevenue: 0,
        cardRevenue: 0,
        laborCost: 0,
        opexCost: 0,
        cogsPercent: 0,
        laborPercent: 0,
        opexPercent: 0,
        reserveFund: 0
    });

    const fetchData = async () => {
        try {
            const [ordersSnap, expensesSnap] = await Promise.all([
                getDocs(query(collection(db, 'orders'), orderBy('timestamp', 'desc'))),
                getDocs(query(collection(db, 'expenses'), orderBy('timestamp', 'desc')))
            ]);

            const ordersData = ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as WithId<Order>);
            const expensesData = expensesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }) as WithId<Expense>);

            setOrders(ordersData);
            setExpenses(expensesData);
            calculateStats(ordersData, expensesData);
            setLoading(false);
        } catch (error) {
            console.error("Error fetching data:", error);
            setLoading(false);
        }
    };

    const [hourlyTraffic, setHourlyTraffic] = useState<HourlyTrafficBucket[]>([]);

    const calculateStats = (ordersData: WithId<Order>[], expensesData: WithId<Expense>[]) => {
        // Revenue & COGS
        let totalRev = 0;
        let totalCost = 0;
        let cashRev = 0;
        let mobileRev = 0;
        let cardRev = 0;

        // Hourly Traffic Init
        const hours = new Array(24).fill(0);

        // Only paid/fulfilled orders count as revenue. Previously this summed
        // ALL orders, so unpaid PENDING_PAYMENT carts and CANCELLED orders
        // inflated revenue and COGS.
        const REVENUE_STATUSES = ['PAID', 'PREPARING', 'READY_FOR_PICKUP', 'FULFILLED', 'COMPLETED'];

        ordersData.forEach(order => {
            if (!REVENUE_STATUSES.includes(order.status as string)) return;

            // Convert Cents to Dollars for Stats Calculation
            const amount = (order.totalPrice || 0) / 100;
            totalRev += amount;
            totalCost += (order.totalCost || 0) / 100; // COGS

            const method = order.paymentMethod;
            if (method === 'cash') cashRev += amount;
            else if (method === 'mobile_money') mobileRev += amount;
            else if (method === 'card') cardRev += amount;

            const orderDate = timestampToDate(order.timestamp);
            if (orderDate) {
                hours[orderDate.getHours()] += 1;
            }
        });

        const busyHours = hours.map((count, hour) => ({ hour, count })).filter(h => h.count > 0).sort((a, b) => b.count - a.count);
        setHourlyTraffic(busyHours);

        // Expenses breakdown
        let totalExp = 0;
        let laborCost = 0;
        let opexCost = 0;

        expensesData.forEach(exp => {
            // Convert Cents to Dollars
            const amt = (exp.amount || 0) / 100;
            totalExp += amt;
            if (exp.type === 'Salaire') {
                laborCost += amt;
            } else {
                opexCost += amt;
            }
        });

        const grossProfit = totalRev - totalCost;
        const netProfit = grossProfit - totalExp;

        setStats({
            totalRevenue: totalRev,
            totalCOGS: totalCost,
            grossProfit,
            totalExpenses: totalExp,
            netProfit,
            totalOrders: ordersData.length,
            averageOrderValue: ordersData.length > 0 ? totalRev / ordersData.length : 0,
            cashRevenue: cashRev,
            mobileRevenue: mobileRev,
            cardRevenue: cardRev,
            // New Metrics
            laborCost,
            opexCost,
            cogsPercent: totalRev > 0 ? (totalCost / totalRev) * 100 : 0,
            laborPercent: totalRev > 0 ? (laborCost / totalRev) * 100 : 0,
            opexPercent: totalRev > 0 ? (opexCost / totalRev) * 100 : 0,
            reserveFund: totalRev * 0.05
        });
    };

    useEffect(() => {
        if (!authLoading && !currentUser) {
            navigate('/login');
        } else if (currentUser) {
            void fetchData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchData is recreated every render; auth state is the real trigger
    }, [currentUser, authLoading, navigate]);

    const handleAddExpense = async () => {
        if (!expenseForm.amount || !expenseForm.description) return;
        setUploading(true);
        try {
            let receiptUrl = '';

            if (receiptFile) {
                const storageRef = ref(storage, `receipts/${Date.now()}_${receiptFile.name}`);
                const snapshot = await uploadBytes(storageRef, receiptFile);
                receiptUrl = await getDownloadURL(snapshot.ref);
            }

            await addDoc(collection(db, 'expenses'), {
                description: expenseForm.description,
                amount: Math.round(parseFloat(expenseForm.amount) * 100), // Store as Cents
                type: expenseForm.type,
                receiptUrl: receiptUrl || null,
                timestamp: serverTimestamp()
            });

            setExpenseForm({ description: '', amount: '', type: 'Autre' });
            setReceiptFile(null);
            fetchData(); // Refresh
        } catch (error) {
            console.error("Error adding expense:", error);
            alert("Erreur ajout dépense");
        }
        setUploading(false);
    };

    const verifyExpense = async (id: string) => {
        try {
            const expenseRef = doc(db, 'expenses', id);
            await updateDoc(expenseRef, { verified: true });
            // Optimistic update
            setExpenses(prev => prev.map(e => e.id === id ? { ...e, verified: true } : e));
        } catch (error) {
            console.error("Error verifying expense:", error);
            alert("Erreur de vérification");
        }
    };

    if (loading || authLoading) return <div className="container section-padding">Chargement des données financières...</div>;

    return (
        <div className="container section-padding">
            {/* Print Styles */}
            <style>
                {`
                @media print {
                    .no-print { display: none !important; }
                    .print-only { display: block !important; }
                    body { background-color: white; font-family: serif; color: black; }
                    .container { max-width: 100%; padding: 0; }
                    h1, h2 { color: black !important; }
                    .kpi-card { border: 1px solid #ccc !important; box-shadow: none !important; }
                    table { border: 1px solid #000; width: 100%; border-collapse: collapse; }
                    th, td { border: 1px solid #000; padding: 5px; color: black; }
                }
                .print-only { display: none; }
                `}
            </style>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h1 style={{ color: 'var(--color-house-green)' }}>Comptabilité & Finance 📊</h1>
                <button
                    onClick={() => window.print()}
                    className="btn btn-outline no-print"
                >
                    🖨️ Imprimer Rapport
                </button>
            </div>

            {/* AI SALES INSIGHTS */}
            <div className="no-print">
                <SalesInsights />
            </div>

            {/* PRINT HEADER */}
            <div className="print-only" style={{ marginBottom: '2rem', textAlign: 'center' }}>
                <h2>Rapport Financier - Ice Cream Shop</h2>
                <p>Généré le: {new Date().toLocaleDateString()}</p>
            </div>

            {/* 30-30-20 RULE DASHBOARD */}
            <div style={{ backgroundColor: '#fff3cd', border: '1px solid #ffeeba', borderRadius: '15px', padding: '2rem', marginBottom: '3rem' }}>
                <h2 style={{ color: '#856404', marginTop: 0 }}>🩺 Santé Financière (Règle 30-30-20)</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '1.5rem', marginTop: '1.5rem' }}>

                    {/* COGS Health */}
                    <div style={{ backgroundColor: 'white', padding: '1rem', borderRadius: '8px', textAlign: 'center', borderBottom: stats.cogsPercent > 35 ? '4px solid red' : '4px solid green' }}>
                        <div style={{ fontWeight: 'bold' }}>1. Marchandises (COGS)</div>
                        <div style={{ fontSize: '2rem', margin: '0.5rem 0' }}>{stats.cogsPercent.toFixed(1)}%</div>
                        <div style={{ fontSize: '0.8rem', color: '#666' }}>Target: 30%</div>
                        {stats.cogsPercent > 35 && <div style={{ color: 'red', fontWeight: 'bold', fontSize: '0.8rem' }}>⚠️ Trop Élevé!</div>}
                    </div>

                    {/* Labor Health */}
                    <div style={{ backgroundColor: 'white', padding: '1rem', borderRadius: '8px', textAlign: 'center', borderBottom: stats.laborPercent > 35 ? '4px solid red' : '4px solid green' }}>
                        <div style={{ fontWeight: 'bold' }}>2. Salaires (Labor)</div>
                        <div style={{ fontSize: '2rem', margin: '0.5rem 0' }}>{stats.laborPercent.toFixed(1)}%</div>
                        <div style={{ fontSize: '0.8rem', color: '#666' }}>Target: 30%</div>
                        {stats.laborPercent > 35 && <div style={{ color: 'red', fontWeight: 'bold', fontSize: '0.8rem' }}>⚠️ Trop Élevé!</div>}
                    </div>

                    {/* OpEx Health */}
                    <div style={{ backgroundColor: 'white', padding: '1rem', borderRadius: '8px', textAlign: 'center', borderBottom: stats.opexPercent > 25 ? '4px solid red' : '4px solid green' }}>
                        <div style={{ fontWeight: 'bold' }}>3. Opérations (OpEx)</div>
                        <div style={{ fontSize: '2rem', margin: '0.5rem 0' }}>{stats.opexPercent.toFixed(1)}%</div>
                        <div style={{ fontSize: '0.8rem', color: '#666' }}>Target: 20%</div>
                        {stats.opexPercent > 25 && <div style={{ color: 'red', fontWeight: 'bold', fontSize: '0.8rem' }}>⚠️ Trop Élevé!</div>}
                    </div>

                    {/* Reserve Fund */}
                    <div style={{ backgroundColor: '#d4edda', padding: '1rem', borderRadius: '8px', textAlign: 'center', borderBottom: '4px solid #28a745' }}>
                        <div style={{ fontWeight: 'bold', color: '#155724' }}>🛡️ Fonds Réserve (5%)</div>
                        <div style={{ fontSize: '2rem', margin: '0.5rem 0', color: '#155724' }}>${stats.reserveFund.toFixed(2)}</div>
                        <div style={{ fontSize: '0.8rem', color: '#155724' }}>Cash à mettre de côté</div>
                    </div>
                </div>
            </div>

            {/* HOURLY TRAFFIC (Staffing Optimizer) */}
            <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '3rem' }}>
                <h3 style={{ marginTop: 0 }}>⏱️ Affluence Horaire (Optimisation Staff)</h3>
                <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '1rem' }}>Utilisez ceci pour planifier les horaires du staff.</p>
                <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '1rem' }}>
                    {hourlyTraffic.map(h => (
                        <div key={h.hour} style={{ minWidth: '80px', textAlign: 'center', backgroundColor: h.count > 5 ? '#ffeeba' : '#f8f9fa', padding: '10px', borderRadius: '8px', border: '1px solid #ddd' }}>
                            <div style={{ fontWeight: 'bold' }}>{h.hour}:00</div>
                            <div style={{ fontSize: '1.2rem' }}>{h.count}</div>
                            <div style={{ fontSize: '0.8rem', color: '#666' }}>cdes</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* P&L DASHBOARD */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
                {/* Revenue */}
                <div className="kpi-card" style={{ padding: '1.5rem', borderRadius: '10px', backgroundColor: 'white', boxShadow: 'var(--shadow-sm)', borderLeft: '5px solid #28a745' }}>
                    <div style={{ color: '#666', fontSize: '0.9rem', textTransform: 'uppercase' }}>Revenu Total (Sales)</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#28a745' }}>${stats.totalRevenue.toFixed(2)}</div>
                </div>

                {/* COGS */}
                <div className="kpi-card" style={{ padding: '1.5rem', borderRadius: '10px', backgroundColor: 'white', boxShadow: 'var(--shadow-sm)', borderLeft: '5px solid #dc3545' }}>
                    <div style={{ color: '#666', fontSize: '0.9rem', textTransform: 'uppercase' }}>Coût des Marchandises (COGS)</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#dc3545' }}>-${stats.totalCOGS.toFixed(2)}</div>
                    <div style={{ fontSize: '0.8rem', color: stats.cogsPercent > 35 ? 'red' : '#666' }}>{stats.cogsPercent.toFixed(1)}% of Rev</div>
                </div>

                {/* Gross Profit */}
                <div className="kpi-card" style={{ padding: '1.5rem', borderRadius: '10px', backgroundColor: 'white', boxShadow: 'var(--shadow-sm)', borderLeft: '5px solid #007bff' }}>
                    <div style={{ color: '#666', fontSize: '0.9rem', textTransform: 'uppercase' }}>Marge Brute</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#007bff' }}>${stats.grossProfit.toFixed(2)}</div>
                </div>

                {/* Expenses */}
                <div className="kpi-card" style={{ padding: '1.5rem', borderRadius: '10px', backgroundColor: 'white', boxShadow: 'var(--shadow-sm)', borderLeft: '5px solid orange' }}>
                    <div style={{ color: '#666', fontSize: '0.9rem', textTransform: 'uppercase' }}>Dépenses Opérat. (OpEx)</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'orange' }}>-${stats.totalExpenses.toFixed(2)}</div>
                    <div style={{ fontSize: '0.8rem', color: (stats.laborPercent + stats.opexPercent) > 55 ? 'red' : '#666' }}>{(stats.laborPercent + stats.opexPercent).toFixed(1)}% of Rev</div>
                </div>

                {/* NET PROFIT */}
                <div className="kpi-card" style={{ padding: '1.5rem', borderRadius: '10px', backgroundColor: '#f8f9fa', boxShadow: 'var(--shadow-sm)', borderLeft: '5px solid black', border: '2px solid black' }}>
                    <div style={{ color: 'black', fontSize: '0.9rem', textTransform: 'uppercase', fontWeight: 'bold' }}>Bénéfice Net (Net Profit)</div>
                    <div style={{ fontSize: '2rem', fontWeight: '900', color: 'black' }}>${stats.netProfit.toFixed(2)}</div>
                </div>
            </div>

            {/* EXPENSE ENTRY FORM (Hidden on Print) */}
            <div className="no-print" style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '3rem', border: '1px solid #eee' }}>
                <h3 style={{ marginTop: 0 }}>Enregistrer une Dépense 💸</h3>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        placeholder="Description (ex: Loyer, Electricité)"
                        value={expenseForm.description}
                        onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })}
                        style={{ padding: '0.8rem', borderRadius: '4px', border: '1px solid #ccc', flex: 2 }}
                    />
                    <select
                        value={expenseForm.type}
                        onChange={e => setExpenseForm({ ...expenseForm, type: e.target.value })}
                        style={{ padding: '0.8rem', borderRadius: '4px', border: '1px solid #ccc', flex: 1 }}
                    >
                        <option value="Loyer">Loyer</option>
                        <option value="Electricité">Electricité (SNEL)</option>
                        <option value="Salaire">Salaire</option>
                        <option value="Equipement">Equipement</option>
                        <option value="Autre">Autre</option>
                    </select>
                    <input
                        type="number"
                        placeholder="Montant ($)"
                        value={expenseForm.amount}
                        onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                        style={{ padding: '0.8rem', borderRadius: '4px', border: '1px solid #ccc', flex: 1 }}
                    />

                    <div style={{ flex: '1 1 100%', marginTop: '0.5rem' }}>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Preuve d'achat (Reçu) 📸</label>
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                    setReceiptFile(e.target.files[0]);
                                }
                            }}
                            style={{ padding: '0.5rem', border: '1px solid #ccc', borderRadius: '4px', width: '100%' }}
                        />
                    </div>

                    <button
                        onClick={handleAddExpense}
                        className="btn btn-primary"
                        style={{ padding: '0.8rem 2rem', marginTop: '1rem' }}
                        disabled={uploading}
                    >
                        {uploading ? 'Envoi...' : 'Ajouter'}
                    </button>
                </div>
            </div>

            {/* Transaction & Expense Tables */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))', gap: '2rem' }}>

                {/* Recent Sales */}
                <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', overflowX: 'auto' }}>
                    <h2 style={{ marginBottom: '1.5rem', fontSize: '1.5rem' }}>Dernières Ventes</h2>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '320px' }}>
                        <thead>
                            <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                                <th style={{ padding: '0.8rem' }}>Date</th>
                                <th style={{ padding: '0.8rem' }}>Total</th>
                                <th style={{ padding: '0.8rem' }}>Coût</th>
                                <th style={{ padding: '0.8rem' }}>Marge</th>
                            </tr>
                        </thead>
                        <tbody>
                            {orders.slice(0, 10).map(order => {
                                const profit = order.totalPrice - (order.totalCost || 0);
                                const orderDate = timestampToDate(order.timestamp);
                                return (
                                    <tr key={order.id} style={{ borderBottom: '1px solid #eee' }}>
                                        <td style={{ padding: '0.8rem', fontSize: '0.9rem' }}>
                                            {orderDate ? orderDate.toLocaleDateString() : 'N/A'}
                                        </td>
                                        <td style={{ padding: '0.8rem', fontWeight: 'bold' }}>${(order.totalPrice / 100).toFixed(2)}</td>
                                        <td style={{ padding: '0.8rem', color: '#dc3545' }}>-${((order.totalCost || 0) / 100).toFixed(2)}</td>
                                        <td style={{ padding: '0.8rem', color: 'green', fontWeight: 'bold' }}>+${(profit / 100).toFixed(2)}</td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Expenses List */}
                <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', overflowX: 'auto' }}>
                    <h2 style={{ marginBottom: '1.5rem', fontSize: '1.5rem' }}>Dépenses Récentes</h2>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '500px' }}>
                        <thead>
                            <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                                <th style={{ padding: '0.8rem' }}>Date</th>
                                <th style={{ padding: '0.8rem' }}>Description</th>
                                <th style={{ padding: '0.8rem' }}>Type</th>
                                <th style={{ padding: '0.8rem' }}>Preuve</th>
                                <th style={{ padding: '0.8rem' }}>Statut</th>
                                <th style={{ padding: '0.8rem' }}>Montant</th>
                            </tr>
                        </thead>
                        <tbody>
                            {expenses.slice(0, 10).map(exp => (
                                <tr key={exp.id} style={{ borderBottom: '1px solid #eee' }}>
                                    <td style={{ padding: '0.8rem', fontSize: '0.9rem' }}>
                                        {(() => {
                                            const d = timestampToDate(exp.timestamp);
                                            return d ? d.toLocaleDateString() : 'N/A';
                                        })()}
                                    </td>
                                    <td style={{ padding: '0.8rem' }}>{exp.description}</td>
                                    <td style={{ padding: '0.8rem', fontSize: '0.85rem', color: '#666' }}>{exp.type}</td>
                                    <td style={{ padding: '0.8rem' }}>
                                        {exp.receiptUrl ? (
                                            <a href={exp.receiptUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                                                📄 Voir
                                            </a>
                                        ) : (
                                            <span style={{ color: '#ccc' }}>-</span>
                                        )}
                                    </td>
                                    <td style={{ padding: '0.8rem' }}>
                                        {exp.verified ? (
                                            <span style={{ color: 'green', fontWeight: 'bold' }}>✅ Vérifié</span>
                                        ) : (
                                            <button
                                                onClick={() => verifyExpense(exp.id)}
                                                className="btn"
                                                style={{ fontSize: '0.8rem', padding: '0.3rem 0.6rem', backgroundColor: '#ffc107', border: 'none', color: 'black' }}
                                            >
                                                ⚠️ Vérifier
                                            </button>
                                        )}
                                    </td>
                                    <td style={{ padding: '0.8rem', fontWeight: 'bold', color: 'orange' }}>-${(exp.amount / 100).toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default Accounting;
