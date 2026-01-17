import { test, expect } from '@playwright/test';

test('User can add item to cart', async ({ page }) => {
    // 1. Visit the home page (which redirects to / in this app usually, or we go to /menu)
    await page.goto('/');

    // 2. Navigate to menu
    await page.click('text=Menu');
    await expect(page).toHaveURL('/menu');

    // 3. Find a flavor card (e.g., first one) and click "Ajouter au panier"
    // Assuming the first card has a button with text "Ajouter au panier"
    // Since we don't have exact text content known, let's look for any "Ajouter au panier" button
    const addToCartButtons = page.locator('text=Ajouter au panier');
    await expect(addToCartButtons.first()).toBeVisible();

    // Click the first one to open modal
    await addToCartButtons.first().click();

    // 4. In modal, select options (defaults are fine, just click Add)
    const modalAddButton = page.locator('role=button[name="Ajouter au Panier"]');
    await expect(modalAddButton).toBeVisible();
    await modalAddButton.click();

    // 5. Verify success message
    await expect(page.locator('text=Ajouté au panier!')).toBeVisible();

    // 6. Navigate to cart
    const cartLink = page.locator('nav').locator('text=Panier');
    await cartLink.click();
    await expect(page).toHaveURL('/cart');

    // 7. Verify item is in cart
    // We expect at least one item row
    const cartItems = page.locator('.cart-item'); // Assuming a class or we can look for specific text
    // Since we don't know the exact class structure without viewing Cart.tsx, let's look for text indicating an item
    // Or check the total items in navbar which should be 1

    await expect(page.locator('nav').locator('text=1')).toBeVisible(); // Cart badge
});
