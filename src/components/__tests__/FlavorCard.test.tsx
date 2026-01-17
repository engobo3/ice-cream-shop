import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FlavorCard from '../FlavorCard';
import { describe, it, expect, afterEach, vi } from 'vitest';

describe('FlavorCard', () => {
    afterEach(() => {
        cleanup();
    });

    const mockFlavor = {
        id: 'f1',
        name: 'Vanilla Dream',
        description: 'Classic vanilla bean',
        price: '$5.00',
        image: 'vanilla.jpg',
        popular: false
    };

    it('renders with individual props', () => {
        render(
            <FlavorCard
                name="Chocolate"
                description="Rich cocoa"
                price="$6.00"
                image="choco.jpg"
            />
        );
        expect(screen.getByText('Chocolate')).toBeInTheDocument();
        expect(screen.getByText('Rich cocoa')).toBeInTheDocument();
        expect(screen.getByText('$6.00')).toBeInTheDocument();
        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('src', 'choco.jpg');
        expect(img).toHaveAttribute('alt', 'Chocolate');
    });

    it('renders with flavor object', () => {
        render(<FlavorCard flavor={mockFlavor} />);
        expect(screen.getByText('Vanilla Dream')).toBeInTheDocument();
        expect(screen.getByText('Classic vanilla bean')).toBeInTheDocument();
        expect(screen.getByText('$5.00')).toBeInTheDocument();
    });

    it('displays popular badge when popular prop is true', () => {
        render(<FlavorCard flavor={{ ...mockFlavor, popular: true }} />);
        expect(screen.getByText('POPULAIRE')).toBeInTheDocument();
    });

    it('does not display popular badge when popular prop is false', () => {
        render(<FlavorCard flavor={{ ...mockFlavor, popular: false }} />);
        expect(screen.queryByText('POPULAIRE')).not.toBeInTheDocument();
    });

    it('calls onOrder when "Ajouter au panier" is clicked', async () => {
        const handleOrder = vi.fn();
        const user = userEvent.setup();
        render(<FlavorCard flavor={mockFlavor} onOrder={handleOrder} />);

        await user.click(screen.getByText('Ajouter au panier'));
        expect(handleOrder).toHaveBeenCalledTimes(1);
    });

    it('displays sale price correctly', () => {
        render(
            <FlavorCard
                name="Sale Item"
                displayPrice={4.00}
                originalPrice={5.00}
                isSale={true}
                image="sale.jpg"
            />
        );
        expect(screen.getByText('$5.00')).toHaveStyle('text-decoration: line-through');
        expect(screen.getByText('$4.00')).toHaveStyle({ color: 'rgb(255, 0, 0)' });
    });
});
