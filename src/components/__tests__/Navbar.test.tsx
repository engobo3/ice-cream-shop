import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Navbar from '../Navbar';
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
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
            loading: false,
            updateProfile: vi.fn()
        });
    });

    it('renders navigation links', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        expect(screen.getByText(/SCOOPS/i)).toBeInTheDocument();
        expect(screen.getByText('Accueil')).toBeInTheDocument();
        expect(screen.getByText('Menu')).toBeInTheDocument();
        expect(screen.getByText('À Propos')).toBeInTheDocument();
        expect(screen.getByText('Panier')).toBeInTheDocument();
        expect(screen.getByText('Connexion')).toBeInTheDocument();
    });

    it('displays logged in user information', () => {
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
        expect(screen.getByText('test')).toBeInTheDocument(); // split @
        expect(screen.getByText('Déconnexion')).toBeInTheDocument();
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
            loading: false,
            updateProfile: vi.fn()
        });
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>
        );
        expect(screen.getByText('⭐ 100 pts')).toBeInTheDocument();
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
        expect(screen.getByText('5')).toBeInTheDocument();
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
        await user.click(screen.getByText('Déconnexion'));
        expect(logoutMock).toHaveBeenCalled();
    });
});
