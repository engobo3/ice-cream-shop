import React, { useState, useEffect } from 'react';
import { OrderService } from '../services/OrderService';
import type { Order } from '../models/Schemas';
import { useToast } from '../context/ToastContext';

type OrderWithId = Order & { id: string };

function formatTime(timestamp: any): string {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds ? timestamp.seconds * 1000 : timestamp);
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function minutesAgo(timestamp: any): number {
    if (!timestamp) return 0;
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds ? timestamp.seconds * 1000 : timestamp);
    return Math.floor((Date.now() - date.getTime()) / 60000);
}

function cleanPhone(phone: string): string {
    return phone.replace(/[\s\-().+]/g, '');
}

function buildWhatsAppUrl(phone: string, orderNumber?: number): string {
    const cleaned = cleanPhone(phone);
    // Add DRC country code if not present
    const fullNumber = cleaned.startsWith('243') ? cleaned : `243${cleaned}`;
    const message = encodeURIComponent(
        `Bonjour! Votre commande SCOOPS${orderNumber ? ` n°${orderNumber}` : ''} est prête. Venez la récupérer!`
    );
    return `https://wa.me/${fullNumber}?text=${message}`;
}

// Exported for testing
export { formatTime, minutesAgo, cleanPhone, buildWhatsAppUrl };

