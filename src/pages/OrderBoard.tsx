import React, { useState, useEffect } from 'react';
import { OrderService } from '../services/OrderService';
import type { Order } from '../models/Schemas';

type OrderWithId = Order & { id: string };

function getTimestamp(order: OrderWithId): Date {
    const ts = order.timestamp;
    if (!ts) return new Date();
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof ts.toDate === 'function') return ts.toDate();
    if (typeof ts === 'object' && ts !== null && 'seconds' in ts) return new Date((ts as any).seconds * 1000);
    return new Date();
}

const OrderBoard: React.FC = () => {
    const [orders, setOrders] = useState<OrderWithId[]>([]);
    const [clock, setClock] = useState(new Date());

    useEffect(() => {
        const unsub = OrderService.subscribeTodayOrders((todayOrders) => {
            setOrders(todayOrders);
        });
        return () => unsub();
    }, []);

    // Update clock every second
    useEffect(() => {
        const interval = setInterval(() => setClock(new Date()), 1000);
        return () => clearInterval(interval);
    }, []);

    // Derived from the ticking clock state so the render stays pure.
    const now = clock.getTime();
    // "En préparation" lane: paid (queued), actively preparing, plus legacy
    // lowercase 'completed' written by very old code.
    const preparing = orders.filter(o => {
        const s = o.status as string;
        return s === 'PAID' || s === 'PREPARING' || s === 'completed';
    });
    // "Prêt!" lane: READY_FOR_PICKUP (new) or FULFILLED (legacy). Hide after
    // 10 minutes so the board doesn't get cluttered with unclaimed orders.
    const ready = orders.filter(o => {
        const s = o.status as string;
        if (s !== 'READY_FOR_PICKUP' && s !== 'FULFILLED') return false;
        const ts = getTimestamp(o);
        return (now - ts.getTime()) < 10 * 60 * 1000;
    });

    return (
        <div style={{
            minHeight: '100vh', backgroundColor: '#1a1a2e', color: 'white',
            fontFamily: 'system-ui, -apple-system, sans-serif', padding: '2rem',
        }}>
            {/* Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                marginBottom: '2rem', borderBottom: '2px solid #333', paddingBottom: '1rem',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span style={{ fontSize: '2rem' }}>🍦</span>
                    <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 800 }}>SCOOPS</h1>
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: 300, fontVariantNumeric: 'tabular-nums' }}>
                    {clock.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
            </div>

            {/* Two Column Layout */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', minHeight: 'calc(100vh - 120px)' }}>
                {/* En Preparation */}
                <div>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '0.75rem',
                        marginBottom: '1.5rem', paddingBottom: '0.5rem', borderBottom: '3px solid #fd7e14',
                    }}>
                        <span style={{ fontSize: '1.5rem' }}>🔥</span>
                        <h2 style={{ margin: 0, fontSize: '1.5rem', color: '#fd7e14' }}>En Preparation</h2>
                        <span style={{
                            backgroundColor: '#fd7e14', color: 'white', borderRadius: '50%',
                            width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: '0.9rem',
                        }}>
                            {preparing.length}
                        </span>
                    </div>

                    {preparing.length === 0 ? (
                        <div style={{ textAlign: 'center', color: '#666', fontSize: '1.2rem', marginTop: '3rem' }}>
                            Aucune commande en attente
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {preparing.map(order => (
                                <BoardCard key={order.id} order={order} variant="preparing" />
                            ))}
                        </div>
                    )}
                </div>

                {/* Pret */}
                <div>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '0.75rem',
                        marginBottom: '1.5rem', paddingBottom: '0.5rem', borderBottom: '3px solid #28a745',
                    }}>
                        <span style={{ fontSize: '1.5rem' }}>✅</span>
                        <h2 style={{ margin: 0, fontSize: '1.5rem', color: '#28a745' }}>Pret!</h2>
                        <span style={{
                            backgroundColor: '#28a745', color: 'white', borderRadius: '50%',
                            width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: '0.9rem',
                        }}>
                            {ready.length}
                        </span>
                    </div>

                    {ready.length === 0 ? (
                        <div style={{ textAlign: 'center', color: '#666', fontSize: '1.2rem', marginTop: '3rem' }}>
                            —
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {ready.map(order => (
                                <BoardCard key={order.id} order={order} variant="ready" />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

// ---- Board Card ----

const BoardCard: React.FC<{ order: OrderWithId; variant: 'preparing' | 'ready' }> = ({ order, variant }) => {
    const bgColor = variant === 'preparing' ? '#2d2d44' : '#1a3a1a';
    const accentColor = variant === 'preparing' ? '#fd7e14' : '#28a745';
    const items = order.items || [];

    return (
        <div style={{
            backgroundColor: bgColor, borderRadius: '12px', padding: '1.25rem',
            borderLeft: `5px solid ${accentColor}`,
            animation: variant === 'ready' ? 'pulse 2s infinite' : undefined,
        }}>
            <style>{`
                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.85; }
                }
            `}</style>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {order.orderNumber && (
                        <span style={{
                            fontSize: '2rem', fontWeight: 800, color: accentColor,
                        }}>
                            #{order.orderNumber}
                        </span>
                    )}
                    <span style={{ fontSize: '1.3rem', fontWeight: 600 }}>
                        {order.customerName || 'Client'}
                    </span>
                </div>
                {variant === 'ready' && (
                    <span style={{ fontSize: '2rem' }}>✅</span>
                )}
            </div>
            <div style={{ marginTop: '0.5rem', color: '#aaa', fontSize: '1rem' }}>
                {items.map((item: any) => `${item.quantity}x ${item.name}`).join(' • ')}
            </div>
        </div>
    );
};

export default OrderBoard;
