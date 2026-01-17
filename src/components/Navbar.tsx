import React from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';


const Navbar: React.FC = () => {
    const { totalItems } = useCart();
    const { currentUser, logout } = useAuth();
    const { userProfile } = useUser();

    const userLinks = currentUser ? (
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            {userProfile && (
                <span style={{
                    backgroundColor: 'var(--color-secondary)',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '12px',
                    fontSize: '0.8rem',
                    fontWeight: 'bold',
                    color: 'var(--color-dark)'
                }}>
                    ⭐ {userProfile.points} pts
                </span>
            )}
            <span style={{ fontSize: '0.9rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                {currentUser.email?.split('@')[0]}
            </span>
            <button
                onClick={logout}
                style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 600,
                    color: 'var(--color-text)',
                    fontSize: '1rem',
                    padding: 0
                }}
            >
                Déconnexion
            </button>
        </div>
    ) : (
        <Link to="/login" style={{ fontWeight: 600, color: 'var(--color-dark)' }}>Connexion</Link>
    );

    return (
        <nav style={{
            padding: '1.5rem 0',
            backgroundColor: 'rgba(255,255,255,0.95)',
            position: 'sticky',
            top: 0,
            zIndex: 1000,
            backdropFilter: 'blur(10px)',
            borderBottom: '1px solid var(--color-light)'
        }}>
            <div className="container" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <Link to="/" style={{
                    fontSize: '1.5rem',
                    fontWeight: '800',
                    fontFamily: 'var(--font-heading)',
                    color: 'var(--color-primary)',
                    letterSpacing: '-0.5px'
                }}>
                    🍦 SCOOPS
                </Link>

                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <Link to="/" style={{ fontWeight: 600, color: 'var(--color-dark)' }}>Accueil</Link>
                    <Link to="/menu" style={{ fontWeight: 600, color: 'var(--color-dark)' }}>Menu</Link>
                    <Link to="/about" style={{ fontWeight: 600, color: 'var(--color-dark)' }}>À Propos</Link>
                    {userLinks}
                    <Link to="/cart" className="btn btn-primary" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span>🛒</span>
                        <span>Panier</span>
                        {totalItems > 0 && (
                            <span style={{
                                backgroundColor: 'white',
                                color: 'var(--color-primary)',
                                borderRadius: '50%',
                                padding: '0.2rem 0.5rem',
                                fontSize: '0.8rem',
                                fontWeight: 'bold',
                                lineHeight: 1
                            }}>
                                {totalItems}
                            </span>
                        )}
                    </Link>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
