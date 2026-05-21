import React from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';

const Navbar: React.FC = () => {
    const { totalItems } = useCart();
    const { currentUser, logout } = useAuth();
    const { userProfile } = useUser();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

    const leftLinks = (
        <div className="desktop-only" style={{ display: 'flex', gap: '1.5rem', marginLeft: '2rem', fontWeight: 800, fontSize: '0.9rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
            <Link to="/menu" style={{ color: 'var(--color-black)' }}>Menu</Link>
            <Link to="/" style={{ color: 'var(--color-black)' }}>Fidélité</Link>
            <Link to="/about" style={{ color: 'var(--color-black)' }}>Notre Histoire</Link>
        </div>
    );

    const rightActions = currentUser ? (
        <div className="desktop-only" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            <Link to="/orders" style={{ color: 'var(--color-black)', fontWeight: 600, fontSize: '0.9rem' }}>
                Mes commandes
            </Link>

            {userProfile && (
                <span style={{
                    color: 'var(--color-primary)',
                    fontWeight: 700
                }}>
                    ★ {userProfile.points}
                </span>
            )}

            <button
                onClick={logout}
                className="btn btn-outline"
                style={{ fontSize: '0.9rem' }}
            >
                Déconnexion
            </button>

            <Link to="/cart" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                🛒 {totalItems > 0 && totalItems}
            </Link>
        </div>
    ) : (
        <div className="desktop-only" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginRight: '1rem' }}>
                <span style={{ fontSize: '1.2rem' }}>📍</span>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Nos Points de Vente</span>
            </div>
            <Link to="/login" className="btn btn-outline">Connexion</Link>
            <Link to="/signup" className="btn btn-primary">S'inscrire</Link>
            <Link to="/cart" style={{ marginLeft: '1rem' }}>
                🛒
                {totalItems > 0 && (
                    <span style={{
                        marginLeft: '5px',
                        fontWeight: 'bold',
                        color: 'var(--color-primary)'
                    }}>
                        {totalItems}
                    </span>
                )}
            </Link>
        </div>
    );

    // Mobile Menu
    const mobileMenu = (
        <div className={`mobile-only ${isMobileMenuOpen ? 'open' : ''}`} style={{
            position: 'absolute',
            top: '80px', // Below navbar
            left: 0,
            right: 0,
            backgroundColor: 'white',
            padding: '2rem',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
            display: isMobileMenuOpen ? 'flex' : 'none',
            flexDirection: 'column',
            gap: '1.5rem',
            zIndex: 999
        }}>
            <Link to="/menu" onClick={() => setIsMobileMenuOpen(false)} style={{ fontSize: '1.2rem', fontWeight: 600 }}>Menu</Link>
            <Link to="/" onClick={() => setIsMobileMenuOpen(false)} style={{ fontSize: '1.2rem', fontWeight: 600 }}>Fidélité</Link>
            <Link to="/about" onClick={() => setIsMobileMenuOpen(false)} style={{ fontSize: '1.2rem', fontWeight: 600 }}>Notre Histoire</Link>
            <hr style={{ border: 'none', borderTop: '1px solid #eee' }} />

            {currentUser ? (
                <>
                    <Link to="/orders" onClick={() => setIsMobileMenuOpen(false)} style={{ fontSize: '1.2rem', fontWeight: 600 }}>Mes commandes</Link>
                    <button onClick={() => { logout(); setIsMobileMenuOpen(false); }} style={{ textAlign: 'left', fontSize: '1rem' }}>Déconnexion</button>
                </>
            ) : (
                <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                    <Link to="/login" className="btn btn-outline" onClick={() => setIsMobileMenuOpen(false)}>Connexion</Link>
                    <Link to="/signup" className="btn btn-primary" onClick={() => setIsMobileMenuOpen(false)}>S'inscrire</Link>
                </div>
            )}
        </div>
    );

    return (
        <nav style={{
            height: '80px', // Slightly shorter than desktop sometimes, keeping simple
            backgroundColor: 'var(--color-white)',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
            position: 'sticky',
            top: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center'
        }}>
            <div className="container" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%'
            }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                    {/* Logo Area */}
                    <Link to="/" style={{ marginRight: '1rem', display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
                        <div style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--color-primary)',
                            color: 'white',
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            fontWeight: 'bold',
                            fontSize: '1.2rem'
                        }}>
                            S
                        </div>
                        <span style={{
                            marginLeft: '0.5rem',
                            fontSize: '0.7rem',
                            color: 'var(--color-primary)',
                            fontWeight: 'bold',
                            letterSpacing: '1px'
                        }}>KINSHASA</span>
                    </Link>
                    {leftLinks}
                </div>

                <div>
                    {rightActions}

                    {/* Mobile Controls */}
                    <div className="mobile-only" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <Link to="/cart" style={{ display: 'flex', alignItems: 'center' }}>
                            🛒 {totalItems > 0 && <span style={{ marginLeft: '5px', color: 'var(--color-primary)', fontWeight: 'bold' }}>{totalItems}</span>}
                        </Link>
                        <button
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                            style={{ fontSize: '1.5rem', padding: '0.5rem' }}
                        >
                            {isMobileMenuOpen ? '✕' : '☰'}
                        </button>
                    </div>
                </div>
            </div>
            {mobileMenu}
        </nav>
    );
};



export default Navbar;

