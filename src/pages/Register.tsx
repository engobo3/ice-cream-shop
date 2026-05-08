
import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

const Register: React.FC = () => {
    const { items, addToCart, updateQuantity, totalPrice, clearCart } = useCart();
    const { currentUser } = useAuth();

    const [flavors, setFlavors] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('All');

    // Payment State
    const [paymentMode, setPaymentMode] = useState<'cash' | 'card' | 'mobile_money'>('cash');
    const [amountGiven, setAmountGiven] = useState('');
    const [processing, setProcessing] = useState(false);
    const [lastOrderChange, setLastOrderChange] = useState<string | null>(null);

    // Fetch Flavors
    useEffect(() => {
        const fetchFlavors = async () => {
            try {
                const querySnapshot = await getDocs(collection(db, "flavors"));
                const flavorData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setFlavors(flavorData);
            } catch (err) {
                console.error("Error fetching flavors:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchFlavors();
    }, []);

    // Filter Logic
    const filteredFlavors = flavors.filter(flavor => {
        const matchesSearch = flavor.name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = categoryFilter === 'All' || (flavor.category || 'Other') === categoryFilter; // Assuming category exists or default
        return matchesSearch && matchesCategory;
    });

    const categories = ['All', ...Array.from(new Set(flavors.map(f => f.category || 'Other')))];

    // Quick Add Handler
    const handleQuickAdd = (flavor: any) => {
        const price = typeof flavor.price === 'string'
            ? parseFloat(flavor.price.replace('$', ''))
            : flavor.price;

        addToCart({
            flavorId: flavor.id,
            name: flavor.name,
            price: price, // Normalized to number
            type: 'cornet', // Defaulting to cornet (lowercase)
            quantity: 1,
            image: flavor.image
        });
    };

    // Checkout Handler
    const handleCompleteOrder = async () => {
        if (items.length === 0) return;
        setProcessing(true);

        try {
            // Calculate Change
            let change = 0;
            if (paymentMode === 'cash') {
                const given = parseFloat(amountGiven) || 0;
                if (given < totalPrice) {
                    alert('Montant insuffisant!');
                    setProcessing(false);
                    return;
                }
                change = given - totalPrice;
            }

            // Save Order
            await addDoc(collection(db, 'orders'), {
                userId: currentUser?.uid || 'cashier',
                items,
                totalPrice: totalPrice.toFixed(2),
                status: 'completed',
                paymentMethod: paymentMode,
                salesChannel: 'POS',
                timestamp: serverTimestamp(),
                cashierId: currentUser?.uid
            });

            // Reset & Show Success
            setLastOrderChange(paymentMode === 'cash' ? change.toFixed(2) : null);
            clearCart();
            setAmountGiven('');
            // TODO: Print Receipt Logic here
        } catch (error) {
            console.error("POS Error:", error);
            alert("Erreur lors de la commande.");
        } finally {
            setProcessing(false);
        }
    };

    return (
        <div style={{ display: 'flex', height: 'calc(100vh - 100px)', overflow: 'hidden' }}>

            {/* LEFT: Product Grid (65%) */}
            <div style={{ flex: '0 0 65%', padding: '1rem', overflowY: 'auto', backgroundColor: '#f8f9fa' }}>
                {/* Filters */}
                <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                    <input
                        placeholder="🔍 Recherche..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd', flex: 1 }}
                    />
                    {categories.map(cat => (
                        <button
                            key={cat as string} // Cast to string to fix TS error
                            onClick={() => setCategoryFilter(cat as string)}
                            className={categoryFilter === cat ? 'btn btn-primary' : 'btn'}
                            style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
                        >
                            {cat as React.ReactNode}
                        </button>
                    ))}
                </div>

                {/* Grid */}
                {loading ? <p>Chargement...</p> : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '1rem' }}>
                        {filteredFlavors.map(flavor => (
                            <div
                                key={flavor.id}
                                onClick={() => handleQuickAdd(flavor)}
                                style={{
                                    backgroundColor: 'white',
                                    borderRadius: '12px',
                                    padding: '1rem',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                                    transition: 'transform 0.1s',
                                    textAlign: 'center'
                                }}
                                onMouseDown={e => e.currentTarget.style.transform = 'scale(0.95)'}
                                onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
                            >
                                <img src={flavor.image} alt={flavor.name} style={{ width: '80px', height: '80px', objectFit: 'contain', marginBottom: '0.5rem' }} />
                                <h4 style={{ fontSize: '0.9rem', marginBottom: '0.2rem' }}>{flavor.name}</h4>
                                <span style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>{flavor.price}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* RIGHT: Cart & Checkout (35%) */}
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', borderLeft: '1px solid #ddd', backgroundColor: 'white' }}>
                {/* Cart Items List */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '1rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Commande En Cours</h2>
                    {items.length === 0 ? (
                        <p style={{ color: '#888', fontStyle: 'italic' }}>Panier vide. Cliquez sur un produit.</p>
                    ) : (
                        items.map(item => (
                            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #eee', paddingBottom: '0.5rem' }}>
                                <div>
                                    <div style={{ fontWeight: 'bold' }}>{item.name}</div>
                                    <div style={{ fontSize: '0.8rem', color: '#666' }}>{item.type}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <button onClick={() => updateQuantity(item.id, -1)} className="btn-small">-</button>
                                    <span>{item.quantity}</span>
                                    <button onClick={() => updateQuantity(item.id, 1)} className="btn-small">+</button>
                                </div>
                                <div style={{ fontWeight: 'bold' }}>
                                    ${(item.price * item.quantity).toFixed(2)}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Checkout Section */}
                <div style={{ padding: '1.5rem', borderTop: '2px solid #eee', backgroundColor: '#f9f9f9' }}>
                    {lastOrderChange !== null ? (
                        <div style={{ textAlign: 'center', padding: '1rem', backgroundColor: '#d1fae5', borderRadius: '8px', marginBottom: '1rem' }}>
                            <h3 style={{ color: '#065f46', marginBottom: '0.5rem' }}>Commande Terminée!</h3>
                            {parseFloat(lastOrderChange) > 0 && (
                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>
                                    Rendre: ${lastOrderChange}
                                </div>
                            )}
                            <button
                                onClick={() => setLastOrderChange(null)}
                                className="btn btn-primary"
                                style={{ marginTop: '1rem', width: '100%' }}
                            >
                                Nouvelle Commande
                            </button>
                        </div>
                    ) : (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1.5rem' }}>
                                <span>Total:</span>
                                <span>${totalPrice.toFixed(2)}</span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
                                <button
                                    className={`btn ${paymentMode === 'cash' ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => setPaymentMode('cash')}
                                >
                                    💵 Cash
                                </button>
                                <button
                                    className={`btn ${paymentMode === 'card' ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => setPaymentMode('card')}
                                >
                                    💳 Card
                                </button>
                                <button
                                    className={`btn ${paymentMode === 'mobile_money' ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => setPaymentMode('mobile_money')}
                                >
                                    📱 Mobile
                                </button>
                            </div>

                            {paymentMode === 'cash' && (
                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.2rem' }}>Montant Reçu ($)</label>
                                    <input
                                        type="number"
                                        value={amountGiven}
                                        onChange={e => setAmountGiven(e.target.value)}
                                        className="input-field"
                                        style={{ fontSize: '1.2rem', padding: '0.8rem', width: '100%' }}
                                        placeholder="0.00"
                                    />
                                    {amountGiven && parseFloat(amountGiven) >= totalPrice && (
                                        <div style={{ marginTop: '0.5rem', fontWeight: 'bold', color: 'green' }}>
                                            Change: ${(parseFloat(amountGiven) - totalPrice).toFixed(2)}
                                        </div>
                                    )}
                                </div>
                            )}

                            <button
                                onClick={handleCompleteOrder}
                                disabled={items.length === 0 || processing}
                                className="btn btn-primary"
                                style={{ width: '100%', padding: '1rem', fontSize: '1.2rem' }}
                            >
                                {processing ? 'Traitement...' : 'VALIDER (Payé)'}
                            </button>
                        </>
                    )}
                </div>
            </div>

            <style>{`
                .btn-small {
                    width: 25px; height: 25px;
                    border-radius: 50%;
                    border: 1px solid #ddd;
                    background: white;
                    cursor: pointer;
                    display: flex; align-items: center; justify-content: center;
                }
            `}</style>
        </div>
    );
};

export default Register;