const KitchenOrders: React.FC = () => {
    const [orders, setOrders] = useState<OrderWithId[]>([]);
    const [loading, setLoading] = useState(true);
    const toast = useToast();

    useEffect(() => {
        const unsub = OrderService.subscribeTodayOrders((todayOrders) => {
            setOrders(todayOrders);
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const handleStartPreparing = async (orderId: string) => {
        try {
            await OrderService.markPreparing(orderId);
        } catch (err) {
            console.error('Error starting preparation:', err);
            toast.error('Erreur lors du démarrage de la préparation.');
        }
    };

    const handleMarkReady = async (orderId: string) => {
        try {
            await OrderService.markReady(orderId);
        } catch (err) {
            console.error('Error marking ready:', err);
            toast.error('Erreur lors de la mise à jour.');
        }
    };

    const handleMarkPickedUp = async (orderId: string) => {
        try {
            await OrderService.markCompleted(orderId);
        } catch (err) {
            console.error('Error marking picked up:', err);
            toast.error('Erreur lors de la mise à jour.');
        }
    };

    // Bucketing — legacy `FULFILLED` and lowercase `completed` are folded into
    // the appropriate new lanes so historic orders still appear correctly.
    const s = (o: OrderWithId) => o.status as string;
    const waiting   = orders.filter(o => s(o) === 'PAID');
    const preparing = orders.filter(o => s(o) === 'PREPARING' || s(o) === 'completed');
    const ready     = orders.filter(o => s(o) === 'READY_FOR_PICKUP' || s(o) === 'FULFILLED');
    const other     = orders.filter(o => !['PAID', 'PREPARING', 'completed', 'READY_FOR_PICKUP', 'FULFILLED'].includes(s(o)));

    if (loading) return <div className="container section-padding">Chargement des commandes...</div>;

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '0.5rem' }}>Commandes du Jour</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                {orders.length} commande{orders.length !== 1 ? 's' : ''} aujourd'hui
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
                {/* En attente Column */}
                <div>
                    <h2 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#6c757d' }}>
                        En attente ({waiting.length})
                    </h2>
                    {waiting.length === 0 ? (
                        <div style={emptyStyle}>Aucune commande en attente.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {waiting.map(order => (
                                <OrderCard
                                    key={order.id}
                                    order={order}
                                    onStartPreparing={() => handleStartPreparing(order.id)}
                                    variant="waiting"
                                />
                            ))}
                        </div>
                    )}
                </div>

                {/* En Preparation Column */}
                <div>
                    <h2 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#fd7e14' }}>
                        En Préparation ({preparing.length})
                    </h2>
                    {preparing.length === 0 ? (
                        <div style={emptyStyle}>Aucune commande en préparation.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {preparing.map(order => (
                                <OrderCard
                                    key={order.id}
                                    order={order}
                                    onMarkReady={() => handleMarkReady(order.id)}
                                    variant="preparing"
                                />
                            ))}
                        </div>
                    )}
                </div>

                {/* Pret Column */}
                <div>
                    <h2 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#28a745' }}>
                        Prêt! ({ready.length})
                    </h2>
                    {ready.length === 0 ? (
                        <div style={emptyStyle}>Aucune commande prête.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {ready.map(order => (
                                <OrderCard
                                    key={order.id}
                                    order={order}
                                    onMarkPickedUp={() => handleMarkPickedUp(order.id)}
                                    variant="ready"
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Other statuses */}
            {other.length > 0 && (
                <div style={{ marginTop: '2rem' }}>
                    <h2 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#6c757d' }}>
                        Autres ({other.length})
                    </h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {other.map(order => (
                            <OrderCard key={order.id} order={order} variant="other" />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

// ---- Order Card ----

interface OrderCardProps {
    order: OrderWithId;
    onStartPreparing?: () => void;
    onMarkReady?: () => void;
    onMarkPickedUp?: () => void;
    variant: 'waiting' | 'preparing' | 'ready' | 'other';
}

const OrderCard: React.FC<OrderCardProps> = ({ order, onStartPreparing, onMarkReady, onMarkPickedUp, variant }) => {
    const elapsed = minutesAgo(order.timestamp);
    const borderColor =
        variant === 'waiting' ? '#6c757d' :
        variant === 'preparing' ? '#fd7e14' :
        variant === 'ready' ? '#28a745' : '#adb5bd';
    const items = order.items || [];

    return (
        <div style={{
            backgroundColor: 'white', borderRadius: '10px', padding: '1rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)', borderLeft: `4px solid ${borderColor}`,
        }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {order.orderNumber && (
                        <span style={{
                            backgroundColor: borderColor, color: 'white', fontWeight: 700,
                            padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '1.1rem',
                        }}>
                            #{order.orderNumber}
                        </span>
                    )}
                    <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                        {order.customerName || 'Client'}
                    </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', color: '#888' }}>
                    <span>{formatTime(order.timestamp)}</span>
                    <span style={{ color: elapsed > 10 ? '#dc3545' : '#888' }}>
                        ({elapsed}min)
                    </span>
                </div>
            </div>

            {/* Items */}
            <div style={{ marginBottom: '0.75rem' }}>
                {items.map((item: any, i: number) => (
                    <div key={i} style={{ fontSize: '0.85rem', color: '#555', padding: '0.15rem 0' }}>
                        {item.quantity}x {item.name}
                    </div>
                ))}
            </div>

            {/* Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f0f0f0', paddingTop: '0.5rem' }}>
                <div style={{ fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 700 }}>${((order.totalPrice || 0) / 100).toFixed(2)}</span>
                    <span style={{ color: '#888', marginLeft: '0.5rem' }}>
                        {order.paymentMethod === 'mobile_money' ? 'Mobile' : order.paymentMethod === 'cash' ? 'Cash' : 'Carte'}
                    </span>
                    <span style={{ color: '#aaa', marginLeft: '0.5rem', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                        {order.source || 'pos'}
                    </span>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {/* WhatsApp button */}
                    {order.customerPhone && (
                        <a
                            href={buildWhatsAppUrl(order.customerPhone, order.orderNumber)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                padding: '0.4rem 0.7rem', borderRadius: '6px',
                                backgroundColor: '#25D366', color: 'white', textDecoration: 'none',
                                fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                            }}
                        >
                            WhatsApp
                        </a>
                    )}

                    {/* Start Preparing button (waiting → preparing) */}
                    {variant === 'waiting' && onStartPreparing && (
                        <button
                            onClick={onStartPreparing}
                            style={{
                                padding: '0.4rem 0.8rem', borderRadius: '6px',
                                backgroundColor: '#fd7e14', color: 'white', border: 'none',
                                fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                            }}
                        >
                            Démarrer
                        </button>
                    )}

                    {/* Mark Ready button (preparing → ready) */}
                    {variant === 'preparing' && onMarkReady && (
                        <button
                            onClick={onMarkReady}
                            style={{
                                padding: '0.4rem 0.8rem', borderRadius: '6px',
                                backgroundColor: '#28a745', color: 'white', border: 'none',
                                fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                            }}
                        >
                            Prêt!
                        </button>
                    )}

                    {/* Mark Picked Up button (ready → completed) */}
                    {variant === 'ready' && onMarkPickedUp && (
                        <button
                            onClick={onMarkPickedUp}
                            style={{
                                padding: '0.4rem 0.8rem', borderRadius: '6px',
                                backgroundColor: '#0d6efd', color: 'white', border: 'none',
                                fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                            }}
                        >
                            Récupéré
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

const emptyStyle: React.CSSProperties = {
    padding: '2rem', textAlign: 'center', color: '#999',
    backgroundColor: '#f8f9fa', borderRadius: '8px', fontSize: '0.9rem',
};

export default KitchenOrders;
