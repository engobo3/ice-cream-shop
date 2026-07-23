import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { OrderService } from '../services/OrderService';
import { useAuth } from '../context/AuthContext';
import { timestampToDate } from '../utils/timestamp';
import type { Order } from '../models/Schemas';

type OrderWithId = Order & { id: string };

/**
 * Status → French label + color. `FULFILLED` is the legacy "ready" value and
 * is shown identically to READY_FOR_PICKUP so historic orders stay readable.
 */
const STATUS_DISPLAY: Record<string, { label: string; color: string }> = {
    PENDING_PAYMENT:   { label: 'En attente de paiement', color: '#6c757d' },
    PAID:              { label: 'Payée',                  color: '#0d6efd' },
    PREPARING:         { label: 'En préparation',         color: '#fd7e14' },
    READY_FOR_PICKUP:  { label: 'Prête',                  color: '#28a745' },
    FULFILLED:         { label: 'Prête',                  color: '#28a745' },
    COMPLETED:         { label: 'Récupérée',              color: '#198754' },
    CANCELLED:         { label: 'Annulée',                color: '#dc3545' },
};

const formatDate = (ts: Order['timestamp']): string => {
    const d = timestampToDate(ts);
    if (!d) return '—';
    return d.toLocaleString('fr-FR', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
};

const MyOrders: React.FC = () => {
    const { currentUser } = useAuth();
    const [orders, setOrders] = useState<OrderWithId[]>([]);
    // Initialise `loading` from auth state so the !currentUser branch doesn't
    // need to setState inside the effect (a no-op that the react-hooks lint
    // flags as a cascading-render risk).
    const [loading, setLoading] = useState(!!currentUser);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!currentUser) return;
        const unsub = OrderService.subscribeUserOrders(
            currentUser.uid,
            (list) => { setOrders(list); setLoading(false); setError(false); },
            () => { setLoading(false); setError(true); }, // don't hang on Chargement
        );
        return () => unsub();
    }, [currentUser]);

    if (!currentUser) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <h1>Mes commandes</h1>
                <p style={{ color: '#666', marginTop: '1.5rem' }}>
                    Connectez-vous pour voir vos commandes.
                </p>
                <Link to="/login" className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-block' }}>
                    Se connecter
                </Link>
            </div>
        );
    }

    if (loading) {
        return <div className="container section-padding">Chargement...</div>;
    }

    if (error) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <h1>Mes commandes</h1>
                <p style={{ color: '#b71c1c', marginTop: '1.5rem' }}>
                    Impossible de charger vos commandes. Vérifiez votre connexion et réessayez.
                </p>
                <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => window.location.reload()}>
                    Réessayer
                </button>
            </div>
        );
    }

    if (orders.length === 0) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <h1>Mes commandes</h1>
                <p style={{ color: '#666', marginTop: '1.5rem' }}>
                    Vous n'avez pas encore de commande.
                </p>
                <Link to="/menu" className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-block' }}>
                    Voir le menu
                </Link>
            </div>
        );
    }

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '0.5rem' }}>Mes commandes</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                {orders.length} commande{orders.length !== 1 ? 's' : ''}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {orders.map(order => {
                    const status = STATUS_DISPLAY[order.status as string] ?? {
                        label: order.status as string, color: '#6c757d',
                    };
                    const itemCount = (order.items || []).reduce((sum, i) => sum + (i.quantity || 0), 0);
                    return (
                        <Link
                            key={order.id}
                            to={`/orders/${order.id}`}
                            style={{
                                textDecoration: 'none', color: 'inherit',
                                background: 'white', borderRadius: '10px', padding: '1rem 1.25rem',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                                borderLeft: `4px solid ${status.color}`,
                                display: 'block',
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                                        Commande {order.orderNumber ? `#${order.orderNumber}` : ''}
                                    </div>
                                    <div style={{ color: '#666', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                                        {formatDate(order.timestamp)} • {itemCount} article{itemCount !== 1 ? 's' : ''}
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{
                                        display: 'inline-block', padding: '0.2rem 0.7rem',
                                        borderRadius: '999px', backgroundColor: status.color,
                                        color: 'white', fontSize: '0.75rem', fontWeight: 700,
                                        textTransform: 'uppercase',
                                    }}>
                                        {status.label}
                                    </div>
                                    <div style={{ fontWeight: 700, marginTop: '0.4rem' }}>
                                        ${((order.totalPrice || 0) / 100).toFixed(2)}
                                    </div>
                                </div>
                            </div>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
};

export default MyOrders;
