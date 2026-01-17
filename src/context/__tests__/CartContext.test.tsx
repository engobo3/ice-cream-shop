import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CartProvider, useCart } from '../CartContext'; // Adjust path if needed
import { describe, it, expect, afterEach, vi } from 'vitest';

// Test component to consume the context
const TestComponent = () => {
    const { items, addToCart, removeFromCart, updateQuantity, clearCart, totalItems, totalPrice } = useCart();

    return (
        <div>
            <div data-testid="total-items">{totalItems}</div>
            <div data-testid="total-price">{totalPrice}</div>
            <button onClick={() => addToCart({ flavorId: 'f1', name: 'Vanilla', price: '$5.00', type: 'cornet', quantity: 1, image: 'img.png' })}>
                Add Vanilla
            </button>
            <button onClick={() => addToCart({ flavorId: 'f2', name: 'Chocolate', price: '$6.00', type: 'pot', quantity: 2, image: 'img2.png' })}>
                Add Chocolate
            </button>

            <button onClick={() => updateQuantity('f1-cornet', 1)}>Inc Vanilla</button>
            <button onClick={() => updateQuantity('f1-cornet', -1)}>Dec Vanilla</button>

            <button onClick={() => removeFromCart('f1-cornet')}>Remove Vanilla</button>
            <button onClick={() => clearCart()}>Clear Cart</button>

            <ul>
                {items.map(item => (
                    <li key={item.id} data-testid={`item-${item.id}`}>
                        {item.name} - {item.quantity} - {item.type}
                    </li>
                ))}
            </ul>
        </div>
    );
};

describe('CartContext', () => {
    afterEach(() => {
        cleanup();
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('provides initial state', () => {
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        expect(screen.getByTestId('total-items')).toHaveTextContent('0');
        expect(screen.getByTestId('total-price')).toHaveTextContent('0');
    });

    it('adds item to cart', async () => {
        const user = userEvent.setup();
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));

        expect(screen.getByTestId('total-items')).toHaveTextContent('1');
        expect(screen.getByTestId('total-price')).toHaveTextContent('5');
        expect(screen.getByTestId('item-f1-cornet')).toHaveTextContent('Vanilla - 1');
    });

    it('updates quantity for existing item', async () => {
        const user = userEvent.setup();
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));
        await user.click(screen.getByText('Add Vanilla')); // Add same item again

        expect(screen.getByTestId('total-items')).toHaveTextContent('2');
        expect(screen.getByTestId('total-price')).toHaveTextContent('10'); // 5 * 2
        expect(screen.getByTestId('item-f1-cornet')).toHaveTextContent('Vanilla - 2');
    });

    it('increments and decrements quantity', async () => {
        const user = userEvent.setup();
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));
        await user.click(screen.getByText('Inc Vanilla'));

        expect(screen.getByTestId('total-items')).toHaveTextContent('2');

        await user.click(screen.getByText('Dec Vanilla'));
        expect(screen.getByTestId('total-items')).toHaveTextContent('1');
    });

    it('removes item from cart', async () => {
        const user = userEvent.setup();
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));
        await user.click(screen.getByText('Remove Vanilla'));

        expect(screen.getByTestId('total-items')).toHaveTextContent('0');
        expect(screen.queryByTestId('item-f1-cornet')).not.toBeInTheDocument();
    });

    it('clears cart', async () => {
        const user = userEvent.setup();
        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));
        await user.click(screen.getByText('Add Chocolate')); // 2 items

        expect(screen.getByTestId('total-items')).toHaveTextContent('3'); // 1 vanilla + 2 chocolate

        await user.click(screen.getByText('Clear Cart'));

        expect(screen.getByTestId('total-items')).toHaveTextContent('0');
    });

    it('persists to localStorage', async () => {
        const user = userEvent.setup();
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );
        await user.click(screen.getByText('Add Vanilla'));

        expect(setItemSpy).toHaveBeenCalledWith('cart', expect.stringContaining('Vanilla'));
    });

    it('initializes from localStorage', () => {
        const savedCart = [{
            id: 'f1-cornet',
            flavorId: 'f1',
            name: 'Vanilla',
            price: '$5.00',
            type: 'cornet',
            quantity: 3,
            image: 'img.png'
        }];
        localStorage.setItem('cart', JSON.stringify(savedCart));

        render(
            <CartProvider>
                <TestComponent />
            </CartProvider>
        );

        expect(screen.getByTestId('total-items')).toHaveTextContent('3');
        expect(screen.getByTestId('item-f1-cornet')).toHaveTextContent('Vanilla - 3');
    });
});
