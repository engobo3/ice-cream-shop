import React from 'react';
import Hero from '../components/Hero';
import FlavorCard from '../components/FlavorCard';

const FEATURED_FLAVORS = [
    {
        id: 1,
        name: "Vanille Classique",
        description: "Gousses de vanille de Madagascar infusées dans notre crème signature.",
        price: "$5.00",
        image: "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=600&q=80",
        popular: true
    },
    {
        id: 2,
        name: "Chocolat Noir",
        description: "Chocolat noir 70% avec des rubans de fudge maison.",
        price: "$5.50",
        image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80",
        popular: true
    }
];

const Home: React.FC = () => {
    return (
        <div>
            <Hero />

            <section className="container section-padding">
                <div style={{ textAlign: 'center', marginBottom: 'var(--spacing-lg)' }}>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        Nos Favoris
                    </span>
                    <h2 style={{ fontSize: '3rem', marginTop: '0.5rem' }}>Saveurs Tendances</h2>
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                    gap: '2rem'
                }}>
                    {FEATURED_FLAVORS.map(flavor => (
                        <FlavorCard
                            key={flavor.id}
                            name={flavor.name}
                            description={flavor.description}
                            price={flavor.price}
                            image={flavor.image}
                            popular={flavor.popular}
                        />
                    ))}
                </div>

                <div style={{ textAlign: 'center', marginTop: 'var(--spacing-lg)' }}>
                    <button className="btn" style={{
                        border: '2px solid var(--color-dark)',
                        backgroundColor: 'transparent',
                        padding: '1rem 3rem'
                    }}>
                        Voir Toutes les Saveurs
                    </button>
                </div>
            </section>
        </div>
    );
};

export default Home;
