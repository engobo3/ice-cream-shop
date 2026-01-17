
import React, { useEffect, useState } from 'react';
import FlavorCard from '../components/FlavorCard';
import OrderModal from '../components/OrderModal';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useSale } from '../context/SaleContext';

// Mock data fallback
const MOCK_FLAVORS = [
    { id: '1', name: "Vanille Classique", description: "Gousses de vanille de Madagascar infusées dans notre crème signature.", price: "$5.00", image: "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=600&q=80", popular: true },
    { id: '2', name: "Chocolat Noir", description: "Chocolat noir 70% avec des rubans de fudge maison.", price: "$5.50", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80", popular: true },
    { id: '3', name: "Fraise des Champs", description: "Fraises locales fraîches mélangées à notre base crémeuse.", price: "$5.00", image: "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?auto=format&fit=crop&w=600&q=80", popular: false },
    { id: '4', name: "Caramel Salé", description: "Caramel au beurre salé fait maison.", price: "$5.50", image: "https://images.unsplash.com/photo-1551024601-563d6b81d219?auto=format&fit=crop&w=600&q=80", popular: true },
    { id: '5', name: "Menthe Pépites", description: "Menthe fraîche infusée avec des éclats de chocolat noir.", price: "$5.25", image: "https://images.unsplash.com/photo-1560008581-09826d1de69e?auto=format&fit=crop&w=600&q=80", popular: false },
    { id: '6', name: "Cookie Dough", description: "Pâte à biscuit crue et pépites de chocolat.", price: "$6.00", image: "https://images.unsplash.com/photo-1567696911980-2c0c961ea01d?auto=format&fit=crop&w=600&q=80", popular: true }
];

const Menu: React.FC = () => {
    // const { addToCart } = useCart(); // Unused here, handled in OrderModal
    const { getDiscountedPrice, sale } = useSale();
    const [flavors, setFlavors] = useState<any[]>(MOCK_FLAVORS);

    const [selectedFlavor, setSelectedFlavor] = useState<any | null>(null);

    useEffect(() => {
        const fetchFlavors = async () => {
            try {
                const querySnapshot = await getDocs(collection(db, "flavors"));
                if (!querySnapshot.empty) {
                    const flavorData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                    setFlavors(flavorData);
                } else {
                    // Fallback if DB empty
                    setFlavors(MOCK_FLAVORS);
                }
            } catch (error) {
                console.warn("Error fetching flavors from Firebase, using mock data:", error);
                setFlavors(MOCK_FLAVORS);
            }
        };
        fetchFlavors();
    }, []);

    return (
        <div className="container section-padding">
            <div style={{ textAlign: 'center', marginBottom: 'var(--spacing-lg)' }}>
                <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem', textAlign: 'center' }}>Nos Saveurs 🍦</h1>

                {sale && sale.isActive && (
                    <div style={{
                        textAlign: 'center',
                        backgroundColor: 'var(--color-primary)',
                        color: 'var(--color-dark)',
                        padding: '1rem',
                        borderRadius: '10px',
                        marginBottom: '2rem',
                        fontWeight: 'bold',
                        fontSize: '1.2rem',
                        boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
                    }}>
                        🎉 {sale.message} - {sale.discountPercentage}% de rabais sur tout!
                    </div>
                )}

                <p style={{ maxWidth: '600px', margin: '0 auto', fontSize: '1.2rem', color: 'var(--color-text)' }}>
                    Explorez notre sélection artisanale de saveurs.
                </p>
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                gap: '2.5rem'
            }}>
                {flavors.map((flavor) => {
                    const originalPrice = parseFloat(flavor.price.replace('$', ''));
                    const discountedPrice = getDiscountedPrice(flavor.price);

                    return (
                        <FlavorCard
                            key={flavor.id}
                            flavor={{
                                ...flavor,
                                price: `$${originalPrice.toFixed(2)}`
                            }}
                            // We don't use onAddToCart here because the card expects user to click "Add" to open modal
                            // but if we did, we'd need to fix the signature.
                            // Instead, we ensure onOrder sets the correctly priced flavor.
                            displayPrice={discountedPrice}
                            originalPrice={originalPrice}
                            isSale={sale?.isActive}
                            onOrder={() => setSelectedFlavor({
                                ...flavor,
                                price: `$${discountedPrice.toFixed(2)}`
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
