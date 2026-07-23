import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CartItem {
    id: string; // Unique ID (e.g. flavorId + type)
    flavorId: string;
    name: string;
    price: number; // Price in CENTS
    type: 'cornet' | 'pot' | 'sachet';
    quantity: number;
    image: string;
}

interface CartContextType {
    items: CartItem[];
    addToCart: (item: Omit<CartItem, 'id'>) => void;
    removeFromCart: (id: string) => void;
    updateQuantity: (id: string, delta: number) => void;
    clearCart: () => void;
    totalItems: number;
    totalPrice: number; // Total in CENTS
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error('useCart must be used within a CartProvider');
    }
    return context;
};

/**
 * Read the persisted cart, tolerating corruption. A malformed `cart` entry
 * (truncated write, manual tampering, a schema change) would otherwise make
 * `JSON.parse` throw during the initial render and crash the whole app on
 * every load — permanently, because the bad value stays in localStorage.
 */
const loadCart = (): CartItem[] => {
    try {
        const saved = localStorage.getItem('cart');
        if (!saved) return [];
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return [];
        // Keep only well-shaped items so a partial/old record can't poison state.
        return parsed.filter((i): i is CartItem =>
            i && typeof i.id === 'string' && typeof i.price === 'number' && typeof i.quantity === 'number',
        );
    } catch {
        return [];
    }
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [items, setItems] = useState<CartItem[]>(loadCart);

    useEffect(() => {
        localStorage.setItem('cart', JSON.stringify(items));
    }, [items]);

    const addToCart = (newItem: Omit<CartItem, 'id'>) => {
        setItems(prev => {
            const id = `${newItem.flavorId}-${newItem.type}`;
            const existing = prev.find(item => item.id === id);
            if (existing) {
                return prev.map(item =>
                    item.id === id
                        ? { ...item, quantity: item.quantity + newItem.quantity }
                        : item
                );
            }
            return [...prev, { ...newItem, id }];
        });
    };

    const removeFromCart = (id: string) => {
        setItems(prev => prev.filter(item => item.id !== id));
    };

    const updateQuantity = (id: string, delta: number) => {
        setItems(prev => prev.map(item => {
            if (item.id === id) {
                const newQuantity = Math.max(1, item.quantity + delta);
                return { ...item, quantity: newQuantity };
            }
            return item;
        }));
    };

    const clearCart = () => setItems([]);

    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

    const totalPrice = items.reduce((sum, item) => {
        return sum + (item.price * item.quantity);
    }, 0);

    return (
        <CartContext.Provider value={{ items, addToCart, removeFromCart, updateQuantity, clearCart, totalItems, totalPrice }}>
            {children}
        </CartContext.Provider>
    );
};
