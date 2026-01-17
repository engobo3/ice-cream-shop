import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Menu from '../Menu';
import * as SaleContext from '../../context/SaleContext';
import { getDocs } from 'firebase/firestore';

// Mock dependencies
vi.mock('../../firebase', () => ({
    db: {},
}));

vi.mock('firebase/firestore', () => ({
    collection: vi.fn(),
    getDocs: vi.fn(),
}));

vi.mock('../../components/FlavorCard', () => ({
    default: ({ flavor, onOrder }: any) => (
        <div data-testid="flavor-card">
            <h3>{flavor.name}</h3>
            <p>{flavor.price}</p>
            <button onClick={onOrder}>Add</button>
        </div>
    )
}));

vi.mock('../../components/OrderModal', () => ({
    default: ({ flavor, onClose }: any) => (
        <div data-testid="order-modal">
            <h2>Ordering {flavor.name}</h2>
            <button onClick={onClose}>Close</button>
        </div>
    )
}));

vi.mock('../../context/SaleContext', () => ({
    useSale: vi.fn(),
    SaleProvider: ({ children }: any) => <div>{children}</div>
}));

describe('Menu', () => {
    beforeEach(() => {
        // Reset mocks
        vi.clearAllMocks();

        // Default Sale Context
        (SaleContext.useSale as any).mockReturnValue({
            sale: null,
            getDiscountedPrice: (price: string) => parseFloat(price.replace('$', '')),
            toggleSale: vi.fn(),
        });

        // Default Firestore Mock (Empty to trigger fallback or empty list)
        // But the component uses fallback mock data if DB empty or error.
        // Let's mock a successful DB response first.
        (getDocs as any).mockResolvedValue({
            empty: false,
            docs: [
                { id: '101', data: () => ({ name: 'Test Flavor 1', price: '$10.00', description: 'Desc 1', image: 'img1.jpg', popular: false }) },
                { id: '102', data: () => ({ name: 'Test Flavor 2', price: '$12.00', description: 'Desc 2', image: 'img2.jpg', popular: true }) },
            ]
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders heading', async () => {
        render(<Menu />);
        expect(screen.getByText(/Nos Saveurs/i)).toBeInTheDocument();
        // Wait for flavors to load
        await waitFor(() => {
             expect(screen.getByText('Test Flavor 1')).toBeInTheDocument();
        });
    });

    it('renders flavors from Firestore', async () => {
        render(<Menu />);

        await waitFor(() => {
            expect(screen.getByText('Test Flavor 1')).toBeInTheDocument();
            expect(screen.getByText('Test Flavor 2')).toBeInTheDocument();
        });

        const cards = screen.getAllByTestId('flavor-card');
        expect(cards).toHaveLength(2);
    });

    it('uses fallback mock data if Firestore fails', async () => {
        // Mock error
        const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        (getDocs as any).mockRejectedValue(new Error('Firestore error'));

        render(<Menu />);

        // Should render fallback data (defined in Menu.tsx)
        // One of the fallback items is "Vanille Classique"
        await waitFor(() => {
            expect(screen.getByText('Vanille Classique')).toBeInTheDocument();
        });

        consoleSpy.mockRestore();
    });

    it('displays sale banner when sale is active', async () => {
        (SaleContext.useSale as any).mockReturnValue({
            sale: { isActive: true, discountPercentage: 20, message: 'Flash Sale' },
            getDiscountedPrice: (price: string) => {
                 const num = parseFloat(price.replace('$', ''));
                 return num * 0.8;
            },
            toggleSale: vi.fn(),
        });

        render(<Menu />);

        await waitFor(() => {
             expect(screen.getByText(/Flash Sale - 20% de rabais/i)).toBeInTheDocument();
        });
    });

    it('opens order modal when flavor selected', async () => {
        const user = userEvent.setup();
        render(<Menu />);

        await waitFor(() => {
            expect(screen.getByText('Test Flavor 1')).toBeInTheDocument();
        });

        // Click Add on first card
        const addButtons = screen.getAllByText('Add');
        await user.click(addButtons[0]);

        expect(screen.getByTestId('order-modal')).toBeInTheDocument();
        expect(screen.getByText('Ordering Test Flavor 1')).toBeInTheDocument();
    });

    it('closes order modal', async () => {
        const user = userEvent.setup();
        render(<Menu />);

        await waitFor(() => {
            expect(screen.getByText('Test Flavor 1')).toBeInTheDocument();
        });

        const addButtons = screen.getAllByText('Add');
        await user.click(addButtons[0]);

        const closeButton = screen.getByText('Close');
        await user.click(closeButton);

        expect(screen.queryByTestId('order-modal')).not.toBeInTheDocument();
    });
});
