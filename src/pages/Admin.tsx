import React, { useEffect, useState } from 'react';
import { collection, getDocs, updateDoc, doc, query, orderBy, where, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useSale } from '../context/SaleContext';
import type { Flavor } from '../models/Schemas';

import { useNavigate } from 'react-router-dom';

const Admin: React.FC = () => {
    const { currentUser, loading: authLoading } = useAuth();
    const { sale, toggleSale } = useSale();
    const navigate = useNavigate();
    const [flavors, setFlavors] = useState<Flavor[]>([]);
    const [loading, setLoading] = useState(true);
    // The sale form mirrors the live config until the admin edits it; keeping
    // the edited copy separate avoids syncing state inside an effect.
    type SaleForm = { active: boolean; percent: number; msg: string };
    const [saleFormEdits, setSaleForm] = useState<SaleForm | null>(null);
    const saleForm: SaleForm = saleFormEdits
        ?? (sale
            ? { active: sale.isActive, percent: sale.discountPercentage, msg: sale.message }
            : { active: false, percent: 10, msg: '' });

    const fetchFlavors = async () => {
        const querySnapshot = await getDocs(collection(db, "flavors"));
        const flavorData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Flavor);
        setFlavors(flavorData);
        setLoading(false);
    };

    useEffect(() => {
        if (!currentUser) {
            navigate('/login');
            return;
        }
        // Fetch-on-mount; the compiler lint reports the loader's setState calls
        // as synchronous even though they follow an await.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchFlavors();
    }, [currentUser, navigate]);


    if (authLoading || (!currentUser && loading)) return <div className="container section-padding">Chargement...</div>;
    if (!currentUser) return null;

    const updateFlavor = async (id: string, field: string, value: any) => {
        try {
            const flavorRef = doc(db, "flavors", id);
            await updateDoc(flavorRef, { [field]: value });
            // Optimistic update
            setFlavors(prev => prev.map(f => f.id === id ? { ...f, [field]: value } : f));
        } catch (error) {
            console.error(`Error updating ${field}:`, error);
            alert("Failed to update");
        }
    };

    const handleSaleUpdate = async () => {
        await toggleSale(saleForm.active, saleForm.percent, saleForm.msg);
        alert('Promotion mise à jour!');
    };

    if (loading) return <div className="container section-padding">Chargement...</div>;

    return (
        <div className="container section-padding">
            <h1 style={{ fontSize: '2.5rem', marginBottom: '2rem' }}>Gestion des Stocks 📦</h1>

            <TimesheetTable />
            <SalesPredictor />
            <SmartRestockWidget flavors={flavors} />

            {/* Sales Management Section */}
            <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '2rem', border: '1px solid #ffd700' }}>
                <h2 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🏷️ Promotions & Soldes
                    {saleForm.active && <span style={{ fontSize: '0.8rem', backgroundColor: 'red', color: 'white', padding: '2px 8px', borderRadius: '4px' }}>ACTIF</span>}
                </h2>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', alignItems: 'end' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Activer la Promo</label>
                        <button
                            className={`btn ${saleForm.active ? 'btn-primary' : ''}`}
                            style={{ backgroundColor: saleForm.active ? 'var(--color-primary)' : '#eee' }}
                            onClick={() => setSaleForm({ ...saleForm, active: !saleForm.active })}
                        >
                            {saleForm.active ? 'Promo Active' : 'Pas de Promo'}
                        </button>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Pourcentage (%)</label>
                        <input
                            type="number"
                            value={saleForm.percent}
                            onChange={(e) => setSaleForm({ ...saleForm, percent: Number(e.target.value) })}
                            style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd', width: '100%' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Message</label>
                        <input
                            type="text"
                            value={saleForm.msg}
                            placeholder="Ex: Happy Hour!"
                            onChange={(e) => setSaleForm({ ...saleForm, msg: e.target.value })}
                            style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd', width: '100%' }}
                        />
                    </div>

                    <button
                        className="btn"
                        style={{ backgroundColor: 'var(--color-dark)', color: 'white' }}
                        onClick={handleSaleUpdate}
                    >
                        Enregistrer
                    </button>
                </div>
            </div>

            <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                            <th style={{ padding: '1rem' }}>Saveur</th>
                            <th style={{ padding: '1rem' }}>Stock Actuel</th>
                            <th style={{ padding: '1rem' }}>Coût Revient (COGS)</th>
                            <th style={{ padding: '1rem' }}>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {flavors.map(flavor => (
                            <tr key={flavor.id} style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '1rem', fontWeight: 600 }}>{flavor.name}</td>
                                <td style={{ padding: '1rem' }}>
                                    <span style={{
                                        padding: '0.5rem 1rem',
                                        borderRadius: '20px',
                                        backgroundColor: (flavor.stock || 0) < 10 ? '#FFF5F5' : '#F0FFF4',
                                        color: (flavor.stock || 0) < 10 ? 'red' : 'green',
                                        fontWeight: 'bold'
                                    }}>
                                        {flavor.stock !== undefined ? flavor.stock : 'N/A'}
                                    </span>
                                </td>
                                <td style={{ padding: '1rem' }}>
                                    <input
                                        type="number"
                                        defaultValue={flavor.cost || 0}
                                        onBlur={(e) => flavor.id && updateFlavor(flavor.id, 'cost', parseFloat(e.target.value))}
                                        style={{ width: '80px', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: '#888' }}>/unité</span>
                                </td>
                                <td style={{ padding: '1rem', display: 'flex', gap: '0.5rem' }}>
                                    <button
                                        onClick={() => flavor.id && updateFlavor(flavor.id, 'stock', (flavor.stock || 0) + 10)}
                                        className="btn"
                                        style={{ padding: '0.5rem 1rem', fontSize: '0.9rem', backgroundColor: '#eee' }}
                                    >
                                        +10 Stock
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Shift Reports Section */}
            <div style={{ marginTop: '2rem', backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', border: '1px solid #eee' }}>
                <h2 style={{ marginBottom: '1rem' }}>🔐 Rapports de Fermeture (Shift Reports)</h2>
                <ShiftReportsTable />
            </div>

            <div style={{ marginTop: '2rem', backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', border: '1px solid #eee' }}>
                <h2 style={{ marginBottom: '1rem' }}>🛒 Rapports d'Achats (Procurement)</h2>
                <ProcurementTable />
            </div>

            <PayrollCalculator />
        </div >
    );
};

const ShiftReportsTable: React.FC = () => {
    const [reports, setReports] = useState<any[]>([]);

    useEffect(() => {
        const fetchReports = async () => {
            const q = query(collection(db, 'shift_closes'), orderBy('timestamp', 'desc'));
            const snapshot = await getDocs(q);
            setReports(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        };
        fetchReports();
    }, []);

    if (reports.length === 0) return <p style={{ color: '#888' }}>Aucun rapport de fermeture trouvé.</p>;

    return (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                    <th style={{ padding: '1rem' }}>Date/Heure</th>
                    <th style={{ padding: '1rem' }}>Déclaré (Tiroir)</th>
                    <th style={{ padding: '1rem' }}>Attendu (Système)</th>
                    <th style={{ padding: '1rem' }}>Écart</th>
                    <th style={{ padding: '1rem' }}>Statut</th>
                </tr>
            </thead>
            <tbody>
                {reports.map((report) => (
                    <tr key={report.id} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ padding: '1rem' }}>
                            {report.timestamp?.seconds ? new Date(report.timestamp.seconds * 1000).toLocaleString() : 'N/A'}
                        </td>
                        <td style={{ padding: '1rem', fontWeight: 'bold' }}>
                            ${report.declaredCash?.toFixed(2)}
                        </td>
                        <td style={{ padding: '1rem', color: '#666' }}>
                            ${report.expectedCash?.toFixed(2)}
                        </td>
                        <td style={{ padding: '1rem', fontWeight: 'bold', color: report.variance < 0 ? 'red' : (report.variance > 0 ? 'orange' : 'green') }}>
                            {report.variance > 0 ? '+' : ''}{report.variance?.toFixed(2)}
                        </td>
                        <td style={{ padding: '1rem' }}>
                            <span style={{
                                padding: '0.4rem 0.8rem',
                                borderRadius: '4px',
                                backgroundColor: report.status === 'MATCH' ? '#d4edda' : '#f8d7da',
                                color: report.status === 'MATCH' ? '#155724' : '#721c24',
                                fontWeight: 'bold',
                                fontSize: '0.9rem'
                            }}>
                                {report.status === 'MATCH' ? '✅ OK' : '⚠️ ERREUR'}
                            </span>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

const ProcurementTable: React.FC = () => {
    const [logs, setLogs] = useState<any[]>([]);

    useEffect(() => {
        const fetchLogs = async () => {
            const q = query(collection(db, 'procurement_logs'), orderBy('timestamp', 'desc'));
            const snapshot = await getDocs(q);
            setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        };
        fetchLogs();
    }, []);

    if (logs.length === 0) return <p style={{ color: '#888' }}>Aucun achat enregistré.</p>;

    return (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                    <th style={{ padding: '1rem' }}>Date</th>
                    <th style={{ padding: '1rem' }}>Article</th>
                    <th style={{ padding: '1rem' }}>Vendeur</th>
                    <th style={{ padding: '1rem' }}>Prix Total</th>
                    <th style={{ padding: '1rem' }}>Flags</th>
                    <th style={{ padding: '1rem' }}>Preuve</th>
                    <th style={{ padding: '1rem' }}>Carte</th>
                </tr>
            </thead>
            <tbody>
                {logs.map((log) => (
                    <tr key={log.id} style={{ borderBottom: '1px solid #eee', backgroundColor: log.flagged ? '#fff3cd' : 'transparent' }}>
                        <td style={{ padding: '1rem' }}>
                            {log.timestamp?.seconds ? new Date(log.timestamp.seconds * 1000).toLocaleString() : 'N/A'}
                            <div style={{ fontSize: '0.8rem', color: '#666' }}>{log.user}</div>
                        </td>
                        <td style={{ padding: '1rem', fontWeight: 600 }}>
                            {log.itemName}
                            <div style={{ fontSize: '0.8rem', fontWeight: 'normal' }}>{log.quantity} units @ ${log.unitPrice}</div>
                        </td>
                        <td style={{ padding: '1rem' }}>{log.vendor}</td>
                        <td style={{ padding: '1rem', fontWeight: 'bold' }}>${log.totalPrice?.toFixed(2)}</td>
                        <td style={{ padding: '1rem' }}>
                            {log.flagged && <span style={{ color: '#856404', fontWeight: 'bold' }}>⚠️ PRICE HIGH</span>}
                        </td>
                        <td style={{ padding: '1rem' }}>
                            <span style={{ fontSize: '1.5rem', cursor: 'pointer' }} title="View Photo">📸</span>
                        </td>
                        <td style={{ padding: '1rem' }}>
                            {log.location ? (
                                <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${log.location.lat},${log.location.lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ textDecoration: 'none' }}
                                >
                                    📍 Map
                                </a>
                            ) : (
                                <span style={{ color: '#ccc' }}>No GPS</span>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

const PayrollCalculator: React.FC = () => {
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [baseSalary, setBaseSalary] = useState(150);
    const [salesTarget, setSalesTarget] = useState(600);
    const [calculation, setCalculation] = useState<any>(null);

    const calculatePayroll = async () => {
        if (!startDate || !endDate) return alert('Select dates');

        const start = new Date(startDate);
        const end = new Date(endDate);
        end.setHours(23, 59, 59);

        // 1. Trust Bonus (Shift Closes)
        const closeQ = query(
            collection(db, 'shift_closes'),
            where('timestamp', '>=', start),
            where('timestamp', '<=', end)
        );
        const closeSnaps = await getDocs(closeQ);
        const discrepancies = closeSnaps.docs.filter(d => d.data().status === 'DISCREPANCY').length;
        const trustBonus = discrepancies === 0 && closeSnaps.size > 0 ? 20 : 0; // Simple rule: Perfect record = $20

        // 2. Efficiency Bonus (Audit Adjustments)
        const auditQ = query(
            collection(db, 'inventory_events'),
            where('type', '==', 'audit_adjustment'),
            where('timestamp', '>=', start),
            where('timestamp', '<=', end)
        );
        const auditSnaps = await getDocs(auditQ);
        let totalLossUnits = 0;
        auditSnaps.docs.forEach(d => {
            const delta = d.data().delta || 0;
            if (delta < 0) totalLossUnits += Math.abs(delta);
        });
        // Rule: If lost items < 5 (generous buffer), get bonus.
        // In reality, you'd calculate value. MVP: Unit count.
        const efficiencyBonus = totalLossUnits < 5 ? 20 : 0;

        // 3. Commission (Sales)
        // MVP: Client-side filter for orders if compound index issues, but let's try date query
        const salesQ = query(
            collection(db, 'orders'),
            where('timestamp', '>=', start),
            where('timestamp', '<=', end)
        );
        const salesSnaps = await getDocs(salesQ);
        let totalSales = 0;
        salesSnaps.docs.forEach(d => {
            totalSales += (d.data().total || 0);
        });

        const commission = totalSales > salesTarget ? (totalSales - salesTarget) * 0.10 : 0;

        setCalculation({
            sales: totalSales,
            trustBonus,
            efficiencyBonus,
            commission,
            discrepancies,
            totalLossUnits,
            finalPay: baseSalary + trustBonus + efficiencyBonus + commission
        });
    };

    return (
        <div style={{ marginTop: '2rem', backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', border: '1px solid #eee' }}>
            <h2 style={{ marginBottom: '1rem' }}>💰 Calculateur de Paie (Bonus System)</h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                    <label style={{ display: 'block', fontSize: '0.8rem' }}>Début</label>
                    <input type="date" className="form-control" value={startDate} onChange={e => setStartDate(e.target.value)} style={{ width: '100%', padding: '0.5rem' }} />
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.8rem' }}>Fin</label>
                    <input type="date" className="form-control" value={endDate} onChange={e => setEndDate(e.target.value)} style={{ width: '100%', padding: '0.5rem' }} />
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.8rem' }}>Salaire Base ($)</label>
                    <input type="number" className="form-control" value={baseSalary} onChange={e => setBaseSalary(parseFloat(e.target.value))} style={{ width: '100%', padding: '0.5rem' }} />
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.8rem' }}>Obj. Vente ($)</label>
                    <input type="number" className="form-control" value={salesTarget} onChange={e => setSalesTarget(parseFloat(e.target.value))} style={{ width: '100%', padding: '0.5rem' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'end' }}>
                    <button onClick={calculatePayroll} className="btn btn-primary" style={{ width: '100%' }}>Calculer</button>
                </div>
            </div>

            {calculation && (
                <div style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px', border: '1px solid #ddd' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }}>
                        <div>
                            <h4 style={{ marginBottom: '0.5rem', borderBottom: '1px solid #ccc' }}>1. Trust Bonus</h4>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Discrepancies:</span>
                                <strong>{calculation.discrepancies}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: calculation.trustBonus > 0 ? 'green' : 'red', fontWeight: 'bold' }}>
                                <span>Bonus:</span>
                                <span>${calculation.trustBonus}</span>
                            </div>
                        </div>

                        <div>
                            <h4 style={{ marginBottom: '0.5rem', borderBottom: '1px solid #ccc' }}>2. Efficiency Bonus</h4>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Lost Items:</span>
                                <strong>{calculation.totalLossUnits}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: calculation.efficiencyBonus > 0 ? 'green' : 'red', fontWeight: 'bold' }}>
                                <span>Bonus:</span>
                                <span>${calculation.efficiencyBonus}</span>
                            </div>
                        </div>

                        <div>
                            <h4 style={{ marginBottom: '0.5rem', borderBottom: '1px solid #ccc' }}>3. Commission</h4>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Total Sales:</span>
                                <strong>${calculation.sales.toFixed(2)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Target:</span>
                                <span>${salesTarget}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: calculation.commission > 0 ? 'green' : '#666', fontWeight: 'bold' }}>
                                <span>Comm (10%):</span>
                                <span>${calculation.commission.toFixed(2)}</span>
                            </div>
                        </div>
                    </div>

                    <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '2px dashed #ccc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0 }}>Total Pay Check:</h3>
                        <h2 style={{ margin: 0, color: 'var(--color-primary)' }}>${calculation.finalPay.toFixed(2)}</h2>
                    </div>
                </div>
            )}
        </div>
    );
};

const SmartRestockWidget: React.FC<{ flavors: Flavor[] }> = ({ flavors }) => {
    const [velocity, setVelocity] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const calculateVelocity = async () => {
            const today = new Date();
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(today.getDate() - 7);

            const q = query(
                collection(db, 'orders'),
                where('timestamp', '>=', sevenDaysAgo)
            );

            const snapshot = await getDocs(q);
            const salesCount: Record<string, number> = {};

            snapshot.docs.forEach(doc => {
                const items = doc.data().items || [];
                items.forEach((item: any) => {
                    salesCount[item.flavorId] = (salesCount[item.flavorId] || 0) + item.quantity;
                });
            });

            // Calculate Daily Velocity (Total / 7)
            const dailyVelocity: Record<string, number> = {};
            Object.keys(salesCount).forEach(id => {
                dailyVelocity[id] = salesCount[id] / 7;
            });

            setVelocity(dailyVelocity);
            setLoading(false);
        };

        calculateVelocity();
    }, []);

    if (loading) return <div>Analyzing Sales Velocity...</div>;

    // Filter for items needing restock (< 3 days)
    const alerts = flavors.map(f => {
        const vel = (f.id && velocity[f.id]) || 0;
        const daysRemaining = vel > 0 ? (f.stock || 0) / vel : 999; // 999 if no sales
        return {
            ...f,
            velocity: vel,
            daysRemaining
        };
    }).filter(f => f.daysRemaining < 3)
        .sort((a, b) => a.daysRemaining - b.daysRemaining);

    return (
        <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '2rem', border: '2px solid #dc3545' }}>
            <h2 style={{ color: '#dc3545', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                🚨 Smart Restock Alerts (Critical)
            </h2>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>
                Based on your last 7 days of sales, these items will run out in less than 3 days.
            </p>

            {alerts.length === 0 ? (
                <div style={{ color: 'green', fontWeight: 'bold' }}>✅ All stock levels healthy! ({'>'} 3 days coverage)</div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                    {alerts.map(item => (
                        <div key={item.id} style={{
                            border: '1px solid #f5c6cb',
                            backgroundColor: '#f8d7da',
                            padding: '1rem',
                            borderRadius: '8px',
                            color: '#721c24'
                        }}>
                            <div style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '0.5rem' }}>{item.name}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <span>Current Stock:</span>
                                <strong>{item.stock} units</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <span>Avg Sales/Day:</span>
                                <span>{item.velocity.toFixed(1)} units</span>
                            </div>
                            <div style={{
                                marginTop: '0.5rem',
                                paddingTop: '0.5rem',
                                borderTop: '1px solid #f5c6cb',
                                fontWeight: 'bold',
                                fontSize: '1.2rem',
                                textAlign: 'right'
                            }}>
                                {item.daysRemaining.toFixed(1)} Days Left
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const SalesPredictor: React.FC = () => {
    const [forecast, setForecast] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [avgSales] = useState(150); // Hardcoded baseline for MVP, or calculate from history

    useEffect(() => {
        const fetchWeather = async () => {
            try {
                // Kinshasa Coordinates: -4.4419, 15.2663
                const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=-4.4419&longitude=15.2663&daily=weathercode,temperature_2m_max,precipitation_sum&timezone=auto');
                const data = await res.json();

                const daily = data.daily;
                const next5Days = [];

                for (let i = 0; i < 5; i++) {
                    const temp = daily.temperature_2m_max[i];
                    const rain = daily.precipitation_sum[i];
                    const date = new Date(daily.time[i]);

                    // Algorithm Logic (tuned for Kinshasa tropical climate)
                    // Brief afternoon storms are normal — only sustained heavy rain hurts sales
                    let multiplier = 1.0;
                    let reason = "Normal Sales";
                    let icon = "☁️";

                    if (rain > 10) {
                        multiplier = 0.5;
                        reason = "Fortes pluies (>10mm)";
                        icon = "🌧️";
                    } else if (rain > 5) {
                        multiplier = 0.7;
                        reason = "Pluies moderees";
                        icon = "🌦️";
                    } else if (rain > 2 && temp > 30) {
                        multiplier = 1.0;
                        reason = "Averses + chaleur";
                        icon = "⛈️";
                    } else if (rain > 2) {
                        multiplier = 0.85;
                        reason = "Averses legeres";
                        icon = "🌦️";
                    } else if (temp > 32) {
                        multiplier = 1.5;
                        reason = "Chaleur intense (>32°C)";
                        icon = "🔥";
                    } else if (temp >= 25) {
                        multiplier = 1.2;
                        reason = "Temps chaud";
                        icon = "☀️";
                    }

                    next5Days.push({
                        date: date.toLocaleDateString('fr-FR', { weekday: 'short' }),
                        temp,
                        rain,
                        multiplier,
                        reason,
                        icon,
                        predicted: avgSales * multiplier
                    });
                }
                setForecast(next5Days);
                setLoading(false);
            } catch (e) {
                console.error("Weather fetch failed", e);
                setLoading(false);
            }
        };
        fetchWeather();
    }, [avgSales]);

    if (loading) return <div>Loading Forecast...</div>;

    const insights = [];
    const highDemandDays = forecast.filter(d => d.multiplier > 1.2).length;
    const rainyDays = forecast.filter(d => d.multiplier < 0.6).length;

    if (highDemandDays > 0) insights.push({ type: 'good', msg: `🔥 High demand expected for ${highDemandDays} days! Stock up on Milk & Cones.` });
    if (rainyDays > 0) insights.push({ type: 'bad', msg: `🌧️ Rain expected for ${rainyDays} days. Reduce staff scheduler.` });

    // Check for "Tomorrow" specifically for promos
    if (forecast[0] && forecast[0].multiplier < 0.6) {
        insights.push({ type: 'promo', msg: "💡 Rain tomorrow! Send 'Rainy Day Special' WhatsApp blast?" });
    }

    return (
        <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '2rem', border: '2px solid #007bff' }}>
            <h2 style={{ color: '#007bff', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                🤖 Smart Prediction Engine
            </h2>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>
                AI Forecast based on Weather in Kinshasa
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem', marginBottom: '1.5rem', textAlign: 'center' }}>
                {forecast.map((day, idx) => (
                    <div key={idx} style={{
                        padding: '0.8rem',
                        borderRadius: '8px',
                        backgroundColor: day.multiplier > 1 ? '#d4edda' : (day.multiplier < 1 ? '#f8d7da' : '#f8f9fa'),
                        border: '1px solid #ddd'
                    }}>
                        <div style={{ fontWeight: 'bold' }}>{day.date}</div>
                        <div style={{ fontSize: '1.5rem', margin: '0.5rem 0' }}>{day.icon}</div>
                        <div style={{ fontSize: '0.9rem' }}>{day.temp}°C</div>
                        <div style={{ fontSize: '0.8rem', color: '#666' }}>{day.rain}mm</div>
                        <div style={{ fontWeight: 'bold', marginTop: '0.5rem', color: '#333' }}>${day.predicted.toFixed(0)}</div>
                    </div>
                ))}
            </div>

            <div style={{ backgroundColor: '#f0f7ff', padding: '1rem', borderRadius: '8px' }}>
                <h4 style={{ margin: '0 0 0.5rem 0' }}>🧠 AI Recommendations:</h4>
                <ul style={{ margin: 0, paddingLeft: '1.5rem' }}>
                    {insights.length > 0 ? insights.map((insight, idx) => (
                        <li key={idx} style={{
                            color: insight.type === 'good' ? 'green' : (insight.type === 'bad' ? 'red' : '#0056b3'),
                            fontWeight: 600,
                            marginBottom: '0.3rem'
                        }}>
                            {insight.msg}
                        </li>
                    )) : (
                        <li>No special actions needed. Business as usual.</li>
                    )}
                </ul>
            </div>
        </div>
    );
};

const TimesheetTable: React.FC = () => {
    const [logs, setLogs] = useState<any[]>([]);

    useEffect(() => {
        const fetchLogs = async () => {
            const q = query(collection(db, 'time_logs'), orderBy('timestamp', 'desc'), limit(20));
            const snapshot = await getDocs(q);
            setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        };
        fetchLogs();
    }, []);

    return (
        <div style={{ backgroundColor: 'white', borderRadius: '15px', padding: '2rem', boxShadow: 'var(--shadow-sm)', marginBottom: '2rem', border: '1px solid #6c757d' }}>
            <h2 style={{ color: '#6c757d', marginBottom: '1rem' }}>⏳ Employee Timesheet (Last 20 Events)</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                        <th style={{ padding: '0.5rem' }}>Time</th>
                        <th style={{ padding: '0.5rem' }}>Action</th>
                        <th style={{ padding: '0.5rem' }}>User</th>
                    </tr>
                </thead>
                <tbody>
                    {logs.map(log => (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                            <td style={{ padding: '0.5rem' }}>
                                {log.timestamp?.seconds ? new Date(log.timestamp.seconds * 1000).toLocaleString() : 'Just now'}
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                                <span style={{
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '4px',
                                    backgroundColor: log.type === 'CLOCK_IN' ? '#d4edda' : '#f8d7da',
                                    color: log.type === 'CLOCK_IN' ? '#155724' : '#721c24',
                                    fontWeight: 'bold',
                                    fontSize: '0.8rem'
                                }}>
                                    {log.type === 'CLOCK_IN' ? 'IN' : 'OUT'}
                                </span>
                            </td>
                            <td style={{ padding: '0.5rem' }}>{log.email}</td>
                        </tr>
                    ))}
                    {logs.length === 0 && <tr><td colSpan={3} style={{ padding: '1rem', color: '#888' }}>No records found.</td></tr>}
                </tbody>
            </table>
        </div>
    );
};

export default Admin;
