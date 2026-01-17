import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { Link } from 'react-router-dom';
import { collection, doc, writeBatch, serverTimestamp, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';


type CheckoutStep = 'review' | 'shipping' | 'payment' | 'confirmation';

const Cart: React.FC = () => {
    const { items, removeFromCart, updateQuantity, totalPrice } = useCart();
    const { currentUser } = useAuth();
    const { userProfile, addPoints, redeemPoints } = useUser();

    // State for Wizard
    const [step, setStep] = useState<CheckoutStep>('review');
    const [loading, setLoading] = useState(false);
    const [isRedeemed, setIsRedeemed] = useState(false);

    // Calculate Final Price (Discount logic)
    const discount = isRedeemed ? 5.00 : 0;
    const finalPrice = Math.max(0, totalPrice - discount);

    // Form Data
    const [shipping, setShipping] = useState({
        name: '',
        address: '',
        city: '',
        zip: ''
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

    const handleCheckout = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const batch = writeBatch(db);

            // 1. Create the order (Status: Pending Payment)
            const orderRef = doc(collection(db, 'orders'));
            batch.set(orderRef, {
                userId: currentUser?.uid || 'guest',
                customerName: shipping.name,
                shippingAddress: shipping,
                items,
                totalPrice: finalPrice.toFixed(2),
                status: 'pending_payment',
                paymentMethod: paymentMethod,
                paymentDetails: paymentMethod === 'card'
                    ? { last4: card.number.slice(-4) }
                    : { provider: mobileMoney.provider, phone: mobileMoney.phone },
                timestamp: serverTimestamp(),
            });

            // 1b. Award Points (Optimistic)
            // Earn 1 point per dollar spent (based on final price)
            const pointsEarned = Math.floor(finalPrice);
            if (pointsEarned > 0) {
                // We call this async but don't await blocking the UI flow strictly, 
                // though cleaner to just do it. Ideally this happens on server-side (Cloud Function or Trigger),
                // but for now client-side is acceptable as per requirements.
                addPoints(pointsEarned);
            }

            // 2. Decrement stock (Optimistic: reserve stock)
            items.forEach(item => {
                const flavorRef = doc(db, 'flavors', item.flavorId);
                batch.update(flavorRef, {
                    stock: increment(-item.quantity)
                });
            });

            await batch.commit();

            // 3. Initiate Real Payment
            const { httpsCallable } = await import("firebase/functions");
            const { functions } = await import("../firebase");
            const createPayment = httpsCallable(functions, 'createPayment');

            const { data }: any = await createPayment({
                amount: finalPrice,
                currency: 'USD',
                email: currentUser?.email || 'guest@scoops.drc',
                name: shipping.name,
                phone: paymentMethod === 'mobile_money' ? mobileMoney.phone : '0000000000',
                payment_options: paymentMethod === 'card' ? 'card' : 'mobilemoney, ussd'
            });

            if (data.link) {
                window.location.href = data.link; // Redirect to Flutterwave
            } else {
                throw new Error("No payment link returned");
            }

        } catch (error) {
            console.error("Error submitting order:", error);
            alert("Payment init failed. Please try again.");
            setLoading(false);
        }
    };

    // --- RENDER STEPS ---

    if (step === 'confirmation') {
        return (
            <div className="container section-padding" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>🎉</div>
                <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Paiement Réussi!</h1>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                    Merci {shipping.name}. Votre commande est en route.
                </p>
                <div style={{ backgroundColor: '#F8F9FA', display: 'inline-block', padding: '1rem 2rem', borderRadius: '10px' }}>
                    <p><strong>Numéro de commande:</strong> #{Math.floor(Math.random() * 10000)}</p>
                    <p>Une confirmation a été envoyée à votre email.</p>
                </div>
                <br /><br />
                <Link to="/menu" className="btn btn-primary">Retour au Menu</Link>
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
                {step === 'shipping' && 'Livraison'}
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '3rem' }}>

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
                                        <strong>${(parseFloat(item.price.replace('$', '')) * item.quantity).toFixed(2)}</strong>
                                        <br />
                                        <button onClick={() => removeFromCart(item.id)} style={{ color: 'red', border: 'none', background: 'none', cursor: 'pointer', marginTop: '0.5rem' }}>Supprimer</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {step === 'shipping' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <input
                                placeholder="Nom Complet" className="input-field"
                                value={shipping.name} onChange={e => setShipping({ ...shipping, name: e.target.value })}
                            />
                            <input
                                placeholder="Adresse" className="input-field"
                                value={shipping.address} onChange={e => setShipping({ ...shipping, address: e.target.value })}
                            />
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <input
                                    placeholder="Ville" className="input-field"
                                    value={shipping.city} onChange={e => setShipping({ ...shipping, city: e.target.value })}
                                />
                                <input
                                    placeholder="Code Postal" className="input-field"
                                    value={shipping.zip} onChange={e => setShipping({ ...shipping, zip: e.target.value })}
                                />
                            </div>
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
                <div style={{ backgroundColor: '#FFF5F5', padding: '2rem', borderRadius: '20px', height: 'fit-content' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Résumé</h2>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <span>Sous-total:</span>
                        <span>${totalPrice.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <span>Livraison:</span>
                        <span>Gratuit</span>
                    </div>

                    {userProfile && userProfile.points >= 50 && !isRedeemed && (
                        <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#e6fffa', borderRadius: '10px', border: '1px solid #b2f5ea' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                <span style={{ fontWeight: 'bold', color: '#2c7a7b' }}>⭐ Vos Points: {userProfile.points}</span>
                            </div>
                            <p style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>Échangez 50 points pour 5$ de rabais!</p>
                            <button
                                onClick={async () => {
                                    const success = await redeemPoints(50);
                                    if (success) setIsRedeemed(true);
                                }}
                                className="btn"
                                style={{ width: '100%', fontSize: '0.9rem', backgroundColor: '#38b2ac', color: 'white' }}
                            >
                                Utiliser mes points (-$5.00)
                            </button>
                        </div>
                    )}

                    {isRedeemed && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', color: 'var(--color-secondary)', fontWeight: 'bold' }}>
                            <span>Rabais Fidélité:</span>
                            <span>-$5.00</span>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', fontSize: '1.2rem', fontWeight: 'bold' }}>
                        <span>Total:</span>
                        <span>${finalPrice.toFixed(2)}</span>
                    </div>

                    {step === 'review' && (
                        <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setStep('shipping')}>
                            Passer à la livraison
                        </button>
                    )}
                    {step === 'shipping' && (
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn" onClick={() => setStep('review')}>Retour</button>
                            <button className="btn btn-primary" style={{ flex: 1 }}
                                onClick={() => {
                                    if (shipping.name && shipping.address) setStep('payment');
                                    else alert("Veuillez remplir tous les champs");
                                }}>
                                Paiement
                            </button>
                        </div>
                    )}
                    {step === 'payment' && (
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn" onClick={() => setStep('shipping')}>Retour</button>
                            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleCheckout} disabled={loading}>
                                {loading ? 'Traitement...' : 'Payer ' + finalPrice.toFixed(2) + '$'}
                            </button>
                        </div>
                    )}
                </div>

            </div>

            {/* Simple CSS implementation for this page's specific inputs */}
            <style>{`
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
            `}</style>
        </div>
    );
};

export default Cart;
