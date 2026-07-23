import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { OrderService } from '../services/OrderService';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { timestampToDate } from '../utils/timestamp';
import type { Order } from '../models/Schemas';

type OrderWithId = Order & { id: string };

const USE_CLOUD_FN = import.meta.env.VITE_USE_CLOUD_ORDER_FN === 'true';

/**
 * The 5-stage customer-visible timeline. We deliberately don't show
 * PENDING_PAYMENT in the timeline — it's just the bootstrap state and the
 * order isn't really "in flight" until it's PAID. CANCELLED short-circuits
 * the timeline.
 */
type Stage = { key: string; label: string; tsField: keyof Order };

const STAGES: Stage[] = [
    { key: 'PAID',             label: 'Commande reçue',  tsField: 'paidAt' },
    { key: 'PREPARING',        label: 'En préparation',  tsField: 'preparingAt' },
    { key: 'READY_FOR_PICKUP', label: 'Prête à récupérer', tsField: 'readyAt' },
    { key: 'COMPLETED',        label: 'Récupérée',        tsField: 'completedAt' },
];

/** Order of statuses for "is stage past?" checks. Legacy FULFILLED slots in at the same level as READY_FOR_PICKUP. */
const STATUS_RANK: Record<string, number> = {
    PENDING_PAYMENT: 0,
    PAID: 1,
    PREPARING: 2,
    READY_FOR_PICKUP: 3,
    FULFILLED: 3,
    COMPLETED: 4,
    CANCELLED: -1,
};

