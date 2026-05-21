import React, { createContext, useCallback, useContext, useState } from 'react';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
    id: number;
    kind: ToastKind;
    message: string;
}

interface ToastContextType {
    toasts: Toast[];
    show: (kind: ToastKind, message: string, durationMs?: number) => void;
    success: (message: string) => void;
    error: (message: string) => void;
    info: (message: string) => void;
    dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast must be used inside ToastProvider');
    return ctx;
};

let nextId = 0;
const DEFAULT_DURATION_MS = 4000;
const ERROR_DURATION_MS = 6000;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const dismiss = useCallback((id: number) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    const show = useCallback((kind: ToastKind, message: string, durationMs: number = DEFAULT_DURATION_MS) => {
        const id = ++nextId;
        setToasts(prev => [...prev, { id, kind, message }]);
        if (durationMs > 0) {
            window.setTimeout(() => {
                setToasts(prev => prev.filter(t => t.id !== id));
            }, durationMs);
        }
    }, []);

    const success = useCallback((m: string) => show('success', m), [show]);
    const error = useCallback((m: string) => show('error', m, ERROR_DURATION_MS), [show]);
    const info = useCallback((m: string) => show('info', m), [show]);

    return (
        <ToastContext.Provider value={{ toasts, show, success, error, info, dismiss }}>
            {children}
        </ToastContext.Provider>
    );
};
