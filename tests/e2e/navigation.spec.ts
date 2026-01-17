import { test, expect } from '@playwright/test';

test.describe('Navigation Flow', () => {
    test('User can navigate from Home to Menu', async ({ page }) => {
        await page.goto('/');

        // Check Hero content
        await expect(page.locator('text=Gelato & Sorbet Authentiques')).toBeVisible();

        // Click Menu button
        await page.click('text=Voir le Menu');

        await expect(page).toHaveURL('/menu');
        await expect(page.locator('h1:has-text("Nos Saveurs")')).toBeVisible();
    });

    test('User can navigate from Home to About', async ({ page }) => {
        await page.goto('/');

        // Click About button (Notre Histoire)
        await page.click('text=Notre Histoire');

        await expect(page).toHaveURL('/about');
        // Assuming About page has some content, let's check for title if we knew it.
        // Or check URL is enough for now.
    });

    test('User can navigate using Navbar', async ({ page }) => {
        await page.goto('/');

        // Click Menu in Navbar
        await page.click('nav >> text=Menu');
        await expect(page).toHaveURL('/menu');

        // Click Accueil in Navbar
        await page.click('nav >> text=Accueil');
        await expect(page).toHaveURL('/'); // or /home depending on routing
    });
});
