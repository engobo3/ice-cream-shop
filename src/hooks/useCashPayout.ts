import { useCallback, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ShiftService } from '../services/ShiftService';

export const useCashPayout = () => {
    const { currentUser } = useAuth();
    const toast = useToast();

    const [open, setOpen] = useState(false);
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const openModal = useCallback(() => setOpen(true), []);
    const closeModal = useCallback(() => {
        setOpen(false);
        setAmount('');
        setReason('');
    }, []);

    const handleSubmit = useCallback(async () => {
        if (!amount || !reason) return;
        const value = parseFloat(amount);
        if (isNaN(value) || value <= 0) {
            toast.error('Montant invalide');
            return;
        }

        setSubmitting(true);
        try {
            const result = await ShiftService.recordPayout({
                amount: value,
                reason,
                userId: currentUser?.uid || 'staff',
            });
            if (result.success) {
                toast.success(`Avance de $${value.toFixed(2)} enregistrée.`);
                closeModal();
            } else {
                toast.error(result.error ?? 'Erreur lors de l\'enregistrement de l\'avance');
            }
        } finally {
            setSubmitting(false);
        }
    }, [amount, reason, currentUser, toast, closeModal]);

    return {
        open,
        amount,
        reason,
        submitting,
        setAmount,
        setReason,
        openModal,
        closeModal,
        handleSubmit,
    };
};
