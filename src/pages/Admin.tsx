import React, { useEffect, useState } from 'react';
import { collection, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useSale } from '../context/SaleContext';

import { useNavigate } from 'react-router-dom';

const Admin: React.FC = () => {
    const { currentUser, loading: authLoading } = useAuth();
    const { sale, toggleSale } = useSale();
    const navigate = useNavigate();
    const [flavors, setFlavors] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [saleForm, setSaleForm] = useState({ active: false, percent: 10, msg: '' });

    useEffect(() => {
        if (!currentUser) {
            navigate('/login');
            return;
        }
        fetchFlavors();
    }, [currentUser, navigate]);

    useEffect(() => {
        if (sale) {
            setSaleForm({ active: sale.isActive, percent: sale.discountPercentage, msg: sale.message });
        }
    }, [sale]);

    const fetchFlavors = async () => {
        const querySnapshot = await getDocs(collection(db, "flavors"));
        const flavorData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setFlavors(flavorData);
        setLoading(false);
    };

    useEffect(() => {
        if (currentUser) {
            fetchFlavors();
        }
    }, [currentUser]);

    if (authLoading || (!currentUser && loading)) return <div className="container section-padding">Chargement...</div>;
    if (!currentUser) return null;

    const updateStock = async (id: string, newStock: number) => {
        try {
            const flavorRef = doc(db, "flavors", id);
            await updateDoc(flavorRef, { stock: newStock });
            // Optimistic update
            setFlavors(prev => prev.map(f => f.id === id ? { ...f, stock: newStock } : f));
        } catch (error) {
            console.error("Error updating stock:", error);
            alert("Failed to update stock");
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
                                <td style={{ padding: '1rem', display: 'flex', gap: '0.5rem' }}>
                                    <button
                                        onClick={() => updateStock(flavor.id, (flavor.stock || 0) + 10)}
                                        className="btn"
                                        style={{ padding: '0.5rem 1rem', fontSize: '0.9rem', backgroundColor: '#eee' }}
                                    >
                                        +10
                                    </button>
                                    <button
                                        onClick={() => updateStock(flavor.id, 50)}
                                        className="btn btn-primary"
                                        style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
                                    >
                                        Reset (50)
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default Admin;
