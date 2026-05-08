import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../ProtectedRoute';

// Mock the hooks
const mockUseAuth = vi.fn();
const mockUseUser = vi.fn();

vi.mock('../../context/AuthContext', () => ({
    useAuth: () => mockUseAuth(),
}));

vi.mock('../../context/UserContext', () => ({
    useUser: () => mockUseUser(),
}));

beforeEach(() => { vi.clearAllMocks(); });

function renderRoute(allowedRoles: Array<'customer' | 'employee' | 'manager' | 'admin'>, path = '/protected') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/login" element={<div>Login Page</div>} />
                <Route path="/" element={<div>Home Page</div>} />
                <Route path="/protected" element={<ProtectedRoute allowedRoles={allowedRoles} />}>
                    <Route index element={<div>Protected Content</div>} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

describe('ProtectedRoute', () => {
    it('shows loading state while auth is loading', () => {
        mockUseAuth.mockReturnValue({ currentUser: null, loading: true });
        mockUseUser.mockReturnValue({ userProfile: null, loadingProfile: true });

        renderRoute(['admin']);
        expect(screen.getByText('Loading...')).toBeDefined();
    });

    it('redirects to /login when no currentUser', () => {
        mockUseAuth.mockReturnValue({ currentUser: null, loading: false });
        mockUseUser.mockReturnValue({ userProfile: null, loadingProfile: false });

        renderRoute(['admin']);
        expect(screen.getByText('Login Page')).toBeDefined();
    });

    it('redirects to / when user role not in allowedRoles', () => {
        mockUseAuth.mockReturnValue({ currentUser: { uid: '1' }, loading: false });
        mockUseUser.mockReturnValue({ userProfile: { role: 'customer' }, loadingProfile: false });

        renderRoute(['admin']);
        expect(screen.getByText('Home Page')).toBeDefined();
    });

    it('renders Outlet when user has allowed role', () => {
        mockUseAuth.mockReturnValue({ currentUser: { uid: '1' }, loading: false });
        mockUseUser.mockReturnValue({ userProfile: { role: 'admin' }, loadingProfile: false });

        renderRoute(['admin']);
        expect(screen.getByText('Protected Content')).toBeDefined();
    });

    it('employee cannot access manager routes', () => {
        mockUseAuth.mockReturnValue({ currentUser: { uid: '1' }, loading: false });
        mockUseUser.mockReturnValue({ userProfile: { role: 'employee' }, loadingProfile: false });

        renderRoute(['manager', 'admin']);
        expect(screen.getByText('Home Page')).toBeDefined();
    });
});
