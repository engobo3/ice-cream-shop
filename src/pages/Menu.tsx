
import React, { useEffect, useState } from 'react';
import FlavorCard from '../components/FlavorCard';
import OrderModal from '../components/OrderModal';
import { useSale } from '../context/SaleContext';
import { FlavorService } from '../services/FlavorService';

// Mock data fallback — only active flavors shown (2 per day)
const MOCK_FLAVORS = [
    { id: '1', name: "Chocolat", description: "Chocolat riche et onctueux, un classique intemporel.", price: 300, image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80", popular: true, active: true },
    { id: '2', name: "Vanille", description: "Vanille douce et crémeuse, la base parfaite.", price: 300, image: "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=600&q=80", popular: true, active: true },
    { id: '3', name: "Fraise", description: "Fraises fraîches et sucrées, un goût de soleil.", price: 300, image: "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?auto=format&fit=crop&w=600&q=80", popular: true, active: false },
    { id: '4', name: "Citron", description: "Citron acidulé et rafraîchissant, parfait sous la chaleur de Kin.", price: 300, image: "https://images.unsplash.com/photo-1560008581-09826d1de69e?auto=format&fit=crop&w=600&q=80", popular: false, active: false },
    { id: '5', name: "Banane", description: "Banane mûre et onctueuse, saveur tropicale du Congo.", price: 300, image: "https://images.unsplash.com/photo-1551024601-563d6b81d219?auto=format&fit=crop&w=600&q=80", popular: true, active: false }
];

const Menu: React.FC = () => {
    // const { addToCart } = useCart(); // Unused here, handled in OrderModal
    const { sale } = useSale();
    const [flavors, setFlavors] = useState<any[]>(MOCK_FLAVORS.filter(f => f.active !== false));

    const [selectedFlavor, setSelectedFlavor] = useState<any | null>(null);

    useEffect(() => {
        const fetchFlavors = async () => {
            try {
                const activeFlavors = await FlavorService.getActive();
                if (activeFlavors.length > 0) {
                    setFlavors(activeFlavors);
                } else {
                    setFlavors(MOCK_FLAVORS.filter(f => f.active !== false));
                }
            } catch (error) {
                console.warn("Error fetching flavors from Firebase, using mock data:", error);
                setFlavors(MOCK_FLAVORS.filter(f => f.active !== false));
            }
        };
        fetchFlavors();
    }, []);

    return (
        <div className="container section-padding">
            <div style={{ textAlign: 'center', marginBottom: 'var(--spacing-lg)' }}>
                <h1 style={{ fontSize: '3rem', marginBottom: '1rem', textAlign: 'center', color: 'var(--color-house-green)' }}>Nos Saveurs</h1>

                {sale && sale.isActive && (
                    <div style={{
                        textAlign: 'center',
                        backgroundColor: 'var(--color-accent)',
                        color: 'var(--color-white)',
                        padding: '1rem',
                        borderRadius: '0',
                        marginBottom: '2rem',
                        fontWeight: 'bold',
                        fontSize: '1.2rem',
                        boxShadow: 'var(--shadow-sm)'
                    }}>
                        🎉 {sale.message} - {sale.discountPercentage}% de rabais sur tout!
                    </div>
                )}

                <p style={{ maxWidth: '600px', margin: '0 auto', fontSize: '1.5rem', color: 'var(--color-text)', fontWeight: 300 }}>
                    Saveurs tropicales du Congo, faites avec amour à Kinshasa.
                </p>
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(250px, 100%), 1fr))',
                gap: '2.5rem'
            }}>
                {flavors.map((flavor) => {
                    const originalPrice = typeof flavor.price === 'string'
                        ? parseFloat(flavor.price.replace('$', '')) // Legacy support
                        : flavor.price / 100; // Integer cents to dollars

                    // NOTE: getDiscountedPrice might expect string. Let's fix usage.
                    // Ideally we fix SaleContext too, but for now let's format it back string for the context helper?
                    // Better: logic in component.

                    let displayPrice = originalPrice;
                    if (sale?.isActive) {
                        displayPrice = originalPrice * (1 - sale.discountPercentage / 100);
                    }

                    return (
                        <FlavorCard
                            key={flavor.id}
                            flavor={{
                                ...flavor,
                                price: flavor.price // Keeping raw value (number or string) for internal logic? 
                                // OrderModal expects number now. 
                                // We should normalize flavor.price to number here if it's string (Legacy)
                                // price: typeof flavor.price === 'string' ? parseFloat(flavor.price.replace('$', '')) * 100 : flavor.price
                            }}
                            // We don't use onAddToCart here because the card expects user to click "Add" to open modal
                            // but if we did, we'd need to fix the signature.
                            // Instead, we ensure onOrder sets the correctly priced flavor.
                            displayPrice={displayPrice}
                            originalPrice={originalPrice}
                            isSale={sale?.isActive}
                            onOrder={() => setSelectedFlavor({
                                ...flavor,
                                price: typeof flavor.price === 'string' ? parseFloat(flavor.price.replace('$', '')) * 100 : flavor.price
                            })}
                        />
                    );
                })}
            </div>

            {selectedFlavor && (
                <OrderModal
                    flavor={selectedFlavor}
                    onClose={() => setSelectedFlavor(null)}
                />
            )}
        </div>
    );
};

export default Menu;
