import React from 'react';

interface FlavorCardProps {
    flavor?: any; // To support the new object passing
    name?: string; // Optional for backward compatibility if needed, or remove
    description?: string;
    price?: string;
    image?: string;
    popular?: boolean;
    onOrder?: () => void;
    onAddToCart?: (quantity: number, type: 'cone' | 'cup' | 'tub') => void;
    displayPrice?: number;
    originalPrice?: number;
    isSale?: boolean;
}

const FlavorCard: React.FC<FlavorCardProps> = (props) => {
    // Destructure with fallback if flavor object is passed
    const {
        name = props.flavor?.name,
        description = props.flavor?.description,
        image = props.flavor?.image,
        popular = props.flavor?.popular,
        onOrder,
        displayPrice,
        originalPrice,
        isSale
    } = props;

    // Price display logic
    const formatPrice = (p?: string | number) => {
        if (typeof p === 'number') return `$${(p / 100).toFixed(2)}`;
        return p;
    };

    const priceDisplay = isSale && displayPrice !== undefined && originalPrice !== undefined ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span style={{ textDecoration: 'line-through', fontSize: '0.9rem', color: '#999' }}>${originalPrice.toFixed(2)}</span>
            <span style={{ fontWeight: 'bold', color: 'red', fontSize: '1.25rem' }}>${displayPrice.toFixed(2)}</span>
        </div>
    ) : (
        <span style={{ fontWeight: 'bold', color: 'var(--color-primary)', fontSize: '1.25rem' }}>
            {formatPrice(props.price || props.flavor?.price)}
        </span>
    );

    return (
        <div style={{
            backgroundColor: 'var(--color-white)',
            borderRadius: '20px',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-sm)',
            transition: 'transform 0.3s ease',
            cursor: 'pointer',
            position: 'relative',
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
        }}
            onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-10px)';
                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
            }}
            onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
            }}
        >
            {popular && (
                <span style={{
                    position: 'absolute',
                    top: '1rem',
                    right: '1rem',
                    backgroundColor: 'var(--color-secondary)',
                    color: 'var(--color-dark)',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '50px',
                    fontSize: '0.8rem',
                    fontWeight: 'bold',
                    zIndex: 1
                }}>
                    POPULAIRE
                </span>
            )}
            <div style={{ height: '250px', overflow: 'hidden', flexShrink: 0 }}>
                <img
                    src={image}
                    alt={name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            </div>
            <div style={{ padding: '1.5rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.5rem', margin: 0 }}>{name}</h3>
                    {priceDisplay}
                </div>
                <p style={{ color: 'var(--color-text)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                    {description}
                </p>
                <button
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={(e) => {
                        e.stopPropagation();
                        onOrder?.();
                    }}
                >
                    Ajouter au panier
                </button>
            </div>
        </div>
    );
};

export default FlavorCard;
