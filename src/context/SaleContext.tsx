import React, { createContext, useContext, useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';

interface SaleConfig {
    isActive: boolean;
    discountPercentage: number; // e.g., 20 for 20%
    message: string; // e.g., "Happy Hour!"
}

interface SaleContextType {
    sale: SaleConfig | null;
    getDiscountedPrice: (originalPrice: string) => number;
    toggleSale: (isActive: boolean, percentage?: number, message?: string) => Promise<void>;
}

const SaleContext = createContext<SaleContextType | undefined>(undefined);

export const useSale = () => {
    const context = useContext(SaleContext);
    if (!context) throw new Error('useSale must be used within SaleProvider');
    return context;
};

export const SaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [sale, setSale] = useState<SaleConfig | null>(null);

    useEffect(() => {
        const saleRef = doc(db, 'config', 'sales');
        const unsubscribe = onSnapshot(saleRef, (docSnap) => {
            if (docSnap.exists()) {
                setSale(docSnap.data() as SaleConfig);
            } else {
                // Initialize if missing
                const initial: SaleConfig = { isActive: false, discountPercentage: 10, message: "Promo Spéciale" };
                setDoc(saleRef, initial);
                setSale(initial);
            }
        });
        return unsubscribe;
    }, []);

    const getDiscountedPrice = (originalPrice: string): number => {
        const numPrice = parseFloat(originalPrice.replace('$', ''));
        if (sale?.isActive) {
            return parseFloat((numPrice * (1 - sale.discountPercentage / 100)).toFixed(2));
        }
        return numPrice;
    };

    const toggleSale = async (isActive: boolean, percentage?: number, message?: string) => {
        const saleRef = doc(db, 'config', 'sales');
        await updateDoc(saleRef, {
            isActive,
            ...(percentage && { discountPercentage: percentage }),
            ...(message && { message })
        });
    };

    return (
        <SaleContext.Provider value={{ sale, getDiscountedPrice, toggleSale }}>
            {children}
        </SaleContext.Provider>
    );
};
