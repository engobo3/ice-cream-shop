import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { OrderService } from '../services/OrderService';

export type CheckoutStep =
    | 'cart'
    | 'amount_tendered'
    | 'choose_change_method'
    | 'mobile_money_change'
    | 'processing'
    | 'success';

const SUCCESS_DISPLAY_MS = 4000;
const USE_CLOUD_FN = import.meta.env.VITE_USE_CLOUD_ORDER_FN === 'true';

export const useCheckoutFlow = () => {
    const { items, totalPrice, clearCart } = useCart();
    const { currentUser } = useAuth();
    const toast = useToast();

    const [step, setStep] = useState<CheckoutStep>('cart');
    const [loading, setLoading] = useState(false);
    const [amountTendered, setAmountTendered] = useState('');
    const [changeDue, setChangeDue] = useState(0);
    const [mobileNumber, setMobileNumber] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [lastOrderNumber, setLastOrderNumber] = useState<number | null>(null);

    // Synchronous re-entrancy guard. `loading` state updates lag behind the
    // first click, so a fast double-tap can fire processPayment twice before
    // React re-renders the disabled button. A ref blocks the second call.
    const inFlightRef = useRef(false);

    // Holds the success→reset window.setTimeout id so we can cancel it on
    // unmount or when a new order starts during the 4-second success display.
    const successTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (successTimerRef.current !== null) {
                window.clearTimeout(successTimerRef.current);
                successTimerRef.current = null;
            }
        };
    }, []);

    const resetForm = useCallback(() => {
        setStep('cart');
        setAmountTendered('');
        setChangeDue(0);
        setMobileNumber('');
        setCustomerName('');
        setLastOrderNumber(null);
    }, []);

    const processPayment = useCallback(async (type: string) => {
        if (inFlightRef.current) return;
        inFlightRef.current = true;

        if (successTimerRef.current !== null) {
            window.clearTimeout(successTimerRef.current);
            successTimerRef.current = null;
        }

        setStep('processing');
        setLoading(true);

        try {
            const amountTenderedCents = amountTendered
                ? Math.round(parseFloat(amountTendered) * 100)
                : totalPrice;
            const changeGivenCents = Math.round(changeDue * 100);
            const paymentMethod = type.includes('mobile_money') ? 'mobile_money' : 'cash';
            const paymentDetails = {
                amountTendered: amountTenderedCents,
                changeGiven: changeGivenCents,
                provider: type.includes('mobile_money') ? 'Mobile Money' : undefined,
            };

            let orderNumber: number;

            if (USE_CLOUD_FN) {
                const res = await OrderService.createOrderViaFunction({
                    items,
                    paymentMethod,
                    paymentDetails,
                    customerName: customerName || undefined,
                    customerPhone: mobileNumber || undefined,
                });
                if (!res.success) throw new Error(res.error);
                orderNumber = res.orderNumber;
            } else {
                const orderNum = await OrderService.generateOrderNumber();
                const res = await OrderService.createOrder({
                    items,
                    totalPrice,
                    status: 'PAID',
                    paymentMethod,
                    paymentDetails,
                    source: 'pos',
                    userId: currentUser?.uid || 'staff',
                    discountAmount: 0,
                    customerName: customerName || undefined,
                    customerPhone: mobileNumber || undefined,
                    orderNumber: orderNum,
                });
                if (!res.success) throw new Error(res.error ?? 'Erreur inconnue');
                orderNumber = orderNum;
            }

            setLastOrderNumber(orderNumber);
            setLoading(false);
            setStep('success');

            successTimerRef.current = window.setTimeout(() => {
                successTimerRef.current = null;
                clearCart();
                resetForm();
            }, SUCCESS_DISPLAY_MS);
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Erreur lors de l\'enregistrement de la commande';
            toast.error(message);
            setLoading(false);
            setStep('cart');
        } finally {
            inFlightRef.current = false;
        }
    }, [amountTendered, changeDue, items, totalPrice, mobileNumber, customerName, currentUser, clearCart, resetForm, toast]);

    const startCheckout = useCallback((method: 'cash' | 'card') => {
        if (method === 'card') {
            void processPayment('card');
        } else {
            setStep('amount_tendered');
        }
    }, [processPayment]);

    const calculateChange = useCallback(() => {
        const tendered = parseFloat(amountTendered);
        const totalDollars = totalPrice / 100;

        if (isNaN(tendered) || tendered < totalDollars) {
            toast.error('Montant insuffisant');
            return;
        }
        const change = tendered - totalDollars;
        setChangeDue(change);

        if (change > 0) {
            setStep('choose_change_method');
        } else {
            void processPayment('cash');
        }
    }, [amountTendered, totalPrice, processPayment, toast]);

    const cancel = useCallback(() => {
        setStep('cart');
    }, []);

    return {
        step,
        loading,
        amountTendered,
        changeDue,
        mobileNumber,
        customerName,
        lastOrderNumber,
        setAmountTendered,
        setMobileNumber,
        setCustomerName,
        setStep,
        startCheckout,
        calculateChange,
        processPayment,
        cancel,
    };
};
