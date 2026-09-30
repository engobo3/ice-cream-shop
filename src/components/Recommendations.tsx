import React, { useState, useEffect } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

interface Recommendation {
    flavorId: string;
    name: string;
    price: number;
    image: string;
    reason: string;
}

const Recommendations: React.FC = () => {
    const { items, addToCart } = useCart();
    const { currentUser } = useAuth();
    const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchRecommendations = async () => {
        setLoading(true);
        try {
            const fn = httpsCallable(functions, 'getRecommendations');
            // userId is derived server-side from the auth token now.
            const result = await fn({
                cartItems: items.map(i => ({
                    flavorId: i.flavorId,
                    name: i.name,
                    type: i.type,
                })),
            });
            const data = result.data as any;
            setRecommendations(data.recommendations || []);
        } catch (err) {
            console.error('Recommendation error:', err);
        }
        setLoading(false);
    };

    useEffect(() => {
        // getRecommendations requires auth (it reads the caller's order history
        // and burns AI quota). Skip entirely for logged-out visitors.
        if (items.length === 0 || !currentUser) {
            setRecommendations([]);
            return;
        }

        const timer = setTimeout(() => {
            void fetchRecommendations();
        }, 500);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- re-fetch only when the item count or user changes, not on every cart edit
    }, [items.length, currentUser]);

    const handleAdd = (rec: Recommendation) => {
        addToCart({
            flavorId: rec.flavorId,
            name: rec.name,
            price: rec.price,
            type: 'cornet',
            quantity: 1,
            image: rec.image || '',
        });
    };

    if (items.length === 0) return null;

    return (
        <div style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#f8faf9', borderRadius: '12px' }}>
            <div style={{ fontWeight: 600, marginBottom: '0.75rem', fontSize: '0.95rem', color: 'var(--color-primary)' }}>
                You might also like...
            </div>

            {loading && recommendations.length === 0 && (
                <div style={{ fontSize: '0.85rem', color: '#888', padding: '0.5rem 0' }}>
                    Finding recommendations...
                </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', overflowX: 'auto' }}>
                {recommendations.map((rec) => (
                    <div
                        key={rec.flavorId}
                        style={{
                            minWidth: '180px',
                            backgroundColor: 'white',
                            borderRadius: '10px',
                            padding: '0.75rem',
                            boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.4rem',
                        }}
                    >
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{rec.name}</div>
                        <div style={{ fontSize: '0.8rem', color: '#666', lineHeight: 1.3, flex: 1 }}>{rec.reason}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.3rem' }}>
                            <span style={{ fontWeight: 600, color: 'var(--color-primary)' }}>
                                ${(rec.price / 100).toFixed(2)}
                            </span>
                            <button
                                onClick={() => handleAdd(rec)}
                                style={{
                                    padding: '0.3rem 0.6rem',
                                    borderRadius: '6px',
                                    border: '1px solid var(--color-primary)',
                                    backgroundColor: 'white',
                                    color: 'var(--color-primary)',
                                    cursor: 'pointer',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                }}
                            >
                                + Add
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Recommendations;
