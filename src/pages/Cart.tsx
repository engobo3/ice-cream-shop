import React, { useState, useEffect, useRef } from 'react';
import { useCart } from '../context/CartContext';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Recommendations from '../components/Recommendations';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import { OrderService } from '../services/OrderService';


type CheckoutStep = 'review' | 'shipping' | 'payment' | 'awaiting_payment' | 'confirmation';

const USE_CLOUD_FN = import.meta.env.VITE_USE_CLOUD_ORDER_FN === 'true';

// Statuses that mean "the kitchen has finished and the customer can pick up".
// READY_FOR_PICKUP is the current value; FULFILLED is the legacy equivalent.
const READY_STATUSES = ['READY_FOR_PICKUP', 'FULFILLED'];

const Cart: React.FC = () => {
    const { items, clearCart, removeFromCart, updateQuantity, totalPrice } = useCart();
    const { currentUser } = useAuth();
    const { userProfile } = useUser();
    const toast = useToast();

    // State for Wizard
    const [step, setStep] = useState<CheckoutStep>('review');
    const [loading, setLoading] = useState(false);
    const [isRedeemed, setIsRedeemed] = useState(false);
    const [orderId, setOrderId] = useState<string | null>(null);
    const [orderNumber, setOrderNumber] = useState<number | null>(null);
    const [orderReady, setOrderReady] = useState(false);
    // True once payment is confirmed (simulated/redirect). Drives the
    // confirmation-screen copy: "paid, being prepared" vs "pay at counter".
    const [isPaid, setIsPaid] = useState(false);

    // Synchronous re-entrancy guard: `loading` state lags a fast double-tap,
    // so a ref blocks the second submit before React re-renders the disabled
    // button (prevents duplicate orders + double point redemption).
    const inFlightRef = useRef(false);

    // Subscribe to order status for browser notification
    useEffect(() => {
        if (!orderId) return;
        // Request notification permission
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
        const unsub = OrderService.subscribeOrder(orderId, (order) => {
            if (order && READY_STATUSES.includes(order.status as string)) {
                setOrderReady(true);
                if ('Notification' in window && Notification.permission === 'granted') {
                    new Notification('SCOOPS', { body: 'Votre commande est prête! Venez la récupérer.' });
                }
                unsub();
            }
        });
        return () => unsub();
    }, [orderId]);

    // Calculate Final Price (Discount logic)
    // totalPrice from useCart is in CENTS
    const discount = isRedeemed ? 500 : 0; // 500 cents = $5.00
    const finalPrice = Math.max(0, totalPrice - discount);

    // Form Data
    const [pickup, setPickup] = useState({
        name: '',
        phone: ''
    });
    const [paymentMethod, setPaymentMethod] = useState<'card' | 'mobile_money'>('card');
    const [mobileMoney, setMobileMoney] = useState({
        provider: 'Airtel Money',
        phone: ''
    });

    const [card, setCard] = useState({
        number: '',
        expiry: '',
        cvc: '',
        name: ''
    });

    const handleCheckout = async () => {
        // Guest checkout is not supported: a web order needs an owner so it can
        // be tracked, notified, refunded, and credited with points. Rules also
        // require auth to create an order.
        if (!currentUser) {
            toast.error('Connectez-vous pour finaliser votre commande.');
            return;
        }
        // Web ordering is server-authoritative: the order, its prices, and its
        // points all come from the createWebOrder Cloud Function. Without the
        // functions deployed there is no safe way to price or collect payment
        // online, so online checkout is disabled (order at the counter instead).
        if (!USE_CLOUD_FN) {
            toast.error('Commande en ligne indisponible. Commandez au comptoir.');
            return;
        }
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        setLoading(true);

        try {
            const paymentDetails = paymentMethod === 'card'
                ? { last4: card.number.slice(-4) || undefined, provider: 'Carte' }
                : { provider: mobileMoney.provider, phone: mobileMoney.phone || undefined };

            // Server-authoritative order creation: prices and point redemption
            // are validated in one transaction. Points are NOT awarded here —
            // that happens when payment settles.
            const res = await OrderService.createWebOrderViaFunction({
                items,
                pickup,
                paymentMethod,
                paymentDetails,
                redeemPoints: isRedeemed,
            });
            if (!res.success) throw new Error(res.error);
            const resultOrderId = res.orderId;
            const resultOrderNumber = res.orderNumber;

            setOrderId(resultOrderId);
            setOrderNumber(resultOrderNumber);

            // Server-authoritative payment: ask the backend how to collect.
            const pay = await OrderService.initiatePayment(resultOrderId);
            if (!pay.success) throw new Error(pay.error);

            if (pay.mode === 'redirect') {
                // Hosted payment page (real provider). The provider webhook
                // marks the order PAID; the customer returns to /payment-success.
                clearCart();
                window.location.href = pay.link;
                return;
            }

            // Simulated provider: show the confirm-on-phone screen.
            setStep('awaiting_payment');
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Erreur lors de la commande';
            toast.error(message);
        } finally {
            setLoading(false);
            inFlightRef.current = false;
        }
    };

    // Simulated-payment confirmation: the customer taps "J'ai payé" after the
    // (mock) USSD prompt. Server verifies + flips the order to PAID and awards
    // points. Only reachable with the simulated provider.
    const confirmPayment = async () => {
        if (!orderId || inFlightRef.current) return;
        inFlightRef.current = true;
        setLoading(true);
        try {
            const res = await OrderService.confirmSimulatedPayment(orderId);
            if (!res.success) throw new Error(res.error);
            setIsPaid(true);
            setStep('confirmation');
            clearCart();
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Erreur lors de la confirmation du paiement';
            toast.error(message);
        } finally {
            setLoading(false);
            inFlightRef.current = false;
        }
    };

    // --- RENDER STEPS ---

    if (step === 'awaiting_payment') {
        return (
            <div className="container section-padding" style={{ textAlign: 'center', maxWidth: '480px' }}>
                <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>📱</div>
                <h1 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Confirmez le paiement</h1>
                {paymentMethod === 'mobile_money' ? (
                    <p style={{ fontSize: '1.1rem', color: '#555', marginBottom: '2rem', lineHeight: 1.5 }}>
                        Un message a été envoyé au <strong>{mobileMoney.phone || 'votre téléphone'}</strong> ({mobileMoney.provider}).
                        Entrez votre code PIN pour valider le paiement de <strong>${(finalPrice / 100).toFixed(2)}</strong>,
                        puis appuyez sur le bouton ci-dessous.
                    </p>
                ) : (
                    <p style={{ fontSize: '1.1rem', color: '#555', marginBottom: '2rem', lineHeight: 1.5 }}>
                        Validez le paiement de <strong>${(finalPrice / 100).toFixed(2)}</strong> par carte,
                        puis appuyez sur le bouton ci-dessous.
                    </p>
                )}
                <button
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '1rem', fontSize: '1.1rem' }}
                    onClick={confirmPayment}
                    disabled={loading}
                >
                    {loading ? 'Vérification...' : "J'ai payé"}
                </button>
                <p style={{ color: '#999', fontSize: '0.85rem', marginTop: '1rem' }}>
                    Commande #{orderNumber} — ne fermez pas cette page.
                </p>
            </div>
        );
    }

    if (step === 'confirmation') {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                {orderReady ? (
                    <div style={{
                        backgroundColor: '#d4edda', color: '#155724', padding: '2rem', borderRadius: '12px',
                        marginBottom: '2rem', animation: 'pulse 2s infinite'
                    }}>
                        <div style={{ fontSize: '4rem', marginBottom: '0.5rem' }}>✅</div>
                        <h2 style={{ margin: 0 }}>Votre commande est prête!</h2>
                        <p style={{ fontSize: '1.1rem', marginTop: '0.5rem' }}>Venez la récupérer au comptoir.</p>
                        <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.85; } }`}</style>
                    </div>
                ) : (
                    <>
                        <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>{isPaid ? '🎉' : '🧾'}</div>
                        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>
                            {isPaid ? 'Paiement Confirmé!' : 'Commande Enregistrée!'}
                        </h1>
                    </>
                )}
                <p style={{ fontSize: '1.2rem', marginBottom: '1rem' }}>
                    Merci {pickup.name}. {isPaid
                        ? 'Votre commande est en préparation.'
                        : 'Présentez ce numéro au comptoir pour payer et récupérer votre commande.'}
                </p>
                <div style={{ backgroundColor: '#F8F9FA', display: 'inline-block', padding: '1rem 2rem', borderRadius: '10px' }}>
                    <p style={{ fontSize: '2rem', fontWeight: 800, margin: '0.5rem 0' }}>#{orderNumber}</p>
                    <p style={{ color: '#666', margin: 0 }}>
                        {isPaid
                            ? 'Gardez cette page ouverte pour être notifié quand votre commande est prête.'
                            : 'Suivez votre commande dans "Mes commandes".'}
                    </p>
                </div>
                <br /><br />
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                    <Link to="/orders" className="btn btn-primary">Mes commandes</Link>
                    <Link to="/menu" className="btn btn-outline">Retour au Menu</Link>
                </div>
            </div>
        );
    }

    if (items.length === 0 && step === 'review') {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <h1 style={{ marginBottom: '1rem' }}>Votre panier est vide</h1>
                <Link to="/menu" className="btn btn-primary">Découvrir le Menu</Link>
            </div>
        );
    }

    return (
        <div className="container section-padding">
            <h1 style={{ fontSize: '2.5rem', marginBottom: '2rem' }}>
                {step === 'review' && 'Votre Panier'}
                {step === 'shipping' && 'Détails du Retrait'}
                {step === 'payment' && 'Paiement'}
            </h1>

            {/* Progress Bar */}
            <div style={{ display: 'flex', marginBottom: '3rem', justifyContent: 'center' }}>
                {['review', 'shipping', 'payment'].map((s, i) => (
                    <div key={s} style={{
                        display: 'flex', alignItems: 'center',
                        opacity: ['review', 'shipping', 'payment'].indexOf(step) >= i ? 1 : 0.3
                    }}>
                        <div style={{
                            width: '30px', height: '30px', borderRadius: '50%',
                            backgroundColor: 'var(--color-primary)', color: 'white',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
                        }}>
                            {i + 1}
                        </div>
                        {i < 2 && <div style={{ width: '50px', height: '2px', backgroundColor: 'var(--color-primary)', margin: '0 10px' }}></div>}
                    </div>
                ))}
            </div>

            <div className="cart-grid">

                {/* LEFT COLUMN: Main Content */}
                <div>
                    {step === 'review' && (
                        <div>
                            {items.map(item => (
                                <div key={item.id} style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', paddingBottom: '1.5rem', borderBottom: '1px solid #eee' }}>
                                    <img src={item.image} alt={item.name} style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '10px' }} />
                                    <div style={{ flex: 1 }}>
                                        <h3>{item.name}</h3>
                                        <p style={{ color: '#666' }}>Type: {item.type}</p>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                                            <button onClick={() => updateQuantity(item.id, -1)} className="btn-small">-</button>
                                            <strong>{item.quantity}</strong>
                                            <button onClick={() => updateQuantity(item.id, 1)} className="btn-small">+</button>
                                        </div>
                                    </div>
                                    <div>
                                        <strong>${((item.price * item.quantity) / 100).toFixed(2)}</strong>
                                        <br />
                                        <button onClick={() => removeFromCart(item.id)} style={{ color: 'red', border: 'none', background: 'none', cursor: 'pointer', marginTop: '0.5rem' }}>Supprimer</button>
                                    </div>
                                </div>
                            ))}
                            <Recommendations />
                        </div>
                    )}

                    {step === 'shipping' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <p style={{ fontSize: '1rem', color: '#666' }}>Veuillez entrer vos coordonnées pour le retrait en magasin.</p>
                            <input
                                placeholder="Votre Nom" className="input-field"
                                value={pickup.name} onChange={e => setPickup({ ...pickup, name: e.target.value })}
                            />
                            <input
                                placeholder="Numéro de Téléphone" className="input-field"
                                value={pickup.phone} onChange={e => setPickup({ ...pickup, phone: e.target.value })}
                            />
                        </div>
                    )}

                    {step === 'payment' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                                <button
                                    onClick={() => setPaymentMethod('card')}
                                    style={{
                                        flex: 1,
                                        padding: '1rem',
                                        borderRadius: '10px',
                                        border: paymentMethod === 'card' ? '2px solid var(--color-primary)' : '1px solid #ddd',
                                        background: paymentMethod === 'card' ? '#FFF5F5' : 'white',
                                        cursor: 'pointer',
                                        fontWeight: 600
                                    }}
                                >
                                    💳 Carte Bancaire
                                </button>
                                <button
                                    onClick={() => setPaymentMethod('mobile_money')}
                                    style={{
                                        flex: 1,
                                        padding: '1rem',
                                        borderRadius: '10px',
                                        border: paymentMethod === 'mobile_money' ? '2px solid var(--color-primary)' : '1px solid #ddd',
                                        background: paymentMethod === 'mobile_money' ? '#FFF5F5' : 'white',
                                        cursor: 'pointer',
                                        fontWeight: 600
                                    }}
                                >
                                    📱 Mobile Money
                                </button>
                            </div>

                            {paymentMethod === 'card' ? (
                                <>
                                    <div style={{
                                        padding: '1.5rem', borderRadius: '15px',
                                        background: 'linear-gradient(135deg, #6B73FF 0%, #000DFF 100%)',
                                        color: 'white', marginBottom: '1rem',
                                        boxShadow: '0 10px 20px rgba(0,0,0,0.2)'
                                    }}>
                                        <div style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>Credit Card</div>
                                        <div style={{ fontSize: '1.5rem', letterSpacing: '2px', marginBottom: '1.5rem' }}>
                                            {card.number || '•••• •••• •••• ••••'}
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <div>{card.name || 'NOM DU TITULAIRE'}</div>
                                            <div>{card.expiry || 'MM/YY'}</div>
                                        </div>
                                    </div>

                                    <input
                                        placeholder="Numéro de Carte" className="input-field" maxLength={19}
                                        value={card.number} onChange={e => setCard({ ...card, number: e.target.value })}
                                    />
                                    <input
                                        placeholder="Nom sur la carte" className="input-field"
                                        value={card.name} onChange={e => setCard({ ...card, name: e.target.value })}
                                    />
                                    <div style={{ display: 'flex', gap: '1rem' }}>
                                        <input
                                            placeholder="MM/YY" className="input-field"
                                            value={card.expiry} onChange={e => setCard({ ...card, expiry: e.target.value })}
                                        />
                                        <input
                                            placeholder="CVC" className="input-field" maxLength={3}
                                            value={card.cvc} onChange={e => setCard({ ...card, cvc: e.target.value })}
                                        />
                                    </div>
                                </>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <p style={{ fontSize: '0.9rem', color: '#666' }}>
                                        Sélectionnez votre opérateur :
                                    </p>
                                    <select
                                        className="input-field"
                                        value={mobileMoney.provider}
                                        onChange={e => setMobileMoney({ ...mobileMoney, provider: e.target.value })}
                                    >
                                        <option value="Airtel Money">🔴 Airtel Money</option>
                                        <option value="Orange Money">🟠 Orange Money</option>
                                        <option value="M-Pesa">🔵 M-Pesa (Vodacom)</option>
                                        <option value="Africell">🟣 Africell Money</option>
                                    </select>

                                    <input
                                        placeholder="Numéro de Téléphone (ex: 099...)" className="input-field"
                                        type="tel"
                                        value={mobileMoney.phone}
                                        onChange={e => setMobileMoney({ ...mobileMoney, phone: e.target.value })}
                                    />

                                    <div style={{
                                        backgroundColor: '#e6fffa',
                                        color: '#2c7a7b',
                                        padding: '1rem',
                                        borderRadius: '8px',
                                        fontSize: '0.9rem',
                                        border: '1px solid #b2f5ea'
                                    }}>
                                        💡 Un message USSD sera envoyé à votre téléphone pour valider le paiement.
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* RIGHT COLUMN: Summary */}
                <div style={{ backgroundColor: 'var(--color-warm-beige)', padding: '2rem', borderRadius: '4px', height: 'fit-content' }}>
                    <h2 style={{ marginBottom: '1rem', color: 'var(--color-house-green)' }}>Résumé</h2>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <span>Sous-total:</span>
                        <span>${(totalPrice / 100).toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <span>Mode de retrait:</span>
                        <span>En Magasin (Gratuit)</span>
                    </div>

                    {/* Loyalty redemption is only offered on the server-authoritative
                        path, where the 50-point debit happens atomically inside the
                        order transaction (and is refunded if the order is cancelled).
                        The button is intent-only — no balance is touched until checkout. */}
                    {USE_CLOUD_FN && userProfile && userProfile.points >= 50 && !isRedeemed && (
                        <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: 'var(--color-white)', borderRadius: '4px', border: '1px solid var(--color-secondary)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                <span style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>⭐ Vos Points: {userProfile.points}</span>
                            </div>
                            <p style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>Échangez 50 points pour 5$ de rabais!</p>
                            <button
                                onClick={() => setIsRedeemed(true)}
                                className="btn"
                                style={{ width: '100%', fontSize: '0.9rem', backgroundColor: 'var(--color-primary)', color: 'white' }}
                            >
                                Utiliser mes points (-$5.00)
                            </button>
                        </div>
                    )}

                    {isRedeemed && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', color: 'var(--color-primary)', fontWeight: 'bold' }}>
                            <span>Rabais Fidélité:</span>
                            <span>-$5.00</span>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', fontSize: '1.2rem', fontWeight: 'bold' }}>
                        <span>Total:</span>
                        <span>${(finalPrice / 100).toFixed(2)}</span>
                    </div>

                    {step === 'review' && (
                        <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setStep('shipping')}>
                            Passer au retrait
                        </button>
                    )}
                    {step === 'shipping' && (
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn btn-outline" onClick={() => setStep('review')}>Retour</button>
                            <button className="btn btn-primary" style={{ flex: 1 }}
                                onClick={() => {
                                    if (pickup.name && pickup.phone) setStep('payment');
                                    else toast.error('Veuillez remplir tous les champs');
                                }}>
                                Paiement
                            </button>
                        </div>
                    )}
                    {step === 'payment' && !currentUser && (
                        <div>
                            <div style={{ backgroundColor: '#fff3cd', color: '#856404', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.9rem', marginBottom: '0.75rem' }}>
                                Connectez-vous pour finaliser votre commande.
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button className="btn btn-outline" onClick={() => setStep('shipping')}>Retour</button>
                                <Link to="/login" className="btn btn-primary" style={{ flex: 1, textAlign: 'center' }}>Se connecter</Link>
                            </div>
                        </div>
                    )}
                    {step === 'payment' && currentUser && !USE_CLOUD_FN && (
                        <div>
                            <div style={{ backgroundColor: '#fff3cd', color: '#856404', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.9rem', marginBottom: '0.75rem' }}>
                                Le paiement en ligne n'est pas activé. Passez votre commande au comptoir.
                            </div>
                            <button className="btn btn-outline" onClick={() => setStep('shipping')}>Retour</button>
                        </div>
                    )}
                    {step === 'payment' && currentUser && USE_CLOUD_FN && (
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn btn-outline" onClick={() => setStep('shipping')}>Retour</button>
                            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => void handleCheckout()} disabled={loading}>
                                {loading ? 'Traitement...' : 'Payer ' + (finalPrice / 100).toFixed(2) + '$'}
                            </button>
                        </div>
                    )}
                </div>

            </div>

            <style>{`
                .cart-grid {
                    display: grid;
                    grid-template-columns: 1fr 350px;
                    gap: 3rem;
                }
                .input-field {
                    padding: 1rem;
                    border-radius: 8px;
                    border: 1px solid #ddd;
                    font-size: 1rem;
                    width: 100%;
                }
                .btn-small {
                    width: 25px; height: 25px;
                    border-radius: 50%;
                    border: 1px solid #ddd;
                    background: white;
                    cursor: pointer;
                }
                @media (max-width: 768px) {
                    .cart-grid {
                        grid-template-columns: 1fr;
                        gap: 1.5rem;
                    }
                }
            `}</style>
        </div>
    );
};

export default Cart;
