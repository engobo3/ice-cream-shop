import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Navbar from '../Navbar';
import { vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import * as CartContext from '../../context/CartContext';
import * as AuthContext from '../../context/AuthContext';
import * as UserContext from '../../context/UserContext';

// Mock the contexts
const mockUseCart = vi.spyOn(CartContext, 'useCart');
const mockUseAuth = vi.spyOn(AuthContext, 'useAuth');
const mockUseUser = vi.spyOn(UserContext, 'useUser');

describe('Navbar', () => {
    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    beforeEach(() => {
        // Default mocks
        mockUseCart.mockReturnValue({
            totalItems: 0,
            items: [],
            addToCart: vi.fn(),
            removeFromCart: vi.fn(),
            updateQuantity: vi.fn(),
            clearCart: vi.fn(),
            totalPrice: 0
        });
        mockUseAuth.mockReturnValue({
            currentUser: null,
            loading: false,
            signup: vi.fn(),
            login: vi.fn(),
            logout: vi.fn()
        });
        mockUseUser.mockReturnValue({
            userProfile: null,
            loadingProfile: false,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
            clockInOut: vi.fn(),
            startLunch: vi.fn(),
            endLunch: vi.fn()
        });
    });

    it('renders navigation links', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        expect(screen.getByText('KINSHASA')).toBeInTheDocument();
        // Desktop + mobile both render Menu, Notre Histoire, Fidélité
        expect(screen.getAllByText('Menu')).toHaveLength(2);
        expect(screen.getAllByText('Notre Histoire')).toHaveLength(2);
        expect(screen.getAllByText('Fidélité')).toHaveLength(2);
        // Logged-out: Connexion appears in desktop + mobile
        expect(screen.getAllByText('Connexion')).toHaveLength(2);
    });

    it('displays logged in user controls', () => {
        mockUseAuth.mockReturnValue({
            currentUser: { email: 'test@example.com' } as any,
            loading: false,
            signup: vi.fn(),
            login: vi.fn(),
            logout: vi.fn()
        });
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        // Déconnexion appears in desktop + mobile
        const logoutButtons = screen.getAllByText('Déconnexion');
        expect(logoutButtons.length).toBeGreaterThanOrEqual(1);
        // Connexion should not appear when logged in
        expect(screen.queryByText('Connexion')).not.toBeInTheDocument();
    });

    it('displays user points', () => {
        mockUseAuth.mockReturnValue({
            currentUser: { email: 'test@example.com' } as any,
            loading: false,
            signup: vi.fn(),
            login: vi.fn(),
            logout: vi.fn()
        });
        mockUseUser.mockReturnValue({
            userProfile: { points: 100 } as any,
            loadingProfile: false,
            addPoints: vi.fn(),
            redeemPoints: vi.fn(),
            clockInOut: vi.fn(),
            startLunch: vi.fn(),
            endLunch: vi.fn()
        });
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        expect(screen.getByText(/★\s*100/)).toBeInTheDocument();
    });

    it('displays cart item count', () => {
        mockUseCart.mockReturnValue({
            totalItems: 5,
            items: [],
            addToCart: vi.fn(),
            removeFromCart: vi.fn(),
            updateQuantity: vi.fn(),
            clearCart: vi.fn(),
            totalPrice: 0
        });
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        // Cart count appears in both desktop and mobile nav
        const counts = screen.getAllByText('5');
        expect(counts.length).toBeGreaterThanOrEqual(1);
    });

    it('calls logout when button clicked', async () => {
        const logoutMock = vi.fn();
        mockUseAuth.mockReturnValue({
            currentUser: { email: 'test@example.com' } as any,
            loading: false,
            signup: vi.fn(),
            login: vi.fn(),
            logout: logoutMock
        });
        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        // Click the first (desktop) Déconnexion button
        const logoutButtons = screen.getAllByText('Déconnexion');
        await user.click(logoutButtons[0]);
        expect(logoutMock).toHaveBeenCalled();
    });
});
