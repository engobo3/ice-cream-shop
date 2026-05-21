import { useEffect } from 'react';
import { useToast } from '../context/ToastContext';

/**
 * React's ErrorBoundary only catches errors thrown during render or lifecycle.
 * A rejected Promise from an event handler (e.g., `onClick={async () => ...}`
 * with a missing `try/catch`) bubbles to `window.unhandledrejection` and would
 * otherwise be silently logged. This component surfaces those errors as a
 * toast so the user sees something instead of staring at a frozen UI.
 *
 * Default browser logging is preserved (we do not call `event.preventDefault()`)
 * so the rejection still appears in DevTools for engineers.
 */
const AsyncErrorListener: React.FC = () => {
    const toast = useToast();

    useEffect(() => {
        const handler = (event: PromiseRejectionEvent) => {
            const reason = event.reason;
            const message = reason instanceof Error
                ? reason.message
                : typeof reason === 'string'
                    ? reason
                    : 'Erreur inattendue';
            toast.error(message);
        };
        window.addEventListener('unhandledrejection', handler);
        return () => window.removeEventListener('unhandledrejection', handler);
    }, [toast]);

    return null;
};

export default AsyncErrorListener;
