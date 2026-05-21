import React from 'react';
import { useToast } from '../context/ToastContext';
import type { ToastKind } from '../context/ToastContext';

const COLORS: Record<ToastKind, { bg: string; fg: string }> = {
    success: { bg: '#28a745', fg: '#ffffff' },
    error: { bg: '#dc3545', fg: '#ffffff' },
    info: { bg: '#0d6efd', fg: '#ffffff' },
};

const ICONS: Record<ToastKind, string> = {
    success: '✓',
    error: '✕',
    info: 'ℹ',
};

const Toaster: React.FC = () => {
    const { toasts, dismiss } = useToast();

    if (toasts.length === 0) return null;

    return (
        <div
            aria-live="polite"
            style={{
                position: 'fixed',
                bottom: '1rem',
                right: '1rem',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                maxWidth: 'min(420px, calc(100vw - 2rem))',
            }}
        >
            {toasts.map(t => {
                const c = COLORS[t.kind];
                return (
                    <div
                        key={t.id}
                        role="status"
                        onClick={() => dismiss(t.id)}
                        style={{
                            backgroundColor: c.bg,
                            color: c.fg,
                            padding: '0.75rem 1rem',
                            borderRadius: '8px',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                            lineHeight: 1.4,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                        }}
                    >
                        <span style={{ fontWeight: 'bold' }}>{ICONS[t.kind]}</span>
                        <span style={{ flex: 1 }}>{t.message}</span>
                    </div>
                );
            })}
        </div>
    );
};

export default Toaster;
