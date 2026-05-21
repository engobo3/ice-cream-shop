import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import type { Flavor } from '../models/Schemas';

interface OrderModalProps {
    flavor: Flavor | null;
    onClose: () => void;
}

const OrderModal: React.FC<OrderModalProps> = ({ flavor, onClose }) => {
    const { addToCart } = useCart();
    const [type, setType] = useState<'cornet' | 'pot' | 'sachet'>('cornet');
    const [quantity, setQuantity] = useState(1);
    const [success, setSuccess] = useState(false);

    if (!flavor || !flavor.id) return null;
    const flavorId = flavor.id;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        addToCart({
            flavorId,
            name: flavor.name,
            price: flavor.price, // Already number (cents)
            type,
            quantity,
            image: flavor.image ?? ''
        });

        setSuccess(true);
        setTimeout(() => {
            onClose();
            setSuccess(false);
            setQuantity(1);
        }, 1500);
    };

    return (
        <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            backdropFilter: 'blur(5px)'
        }} onClick={onClose}>
            <div style={{
                backgroundColor: 'var(--color-white)',
                padding: '2rem',
                borderRadius: '20px',
                width: '90%',
                maxWidth: '400px',
                position: 'relative',
                boxShadow: 'var(--shadow-lg)'
            }} onClick={e => e.stopPropagation()}>

                {success ? (
                    <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🛒</div>
                        <h2 style={{ color: 'var(--color-primary)' }}>Ajouté au panier!</h2>
                    </div>
                ) : (
                    <>
                        <h2 style={{ marginBottom: '0.5rem' }}>{flavor.name}</h2>
                        <p style={{ color: 'var(--color-text)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                            Choisissez votre format.
                        </p>

                        <form onSubmit={handleSubmit}>
                            <div style={{ marginBottom: '2rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Format</label>
                                <div style={{ display: 'flex', gap: '1rem' }}>
                                    <button
                                        type="button"
                                        onClick={() => setType('cornet')}
                                        style={{
                                            flex: 1,
                                            padding: '1rem',
                                            borderRadius: '10px',
                                            border: type === 'cornet' ? '2px solid var(--color-primary)' : '1px solid #ddd',
                                            backgroundColor: type === 'cornet' ? '#FFF5F5' : 'white',
                                            fontWeight: 600
                                        }}
                                    >
                                        🥨 Cornet
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setType('pot')}
                                        style={{
                                            flex: 1,
                                            padding: '1rem',
                                            borderRadius: '10px',
                                            border: type === 'pot' ? '2px solid var(--color-primary)' : '1px solid #ddd',
                                            backgroundColor: type === 'pot' ? '#FFF5F5' : 'white',
                                            fontWeight: 600
                                        }}
                                    >
                                        🥣 Pot
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setType('sachet')}
                                        style={{
                                            flex: 1,
                                            padding: '1rem',
                                            borderRadius: '10px',
                                            border: type === 'sachet' ? '2px solid var(--color-primary)' : '1px solid #ddd',
                                            backgroundColor: type === 'sachet' ? '#FFF5F5' : 'white',
                                            fontWeight: 600
                                        }}
                                    >
                                        🧊 Sachet
                                    </button>
                                </div>
                            </div>

                            <div style={{ marginBottom: '2rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Quantité</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <button
                                        type="button"
                                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                        style={{ width: '40px', height: '40px', borderRadius: '50%', border: '1px solid #ddd', background: 'white', cursor: 'pointer', fontSize: '1.2rem' }}
                                    >-</button>
                                    <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{quantity}</span>
                                    <button
                                        type="button"
                                        onClick={() => setQuantity(quantity + 1)}
                                        style={{ width: '40px', height: '40px', borderRadius: '50%', border: '1px solid #ddd', background: 'white', cursor: 'pointer', fontSize: '1.2rem' }}
                                    >+</button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary"
                                style={{ width: '100%', borderRadius: '10px' }}
                            >
                                Ajouter au Panier
                            </button>
                        </form>

                        <button
                            onClick={onClose}
                            style={{
                                position: 'absolute',
                                top: '1rem',
                                right: '1rem',
                                background: 'none',
                                fontSize: '1.5rem',
                                cursor: 'pointer',
                                color: 'var(--color-text)'
                            }}
                        >
                            ×
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

export default OrderModal;
