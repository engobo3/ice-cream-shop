
import React from 'react';
import Navbar from '../components/Navbar';
import { Outlet } from 'react-router-dom';
import ChatWidget from '../components/ChatWidget';

import '../styles/layouts.css';

const CustomerLayout: React.FC = () => {
    return (
        <div className="layout-container">
            <Navbar />
            <main className="layout-main">
                <Outlet />
            </main>
            <footer className="layout-footer">
                <div className="container">
                    <p>&copy; 2024 SCOOPS Ice Cream Kinshasa. Tous droits réservés.</p>
                </div>
            </footer>
            <ChatWidget />
        </div>
    );
};

export default CustomerLayout;
