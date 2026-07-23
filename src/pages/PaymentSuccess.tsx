import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { OrderService } from '../services/OrderService';
import type { Order } from '../models/Schemas';

/**
 * Landing page after a hosted-payment-page redirect (real provider). The
 * provider webhook is what actually marks the order PAID — we do NOT trust the
 * `?status=` query param for that. Instead we subscribe to the order document
 * and reflect its real server-side status. The param only decides whether to
 * clear the cart optimistically.
 */
const PaymentSuccess: React.FC = () => {
    const { clearCart } = useCart();
    const [searchParams] = useSearchParams();
    const orderId = searchParams.get('orderId');
    const statusParam = searchParams.get('status');

    const [order, setOrder] = useState<(Order & { id: string }) | null>(null);
    const [checking, setChecking] = useState(!!orderId);

    useEffect(() => {
        // The provider says it went through — safe to empty the cart.
        if (statusParam === 'successful' || statusParam === 'completed') {
            clearCart();
        }
    }, [statusParam, clearCart]);

    useEffect(() => {
        if (!orderId) return;
        const unsub = OrderService.subscribeOrder(
            orderId,
            (o) => { setOrder(o); setChecking(false); },
            () => setChecking(false),
        );
        return () => unsub();
    }, [orderId]);

    // Server-confirmed states.
    const paidStatuses = ['PAID', 'PREPARING', 'READY_FOR_PICKUP', 'FULFILLED', 'COMPLETED'];
    const isConfirmed = order ? paidStatuses.includes(order.status as string) : false;
    const isPending = order ? order.status === 'PENDING_PAYMENT' : false;

    return (
        <div className="container section-padding" style={{ textAlign: 'center', marginTop: '4rem' }}>
            {checking ? (
                <>
                    <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>⏳</div>
                    <h1 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Vérification du paiement...</h1>
                    <p style={{ color: '#666' }}>Un instant, nous confirmons votre paiement.</p>
                </>
            ) : isConfirmed ? (
                <>
                    <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>🎉</div>
                    <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Paiement Réussi!</h1>
                    <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                        Merci pour votre commande {order?.orderNumber ? `#${order.orderNumber}` : ''}. Elle est en cours de préparation.
                    </p>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                        <Link to="/orders" className="btn btn-primary">Suivre ma commande</Link>
                        <Link to="/menu" className="btn btn-outline">Retour au Menu</Link>
                    </div>
                </>
            ) : isPending ? (
                <>
                    <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>⏳</div>
                    <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Paiement en attente</h1>
                    <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                        Nous n'avons pas encore reçu la confirmation. Si vous avez validé sur votre téléphone,
                        cette page se mettra à jour automatiquement.
                    </p>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                        <Link to="/orders" className="btn btn-primary">Mes commandes</Link>
                        <Link to="/cart" className="btn btn-outline">Retour au Panier</Link>
                    </div>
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
                        <Link to="/" className="btn btn-outline">Accueil</Link>
                    </div>
                </>
            )}
        </div>
    );
};

export default PaymentSuccess;
