
import React, { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import ClockButton from '../components/ClockButton';
import TodayTeam from '../components/TodayTeam';

import '../styles/layouts.css';

const EmployeeLayout: React.FC = () => {
    const { currentUser, logout } = useAuth();
    const [navOpen, setNavOpen] = useState(false);

    return (
        <div className="layout-container">
            <header className="layout-header employee">
                <div className="header-left">
                    <span className="header-title">SCOOPS Employé</span>
                    <button className="layout-menu-toggle" onClick={() => setNavOpen(!navOpen)}>
                        {navOpen ? '✕' : '☰'}
                    </button>
                    <nav className={`layout-nav${navOpen ? ' open' : ''}`}>
                        <Link to="/employee/pos" className="nav-link" onClick={() => setNavOpen(false)}>Caisse</Link>
                        <Link to="/employee/orders" className="nav-link" onClick={() => setNavOpen(false)}>Commandes</Link>
                        <Link to="/employee/buyer" className="nav-link" onClick={() => setNavOpen(false)}>Achats</Link>
                        <Link to="/employee/hours" className="nav-link" onClick={() => setNavOpen(false)}>Mes Heures</Link>
                    </nav>
                </div>
                <div className="header-right">
                    <ClockButton />
                    <span className="user-email">{currentUser?.email || 'Employé'}</span>
                    <button onClick={logout} className="btn btn-sm btn-danger">Déconnexion</button>
                </div>
            </header>
            <main className="layout-main">
                <TodayTeam />
                <Outlet />
            </main>
        </div>
    );
};

export default EmployeeLayout;
