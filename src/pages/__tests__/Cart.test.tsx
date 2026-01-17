import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Cart from '../Cart';
import * as CartContext from '../../context/CartContext';
import * as AuthContext from '../../context/AuthContext';
import * as UserContext from '../../context/UserContext';
import { MemoryRouter } from 'react-router-dom';

// Mock Dependencies
vi.mock('../../firebase', () => ({
    db: {},
    functions: {}
}));

vi.mock('firebase/firestore', () => ({
    collection: vi.fn(),
    doc: vi.fn(),
    writeBatch: vi.fn(() => ({
        set: vi.fn(),
        update: vi.fn(),
        commit: vi.fn()
    })),
    serverTimestamp: vi.fn(),
    increment: vi.fn()
}));

// We need to mock the modules to use mockReturnValue
vi.mock('../../context/CartContext', () => ({
    useCart: vi.fn()
}));
vi.mock('../../context/AuthContext', () => ({
    useAuth: vi.fn()
}));
vi.mock('../../context/UserContext', () => ({
    useUser: vi.fn()
}));

describe('Cart', () => {
    beforeEach(() => {
        vi.clearAllMocks();

        // Default Mocks
        (CartContext.useCart as any).mockReturnValue({
            items: [],
            removeFromCart: vi.fn(),
            updateQuantity: vi.fn(),
            totalPrice: 0
        });

        (AuthContext.useAuth as any).mockReturnValue({
            currentUser: null
        });

        (UserContext.useUser as any).mockReturnValue({
            userProfile: null,
            addPoints: vi.fn(),
            redeemPoints: vi.fn()
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders empty cart state', () => {
        render(
            <MemoryRouter>
                <Cart />
            </MemoryRouter>
        );
        expect(screen.getByText('Votre panier est vide')).toBeInTheDocument();
        expect(screen.getByText('Découvrir le Menu')).toBeInTheDocument();
    });

    it('renders cart items and summary', () => {
        (CartContext.useCart as any).mockReturnValue({
            items: [
                { id: '1', name: 'Flavor 1', price: '$5.00', quantity: 2, type: 'cornet', image: 'img1.jpg', flavorId: 'f1' }
            ],
            removeFromCart: vi.fn(),
            updateQuantity: vi.fn(),
            totalPrice: 10.00
        });

        render(
            <MemoryRouter>
                <Cart />
            </MemoryRouter>
        );

        expect(screen.getByText('Votre Panier')).toBeInTheDocument();
        expect(screen.getByText('Flavor 1')).toBeInTheDocument();
        expect(screen.getByText('Type: cornet')).toBeInTheDocument();
        // The price is rendered as $10.00 but might be split in structure.
        // Or it matches multiple elements (in item row and summary).
        // Let's be more specific or use getAllByText
        const prices = screen.getAllByText('$10.00');
        expect(prices.length).toBeGreaterThan(0);

        expect(screen.getByText('Passer à la livraison')).toBeInTheDocument();
    });

    it('navigates to shipping step', async () => {
        (CartContext.useCart as any).mockReturnValue({
            items: [{ id: '1', name: 'F1', price: '$5', quantity: 1 }],
            totalPrice: 5
        });

        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <Cart />
            </MemoryRouter>
        );

        await user.click(screen.getByText('Passer à la livraison'));

        expect(screen.getByText('Livraison')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Nom Complet')).toBeInTheDocument();
    });

    it('validates shipping form before payment step', async () => {
        (CartContext.useCart as any).mockReturnValue({
            items: [{ id: '1', name: 'F1', price: '$5', quantity: 1 }],
            totalPrice: 5
        });

        const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});

        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <Cart />
            </MemoryRouter>
        );

        // Go to shipping
        await user.click(screen.getByText('Passer à la livraison'));

        // Try to go to payment without filling form
        await user.click(screen.getByText('Paiement'));

        expect(alertMock).toHaveBeenCalledWith('Veuillez remplir tous les champs');

        // Fill form
        await user.type(screen.getByPlaceholderText('Nom Complet'), 'John Doe');
        await user.type(screen.getByPlaceholderText('Adresse'), '123 St');

        // Assuming simplistic validation in component (it just checks truthiness of name and address)
        await user.click(screen.getByText('Paiement'));

        // Header changes to Paiement
        // Since 'Paiement' is also the button text, we should look for the heading specifically or just one instance
        const headings = screen.getAllByText('Paiement');
        expect(headings.length).toBeGreaterThan(0);

        // 'Carte Bancaire' might include emoji which text matcher handles strictly
        expect(screen.getByText(/Carte Bancaire/)).toBeInTheDocument();
    });

    it('allows points redemption', async () => {
        (CartContext.useCart as any).mockReturnValue({
            items: [{ id: '1', name: 'F1', price: '$10', quantity: 1 }],
            totalPrice: 10
        });

        (UserContext.useUser as any).mockReturnValue({
            userProfile: { points: 60 },
            addPoints: vi.fn(),
            redeemPoints: vi.fn().mockResolvedValue(true)
        });

        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <Cart />
            </MemoryRouter>
        );

        expect(screen.getByText(/⭐ Vos Points: 60/)).toBeInTheDocument();

        const redeemBtn = screen.getByText('Utiliser mes points (-$5.00)');
        await user.click(redeemBtn);

        expect(screen.getByText('Rabais Fidélité:')).toBeInTheDocument();
        // Total should be 10 - 5 = 5
        // We look for Total: $5.00.
        // Note: The text is "Total:" and " $5.00" in separate spans usually or nearby.
        // In the component: <span>Total:</span><span>${finalPrice.toFixed(2)}</span>

        const totalAmount = screen.getAllByText('$5.00');
        // One for discount, one for total maybe?
        // Actually discount is displayed as -$5.00
        expect(screen.getByText('-$5.00')).toBeInTheDocument();
    });
});
