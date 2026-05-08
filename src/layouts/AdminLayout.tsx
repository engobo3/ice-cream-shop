
import React, { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import '../styles/layouts.css';

const AdminLayout: React.FC = () => {
    const { logout } = useAuth();
    const [navOpen, setNavOpen] = useState(false);

    return (
        <div className="layout-container">
            <header className="layout-header admin">
                <div className="header-left">
                    <span className="header-title">SCOOPS Admin</span>
                    <button className="layout-menu-toggle" onClick={() => setNavOpen(!navOpen)}>
                        {navOpen ? '✕' : '☰'}
                    </button>
                    <nav className={`layout-nav${navOpen ? ' open' : ''}`}>
                        <Link to="/admin/stores" className="nav-link" onClick={() => setNavOpen(false)}>Stores</Link>
                        <Link to="/admin/users" className="nav-link" onClick={() => setNavOpen(false)}>Users</Link>
                        <Link to="/admin/predictions" className="nav-link" onClick={() => setNavOpen(false)}>Predictions</Link>
                        <Link to="/admin/settings" className="nav-link" onClick={() => setNavOpen(false)}>Settings</Link>
                    </nav>
                </div>
                <button onClick={logout} className="btn btn-sm btn-outline-light">Logout</button>
            </header>
            <main className="layout-main">
                <Outlet />
            </main>
        </div>
    );
};

export default AdminLayout;
