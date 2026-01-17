import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../Hero';
import { describe, it, expect } from 'vitest';

describe('Hero', () => {
    it('renders heading and text', () => {
        render(
            <MemoryRouter>
                <Hero />
            </MemoryRouter>
        );
        expect(screen.getByText('Gelato & Sorbet Authentiques')).toBeInTheDocument();
        expect(screen.getByText(/La vie est courte/i)).toBeInTheDocument();
        expect(screen.getByText('Mangez le dessert en premier.')).toBeInTheDocument();
        expect(screen.getByText(/Fabriqué quotidiennement avec du lait biologique/i)).toBeInTheDocument();
    });

    it('renders call to action buttons with correct links', () => {
        render(
            <MemoryRouter>
                <Hero />
            </MemoryRouter>
        );

        const menuLink = screen.getByRole('link', { name: /Voir le Menu/i });
        expect(menuLink).toBeInTheDocument();
        expect(menuLink).toHaveAttribute('href', '/menu');

        const aboutLink = screen.getByRole('link', { name: /Notre Histoire/i });
        expect(aboutLink).toBeInTheDocument();
        expect(aboutLink).toHaveAttribute('href', '/about');
    });

    it('renders hero image', () => {
        render(
            <MemoryRouter>
                <Hero />
            </MemoryRouter>
        );

        const img = screen.getByRole('img', { name: /Ice cream cones/i });
        expect(img).toBeInTheDocument();
        expect(img).toHaveAttribute('src');
    });
});
