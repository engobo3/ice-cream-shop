import React from 'react';
import { Link } from 'react-router-dom';

const Hero: React.FC = () => {
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--spacing-xl) 0',
            minHeight: '80vh',
            background: 'linear-gradient(135deg, #FFF5F5 0%, #E2F0CB 100%)',
            borderRadius: '0 0 50% 50% / 4%',
            marginBottom: 'var(--spacing-xl)'
        }}>
            <div className="container" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-lg)', alignItems: 'center' }}>
                <div>
                    <span style={{
                        textTransform: 'uppercase',
                        letterSpacing: '2px',
                        fontWeight: 600,
                        color: 'var(--color-dark)',
                        marginBottom: 'var(--spacing-sm)',
                        display: 'block'
                    }}>Gelato & Sorbet Authentiques</span>
                    <h1 style={{
                        fontSize: '4.5rem',
                        marginBottom: 'var(--spacing-md)',
                        color: 'var(--color-dark)',
                        lineHeight: 1.1
                    }}>
                        La vie est courte, <br />
                        <span style={{ color: 'var(--color-primary)' }}>Mangez le dessert en premier.</span>
                    </h1>
                    <p style={{
                        fontSize: '1.25rem',
                        marginBottom: 'var(--spacing-md)',
                        color: 'var(--color-text)',
                        maxWidth: '500px'
                    }}>
                        Fabriqué quotidiennement avec du lait biologique et des fruits frais. Découvrez les boules les plus crémeuses de la ville.
                    </p>
                    <div style={{ display: 'flex', gap: '1rem' }}>
                        <Link to="/menu" className="btn btn-primary" style={{ padding: '1rem 2rem', fontSize: '1.2rem' }}>
                            Voir le Menu
                        </Link>
                        <Link to="/about" className="btn" style={{
                            padding: '1rem 2rem',
                            fontSize: '1.2rem',
                            backgroundColor: 'white',
                            boxShadow: 'var(--shadow-sm)'
                        }}>
                            Notre Histoire
                        </Link>
                    </div>
                </div>
                <div style={{ position: 'relative' }}>
                    {/* Placeholder for Hero Image - in real app use an actual image */}
                    <div style={{
                        width: '100%',
                        height: '500px',
                        backgroundColor: 'var(--color-white)',
                        borderRadius: '30% 70% 70% 30% / 30% 30% 70% 70%',
                        boxShadow: 'var(--shadow-lg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        position: 'relative'
                    }}>
                        <img
                            src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80"
                            alt="Ice cream cones"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Hero;
