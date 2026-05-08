
import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
    allowedRoles: Array<'customer' | 'employee' | 'manager' | 'admin'>;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles }) => {
    const { currentUser, loading: authLoading } = useAuth();
    const { userProfile, loadingProfile } = useUser();

    if (authLoading || loadingProfile) {
        return <div>Loading...</div>;
    }

    if (!currentUser) {
        return <Navigate to="/login" replace />;
    }

    if (!userProfile?.role || !allowedRoles.includes(userProfile.role)) {
        // Redirect to appropriate home based on role, or access denied page
        // For now, redirect to customer home
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;
