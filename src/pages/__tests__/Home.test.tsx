import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from '../Home';
import { describe, it, expect, vi } from 'vitest';

// Mock dependencies
vi.mock('../../components/Hero', () => ({
    default: () => <div data-testid="hero-component">Hero Component</div>
}));

vi.mock('../../components/FlavorCard', () => ({
    default: ({ name, price }: any) => (
        <div data-testid="flavor-card">
            <h3>{name}</h3>
            <p>{price}</p>
        </div>
    )
}));

describe('Home', () => {
    it('renders Hero component', () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>
        );
        expect(screen.getByTestId('hero-component')).toBeInTheDocument();
    });

    it('renders "Nos Favoris" section', () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>
        );
        expect(screen.getByText('Nos Favoris')).toBeInTheDocument();
        expect(screen.getByText('Saveurs Tendances')).toBeInTheDocument();
    });

    it('renders featured flavors', () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>
        );
        // Expect at least two flavor cards based on FEATURED_FLAVORS in Home.tsx
        const flavorCards = screen.getAllByTestId('flavor-card');
        expect(flavorCards.length).toBeGreaterThanOrEqual(2);

        expect(screen.getByText('Vanille Classique')).toBeInTheDocument();
        expect(screen.getByText('Chocolat Noir')).toBeInTheDocument();
    });

    it('renders "Voir Toutes les Saveurs" button', () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>
        );
        expect(screen.getByRole('button', { name: /Voir Toutes les Saveurs/i })).toBeInTheDocument();
    });
});
