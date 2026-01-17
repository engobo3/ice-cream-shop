import React from 'react';
import { render, screen, cleanup, act, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OrderModal from '../OrderModal';
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import * as CartContext from '../../context/CartContext';

const mockUseCart = vi.spyOn(CartContext, 'useCart');

describe('OrderModal', () => {
    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
        vi.useRealTimers();
    });

    const mockAddToCart = vi.fn();

    beforeEach(() => {
        mockUseCart.mockReturnValue({
            totalItems: 0,
            items: [],
            addToCart: mockAddToCart,
            removeFromCart: vi.fn(),
            updateQuantity: vi.fn(),
            clearCart: vi.fn(),
            totalPrice: 0
        });
    });

    const mockFlavor = {
        id: 'f1',
        name: 'Vanilla Dream',
        price: '$5.00',
        image: 'vanilla.jpg'
    };

    it('renders nothing if flavor is null', () => {
        const { container } = render(<OrderModal flavor={null} onClose={vi.fn()} />);
        expect(container.firstChild).toBeNull();
    });

    it('renders modal with flavor details', () => {
        render(<OrderModal flavor={mockFlavor} onClose={vi.fn()} />);
        expect(screen.getByText('Vanilla Dream')).toBeInTheDocument();
        expect(screen.getByText('Choisissez votre format.')).toBeInTheDocument();
    });

    it('adds item to cart with default values', async () => {
        const user = userEvent.setup();
        render(<OrderModal flavor={mockFlavor} onClose={vi.fn()} />);

        await user.click(screen.getByText('Ajouter au Panier'));

        expect(mockAddToCart).toHaveBeenCalledWith({
            flavorId: 'f1',
            name: 'Vanilla Dream',
            price: '$5.00',
            type: 'cornet',
            quantity: 1,
            image: 'vanilla.jpg'
        });

        expect(await screen.findByText('Ajouté au panier!')).toBeInTheDocument();
    });

    it('allows changing quantity and type', async () => {
        const user = userEvent.setup();
        render(<OrderModal flavor={mockFlavor} onClose={vi.fn()} />);

        // Switch to Pot
        await user.click(screen.getByText(/Pot/i));

        // Increase quantity to 2
        await user.click(screen.getByText('+'));

        await user.click(screen.getByText('Ajouter au Panier'));

        expect(mockAddToCart).toHaveBeenCalledWith({
            flavorId: 'f1',
            name: 'Vanilla Dream',
            price: '$5.00',
            type: 'pot',
            quantity: 2,
            image: 'vanilla.jpg'
        });
    });

    it('closes modal after success', () => {
        vi.useFakeTimers();
        const onCloseMock = vi.fn();

        render(<OrderModal flavor={mockFlavor} onClose={onCloseMock} />);

        fireEvent.click(screen.getByText('Ajouter au Panier'));

        expect(screen.getByText('Ajouté au panier!')).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(1500);
        });

        expect(onCloseMock).toHaveBeenCalled();
    });

    it('closes modal when close button is clicked', async () => {
        const user = userEvent.setup();
        const onCloseMock = vi.fn();

        render(<OrderModal flavor={mockFlavor} onClose={onCloseMock} />);

        await user.click(screen.getByText('×'));

        expect(onCloseMock).toHaveBeenCalled();
    });
});