const formatDateTime = (ts: Order['timestamp']): string => {
    const d = timestampToDate(ts);
    if (!d) return '—';
    return d.toLocaleString('fr-FR', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
};

const formatTime = (ts: Order['timestamp']): string => {
    const d = timestampToDate(ts);
    if (!d) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

const OrderDetails: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const { currentUser } = useAuth();
    const { addToCart } = useCart();
    const toast = useToast();
    const navigate = useNavigate();

    const [order, setOrder] = useState<OrderWithId | null>(null);
    const [loading, setLoading] = useState(true);
    const [cancelling, setCancelling] = useState(false);

    useEffect(() => {
        if (!id) return;
        const unsub = OrderService.subscribeOrder(
            id,
            (o) => { setOrder(o); setLoading(false); },
            () => setLoading(false), // rules reject / offline → stop the spinner, fall through to "introuvable"
        );
        return () => unsub();
    }, [id]);

    if (loading) return <div className="container section-padding">Chargement...</div>;

    if (!order) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <h1>Commande introuvable</h1>
                <Link to="/orders" className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-block' }}>
                    Retour à mes commandes
                </Link>
            </div>
        );
    }

    // Access control: customers only see their own orders. Staff (any role)
    // can view any order — we don't gate at this layer because Firestore
    // rules already block reads for the wrong user.
    const isOwner = currentUser && order.userId === currentUser.uid;

    const status = order.status as string;
    const rank = STATUS_RANK[status] ?? 0;
    const isCancelled = status === 'CANCELLED';
    // A PENDING_PAYMENT order can be cancelled either way. A PAID order carries
    // awarded points, so it can only be cancelled through the refunding Cloud
    // Function — offer it only when that path is available.
    const canCancel = !!isOwner && !isCancelled
        && (status === 'PENDING_PAYMENT' || (status === 'PAID' && USE_CLOUD_FN));

    const handleCancel = async () => {
        if (!order.id) return;
        if (!window.confirm('Voulez-vous vraiment annuler cette commande ?')) return;
        try {
            setCancelling(true);
            // Prefer the server path: it refunds redeemed points and reverses
            // awarded points atomically. The client-only path just flips status.
            if (USE_CLOUD_FN) {
                const res = await OrderService.cancelOrderViaFunction(order.id, 'Annulée par le client');
                if (!res.success) throw new Error(res.error);
                if (res.pointsRefunded && res.pointsRefunded > 0) {
                    toast.success(`Commande annulée. ${res.pointsRefunded} points remboursés.`);
                } else {
                    toast.success('Commande annulée.');
                }
            } else {
                await OrderService.cancelOrder(order.id, 'Annulée par le client');
                toast.success('Commande annulée.');
            }
        } catch (err) {
            console.error('Cancel failed:', err);
            toast.error("Impossible d'annuler. La commande est peut-être déjà en préparation.");
        } finally {
            setCancelling(false);
        }
    };

    const handleReorder = () => {
        const items = order.items || [];
        items.forEach(item => {
            addToCart({
                flavorId: item.flavorId,
                name: item.name,
                price: item.price,
                type: item.type,
                quantity: item.quantity,
                image: item.image ?? '', // schema allows missing; cart wants a string
            });
        });
        toast.success(`${items.length} article${items.length !== 1 ? 's' : ''} ajouté${items.length !== 1 ? 's' : ''} au panier.`);
        navigate('/cart');
    };

    return (
        <div className="container section-padding" style={{ maxWidth: '720px' }}>
            <Link to="/orders" style={{ fontSize: '0.9rem', color: '#666', textDecoration: 'none' }}>
                ← Mes commandes
            </Link>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: '0.5rem', marginBottom: '1.5rem' }}>
                <div>
                    <h1 style={{ marginBottom: '0.25rem' }}>
                        Commande {order.orderNumber ? `#${order.orderNumber}` : ''}
                    </h1>
                    <div style={{ color: '#666', fontSize: '0.9rem' }}>
                        Passée le {formatDateTime(order.timestamp)}
                    </div>
                </div>
            </div>

            {/* Status timeline (or cancelled banner) */}
            {isCancelled ? (
                <div style={{
                    background: '#fdecea', borderLeft: '4px solid #dc3545',
                    padding: '1rem 1.25rem', borderRadius: '8px', marginBottom: '1.5rem',
                }}>
                    <strong style={{ color: '#dc3545' }}>Commande annulée</strong>
                    <div style={{ color: '#666', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                        {formatDateTime(order.cancelledAt)}
                        {order.cancelReason && ` · ${order.cancelReason}`}
                    </div>
                </div>
            ) : (
                <div style={{ background: 'white', borderRadius: '10px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                    <h3 style={{ marginTop: 0, marginBottom: '1rem', fontSize: '1rem' }}>Suivi</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {STAGES.map((stage, idx) => {
                            const stageRank = idx + 1; // PAID=1, PREPARING=2, READY=3, COMPLETED=4
                            const reached = rank >= stageRank;
                            const isCurrent = rank === stageRank;
                            const stageTs = order[stage.tsField] as Order['timestamp'];
                            return (
                                <div key={stage.key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <div style={{
                                        width: 24, height: 24, borderRadius: '50%',
                                        background: reached ? '#28a745' : '#e0e0e0',
                                        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.85rem', fontWeight: 700, flexShrink: 0,
                                    }}>
                                        {reached ? '✓' : stageRank}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{
                                            fontWeight: isCurrent ? 700 : 500,
                                            color: reached ? '#222' : '#999',
                                        }}>
                                            {stage.label}
                                        </div>
                                        {stageTs && reached && (
                                            <div style={{ fontSize: '0.8rem', color: '#666' }}>
                                                {formatTime(stageTs)}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Items */}
            <div style={{ background: 'white', borderRadius: '10px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                <h3 style={{ marginTop: 0, marginBottom: '0.75rem', fontSize: '1rem' }}>Articles</h3>
                {(order.items || []).map((item, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: i < (order.items || []).length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                        <div>
                            <span style={{ fontWeight: 600 }}>{item.quantity}x</span> {item.name}
                            <span style={{ color: '#999', fontSize: '0.85rem', marginLeft: '0.5rem' }}>({item.type})</span>
                        </div>
                        <div>${((item.price * item.quantity) / 100).toFixed(2)}</div>
                    </div>
                ))}

                <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '2px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>Total</span>
                    <span>${((order.totalPrice || 0) / 100).toFixed(2)}</span>
                </div>
                {(order.discountAmount ?? 0) > 0 && (
                    <div style={{ color: '#28a745', fontSize: '0.85rem', textAlign: 'right' }}>
                        Réduction appliquée: -${((order.discountAmount ?? 0) / 100).toFixed(2)}
                    </div>
                )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                    onClick={handleReorder}
                    className="btn btn-primary"
                    style={{ borderRadius: '8px' }}
                >
                    Recommander
                </button>
                {canCancel && (
                    <button
                        onClick={handleCancel}
                        disabled={cancelling}
                        className="btn btn-outline"
                        style={{
                            borderRadius: '8px',
                            color: '#dc3545', borderColor: '#dc3545',
                            opacity: cancelling ? 0.6 : 1,
                        }}
                    >
                        {cancelling ? 'Annulation...' : 'Annuler la commande'}
                    </button>
                )}
            </div>
        </div>
    );
};

export default OrderDetails;
