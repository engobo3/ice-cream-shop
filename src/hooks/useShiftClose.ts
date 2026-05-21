import { useCallback, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ShiftService } from '../services/ShiftService';

export const useShiftClose = () => {
    const { currentUser } = useAuth();
    const toast = useToast();

    const [open, setOpen] = useState(false);
    const [blindCashCount, setBlindCashCount] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const openModal = useCallback(() => setOpen(true), []);
    const closeModal = useCallback(() => {
        setOpen(false);
        setBlindCashCount('');
    }, []);

    const handleClose = useCallback(async () => {
        const declared = parseFloat(blindCashCount);
        if (isNaN(declared)) {
            toast.error('Montant invalide');
            return;
        }

        const userId = currentUser?.uid || 'staff';
        setSubmitting(true);
        try {
            const result = await ShiftService.closeShift({ declaredCash: declared });

            if (result.status === 'PENDING_CHANGE') {
                const ok = window.confirm(
                    `⚠️ MONNAIE NON RETOURNÉE!\n\n` +
                    `Argent pris: $${result.totalPayouts.toFixed(2)}\n` +
                    `Reçus: $${result.totalSpent.toFixed(2)}\n` +
                    `Déjà retourné: $${result.totalReturns.toFixed(2)}\n\n` +
                    `Manquant: $${result.pendingChange.toFixed(2)}\n\n` +
                    `Avez-vous remis $${result.pendingChange.toFixed(2)} dans la caisse?`
                );
                if (!ok) {
                    toast.error('Impossible de fermer la caisse tant que la monnaie n\'est pas retournée.');
                    return;
                }
                const ret = await ShiftService.recordReturn({
                    amount: result.pendingChange,
                    reason: 'Change from Market Run',
                    userId,
                });
                if (ret.success) {
                    toast.info('Retour enregistré. Cliquez à nouveau sur "Confirmer".');
                } else {
                    toast.error(ret.error ?? 'Erreur lors de l\'enregistrement du retour');
                }
                return;
            }

            if (result.status === 'MATCH') {
                toast.success(
                    `Caisse fermée. Tiroir: $${declared.toFixed(2)} (attendu $${result.expectedCash.toFixed(2)})`
                );
            } else {
                toast.error(
                    `Caisse fermée. Écart de $${result.variance.toFixed(2)} enregistré.`
                );
            }
            closeModal();
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Erreur lors de la fermeture';
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    }, [blindCashCount, currentUser, toast, closeModal]);

    return {
        open,
        blindCashCount,
        submitting,
        setBlindCashCount,
        openModal,
        closeModal,
        handleClose,
    };
};
