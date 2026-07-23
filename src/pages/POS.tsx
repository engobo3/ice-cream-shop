import React, { useEffect, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useSale } from '../context/SaleContext';
import { FlavorService } from '../services/FlavorService';
import { useCheckoutFlow } from '../hooks/useCheckoutFlow';
import { useShiftClose } from '../hooks/useShiftClose';
import { useCashPayout } from '../hooks/useCashPayout';
import { useToast } from '../context/ToastContext';
import CashPayoutModal from '../components/CashPayoutModal';
import CloseShiftModal from '../components/CloseShiftModal';
import type { Flavor } from '../models/Schemas';

const MOBILE_BREAKPOINT_PX = 768;

const POS: React.FC = () => {
    const { items, addToCart, removeFromCart, updateQuantity, totalPrice } = useCart();
    const { sale } = useSale();

    const [flavors, setFlavors] = useState<Flavor[]>([]);
    const [isMobile, setIsMobile] = useState(window.innerWidth <= MOBILE_BREAKPOINT_PX);

    const checkout = useCheckoutFlow();
    const shiftClose = useShiftClose();
    const cashPayout = useCashPayout();
    const toast = useToast();

    const [flavorsError, setFlavorsError] = useState(false);

    useEffect(() => {
        FlavorService.getActive()
            .then(flavors => { setFlavors(flavors); setFlavorsError(false); })
            .catch(err => {
                console.error('Error fetching flavors', err);
                setFlavorsError(true);
                toast.error('Impossible de charger les produits. Vérifiez la connexion.');
            });
    }, [toast]);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= MOBILE_BREAKPOINT_PX);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const handleQuickAdd = (flavor: Flavor) => {
        if (!flavor.id) return;

        // Round to whole cents — a percentage discount on an odd price yields
        // fractional cents otherwise, which then propagate into cart totals and
        // the order document. Matches the server's Math.round in createPosOrder.
        const price = sale?.isActive
            ? Math.round(flavor.price * (1 - sale.discountPercentage / 100))
            : flavor.price;

        addToCart({
            flavorId: flavor.id,
            name: flavor.name,
            price,
            type: 'cornet',
            quantity: 1,
            image: flavor.image ?? '',
        });
    };

    return (
        <div style={{
            display: 'flex',
            height: isMobile ? 'auto' : 'calc(100vh - 100px)',
            flexDirection: isMobile ? 'column' : 'row',
            overflow: isMobile ? 'visible' : 'hidden',
        }}>
            <CashPayoutModal
                open={cashPayout.open}
                amount={cashPayout.amount}
                reason={cashPayout.reason}
                submitting={cashPayout.submitting}
                onAmountChange={cashPayout.setAmount}
                onReasonChange={cashPayout.setReason}
                onCancel={cashPayout.closeModal}
                onConfirm={cashPayout.handleSubmit}
            />
            <CloseShiftModal
                open={shiftClose.open}
                blindCashCount={shiftClose.blindCashCount}
                submitting={shiftClose.submitting}
                onBlindCashCountChange={shiftClose.setBlindCashCount}
                onCancel={shiftClose.closeModal}
                onConfirm={shiftClose.handleClose}
            />

            {/* Left Side: Product Grid */}
            <div style={{ flex: 2, overflowY: 'auto', padding: isMobile ? '1rem' : '2rem', backgroundColor: '#f9f9f9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <h1 style={{ color: 'var(--color-house-green)', margin: 0, fontSize: 'clamp(1.2rem, 3vw, 1.8rem)' }}>Magazine / POS</h1>
                        <button onClick={cashPayout.openModal} className="btn btn-outline" style={{ fontSize: '0.8rem', padding: '0.3rem 0.8rem' }}>💸 Advance</button>
                        <button onClick={shiftClose.openModal} className="btn btn-outline" style={{ fontSize: '0.8rem', padding: '0.3rem 0.8rem' }}>🔐 Close Shift</button>
                    </div>
                    {sale && sale.isActive && (
                        <div style={{ backgroundColor: 'var(--color-accent)', color: 'white', padding: '0.5rem 1rem', borderRadius: '4px', fontWeight: 'bold' }}>
                            🔥 {sale.message} (-{sale.discountPercentage}%)
                        </div>
                    )}
                </div>

                {flavorsError && flavors.length === 0 && (
                    <div style={{
                        padding: '2rem', textAlign: 'center', backgroundColor: '#fdecea',
                        color: '#b71c1c', borderRadius: '10px', marginBottom: '1rem',
                    }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚠️</div>
                        <div style={{ fontWeight: 600 }}>Produits indisponibles</div>
                        <div style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
                            Impossible de charger le menu. Rechargez la page ou vérifiez la connexion.
                        </div>
                    </div>
                )}

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 1fr))',
                    gap: '1.5rem',
                }}>
                    {flavors.map(flavor => {
                        const displayPrice = sale?.isActive
                            ? Math.round(flavor.price * (1 - sale.discountPercentage / 100))
                            : flavor.price;

                        return (
                            <div
                                key={flavor.id}
                                onClick={() => handleQuickAdd(flavor)}
                                style={{
                                    cursor: 'pointer',
                                    backgroundColor: 'white',
                                    borderRadius: '10px',
                                    overflow: 'hidden',
                                    boxShadow: 'var(--shadow-sm)',
                                    transition: 'transform 0.1s',
                                }}
                                onMouseDown={e => e.currentTarget.style.transform = 'scale(0.98)'}
                                onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
                                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                            >
                                <img src={flavor.image} alt={flavor.name} style={{ width: '100%', height: '120px', objectFit: 'cover' }} />
                                <div style={{ padding: '1rem' }}>
                                    <h3 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{flavor.name}</h3>
                                    <div style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>
                                        ${(displayPrice / 100).toFixed(2)}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Right Side: Order Summary */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: 'white', borderLeft: '1px solid #ddd' }}>
                <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
                    {items.length === 0 ? (
                        <p style={{ textAlign: 'center', color: '#888', marginTop: '2rem' }}>La commande est vide</p>
                    ) : (
                        items.map(item => (
                            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #f0f0f0' }}>
                                <div>
                                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                                    <div style={{ fontSize: '0.8rem', color: '#666' }}>{item.type}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <button onClick={() => updateQuantity(item.id, -1)} style={{ width: '24px', height: '24px', cursor: 'pointer' }}>-</button>
                                    <span>{item.quantity}</span>
                                    <button onClick={() => updateQuantity(item.id, 1)} style={{ width: '24px', height: '24px', cursor: 'pointer' }}>+</button>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div style={{ fontWeight: 'bold' }}>${((item.price * item.quantity) / 100).toFixed(2)}</div>
                                    <button
                                        onClick={() => removeFromCart(item.id)}
                                        style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontSize: '1.2rem' }}
                                    >
                                        &times;
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div style={{ padding: '1.5rem', borderTop: '1px solid #eee', backgroundColor: '#f9f9f9' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', fontSize: '1.5rem', fontWeight: 'bold' }}>
                        <span>Total:</span>
                        <span>${(totalPrice / 100).toFixed(2)}</span>
                    </div>

                    {checkout.step === 'cart' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <input
                                    type="text"
                                    value={checkout.customerName}
                                    onChange={e => checkout.setCustomerName(e.target.value)}
                                    placeholder="Nom du client"
                                    style={{ flex: 1, padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.85rem' }}
                                />
                                <input
                                    type="tel"
                                    value={checkout.mobileNumber}
                                    onChange={e => checkout.setMobileNumber(e.target.value)}
                                    placeholder="Tel (WhatsApp)"
                                    style={{ flex: 1, padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.85rem' }}
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <button
                                    disabled={items.length === 0 || checkout.loading}
                                    onClick={() => checkout.startCheckout('cash')}
                                    className="btn"
                                    style={{ backgroundColor: '#28a745', color: 'white', padding: '1rem' }}
                                >
                                    💵 Espèces
                                </button>
                                <button
                                    disabled={items.length === 0 || checkout.loading}
                                    onClick={() => checkout.startCheckout('card')}
                                    className="btn"
                                    style={{ backgroundColor: '#007bff', color: 'white', padding: '1rem' }}
                                >
                                    💳 Carte
                                </button>
                            </div>
                        </div>
                    )}

                    {checkout.step === 'amount_tendered' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <h3 style={{ fontSize: '1rem' }}>Montant reçu:</h3>
                            <input
                                type="number"
                                autoFocus
                                value={checkout.amountTendered}
                                onChange={e => checkout.setAmountTendered(e.target.value)}
                                style={{ padding: '0.8rem', fontSize: '1.2rem', borderRadius: '4px', border: '1px solid #ccc' }}
                                placeholder="0.00"
                            />
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button onClick={checkout.cancel} className="btn btn-outline" style={{ width: '30%' }}>Annuler</button>
                                <button
                                    onClick={checkout.calculateChange}
                                    className="btn btn-primary"
                                    style={{ flex: 1 }}
                                    disabled={!checkout.amountTendered}
                                >
                                    Calculer Remise
                                </button>
                            </div>
                        </div>
                    )}

                    {checkout.step === 'choose_change_method' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                                <div style={{ fontSize: '0.9rem', color: '#666' }}>Monnaie à rendre:</div>
                                <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>
                                    ${checkout.changeDue.toFixed(2)}
                                </div>
                            </div>

                            <button
                                onClick={() => checkout.processPayment('cash')}
                                className="btn"
                                style={{ backgroundColor: '#eee', color: '#333', padding: '1rem', border: '1px solid #ccc' }}
                            >
                                💵 Rendre en Espèces
                            </button>
                        </div>
                    )}

                    {checkout.step === 'success' && (
                        <div style={{ backgroundColor: '#d4edda', color: '#155724', padding: '1.5rem', borderRadius: '12px', textAlign: 'center' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>✅</div>
                            <div style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>Paiement Réussi!</div>
                            {checkout.lastOrderNumber && (
                                <div style={{
                                    fontSize: '2.5rem', fontWeight: 800, color: '#155724',
                                    margin: '0.5rem 0', lineHeight: 1,
                                }}>
                                    #{checkout.lastOrderNumber}
                                </div>
                            )}
                            {checkout.customerName && (
                                <div style={{ fontSize: '1rem', marginBottom: '0.25rem' }}>{checkout.customerName}</div>
                            )}
                            {checkout.changeDue > 0 && (
                                <div style={{ fontSize: '0.9rem', marginTop: '0.5rem' }}>
                                    Monnaie rendue via {checkout.mobileNumber ? 'Mobile Money' : 'Espèces'}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default POS;
