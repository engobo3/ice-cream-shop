import React, { useEffect, useState } from 'react';
import FlavorCard from '../components/FlavorCard';
import OrderModal from '../components/OrderModal';
import { useSale } from '../context/SaleContext';
import { FlavorService } from '../services/FlavorService';
import type { Flavor } from '../models/Schemas';

const Menu: React.FC = () => {
    const { sale } = useSale();
    const [flavors, setFlavors] = useState<Flavor[]>([]);
    const [selectedFlavor, setSelectedFlavor] = useState<Flavor | null>(null);

    useEffect(() => {
        const fetchFlavors = async () => {
            try {
                setFlavors(await FlavorService.getActive());
            } catch (error) {
                console.warn("Error fetching flavors from Firebase:", error);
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
                    const originalPrice = flavor.price / 100;
                    const displayPrice = sale?.isActive
                        ? originalPrice * (1 - sale.discountPercentage / 100)
                        : originalPrice;

                    return (
                        <FlavorCard
                            key={flavor.id}
                            flavor={flavor}
                            displayPrice={displayPrice}
                            originalPrice={originalPrice}
                            isSale={sale?.isActive}
                            onOrder={() => setSelectedFlavor(flavor)}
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
