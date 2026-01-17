import React, { useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { Link, useSearchParams } from 'react-router-dom';

const PaymentSuccess: React.FC = () => {
    const { clearCart } = useCart();
    const [searchParams] = useSearchParams();
    const status = searchParams.get('status');
    // const txRef = searchParams.get('tx_ref'); // Can be used for verification

    useEffect(() => {
        if (status === 'successful' || status === 'completed') {
            clearCart();
        }
    }, [status, clearCart]);

    return (
        <div className="container section-padding" style={{ textAlign: 'center', marginTop: '4rem' }}>
            {status === 'successful' || status === 'completed' ? (
                <>
                    <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>🎉</div>
                    <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Paiement Réussi!</h1>
                    <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                        Merci pour votre commande. Elle est en cours de préparation.
                    </p>
                    <Link to="/menu" className="btn btn-primary">Retour au Menu</Link>
                </>
            ) : (
                <>
                    <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>⚠️</div>
                    <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Paiement non confirmé</h1>
                    <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                        Il semble qu'il y ait eu un problème ou une annulation.
                    </p>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                        <Link to="/cart" className="btn btn-primary">Retour au Panier</Link>
                        <Link to="/" className="btn">Accueil</Link>
                    </div>
                </>
            )}
        </div>
    );
};

export default PaymentSuccess;
