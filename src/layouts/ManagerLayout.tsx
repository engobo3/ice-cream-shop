
import React, { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import '../styles/layouts.css';

const ManagerLayout: React.FC = () => {
    const { logout } = useAuth();
    const [navOpen, setNavOpen] = useState(false);

    return (
        <div className="layout-container">
            <header className="layout-header manager">
                <div className="header-left">
                    <span className="header-title">SCOOPS Gérant</span>
                    <button className="layout-menu-toggle" onClick={() => setNavOpen(!navOpen)}>
                        {navOpen ? '✕' : '☰'}
                    </button>
                    <nav className={`layout-nav${navOpen ? ' open' : ''}`}>
                        <Link to="/manager/dashboard" className="nav-link" onClick={() => setNavOpen(false)}>Tableau de Bord</Link>
                        <Link to="/manager/pos" className="nav-link" onClick={() => setNavOpen(false)}>Caisse</Link>
                        <Link to="/manager/store" className="nav-link" onClick={() => setNavOpen(false)}>Magasin</Link>
                        <Link to="/manager/warehouse" className="nav-link" onClick={() => setNavOpen(false)}>Entrepôt</Link>
                        <Link to="/manager/accounting" className="nav-link" onClick={() => setNavOpen(false)}>Comptabilité</Link>
                        <Link to="/manager/schedule" className="nav-link" onClick={() => setNavOpen(false)}>Planning</Link>
                        <Link to="/manager/buyer" className="nav-link" onClick={() => setNavOpen(false)}>Achats</Link>
                        <Link to="/manager/payroll" className="nav-link" onClick={() => setNavOpen(false)}>Paie</Link>
                        <Link to="/manager/predictions" className="nav-link" onClick={() => setNavOpen(false)}>Predictions</Link>
                    </nav>
                </div>
                <button onClick={logout} className="btn btn-sm btn-outline-light">Déconnexion</button>
            </header>
            <main className="layout-main">
                <Outlet />
            </main>
        </div>
    );
};

export default ManagerLayout;
