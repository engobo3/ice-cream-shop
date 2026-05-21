import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';

/**
 * Configurable per-role idle thresholds, in minutes.
 *
 * Customers time out faster than logged-in staff because a cashier may step
 * away mid-shift and we don't want to log them out of the POS every time
 * they fix the freezer. After the idle threshold, a warning toast is shown;
 * if no activity arrives within `WARNING_SECONDS`, the session is killed.
 */
const IDLE_MINUTES_BY_ROLE = {
    customer: 30,
    employee: 60,
    manager: 60,
    admin: 60,
} as const;

const WARNING_SECONDS = 60;

/** Events that count as "user is still here". */
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;

/**
 * Auto-logout on inactivity.
 *
 * Mount once at the top of the tree (App.tsx) inside the providers. The hook
 * is a no-op while logged out. When mounted with an authenticated user, it
 * starts a timer; any activity event resets it. When the timer fires, a
 * toast warns the user and a second timer waits `WARNING_SECONDS` before
 * calling `logout()` and redirecting to `/login`.
 *
 * Trade-off: we don't sync the timer across tabs. If the user has two tabs
 * open and one is idle while the other isn't, only the idle one warns. That
 * matches Amazon's behavior closely enough — the warning toast doesn't
 * actually log out until the warning window also elapses without input.
 */
export const useIdleLogout = (): void => {
    const { currentUser, logout } = useAuth();
    const { userProfile } = useUser();
    const toast = useToast();
    const navigate = useNavigate();

    // We keep these in refs (not state) so re-creating handlers on every render
    // doesn't reset the timers — the listeners stay attached for the whole
    // session and we tear them down only on unmount or sign-out.
    const idleTimerRef = useRef<number | null>(null);
    const warningTimerRef = useRef<number | null>(null);

    useEffect(() => {
        // Not signed in → nothing to do; ensure no orphan timers.
        if (!currentUser) {
            if (idleTimerRef.current !== null) {
                window.clearTimeout(idleTimerRef.current);
                idleTimerRef.current = null;
            }
            if (warningTimerRef.current !== null) {
                window.clearTimeout(warningTimerRef.current);
                warningTimerRef.current = null;
            }
            return;
        }

        const role = userProfile?.role ?? 'customer';
        const idleMs = IDLE_MINUTES_BY_ROLE[role] * 60 * 1000;

        const doLogout = async () => {
            try {
                await logout();
                toast.info('Vous avez été déconnecté pour inactivité.');
                navigate('/login');
            } catch (err) {
                console.error('Idle logout failed:', err);
            }
        };

        const onIdle = () => {
            // Warn the user, then schedule the real logout.
            toast.info(`Déconnexion automatique dans ${WARNING_SECONDS} secondes — bougez la souris pour rester connecté.`);
            warningTimerRef.current = window.setTimeout(() => {
                void doLogout();
            }, WARNING_SECONDS * 1000);
        };

        const resetTimers = () => {
            if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
            if (warningTimerRef.current !== null) {
                window.clearTimeout(warningTimerRef.current);
                warningTimerRef.current = null;
            }
            idleTimerRef.current = window.setTimeout(onIdle, idleMs);
        };

        // Initial schedule + attach activity listeners.
        resetTimers();
        for (const evt of ACTIVITY_EVENTS) {
            window.addEventListener(evt, resetTimers, { passive: true });
        }

        return () => {
            for (const evt of ACTIVITY_EVENTS) {
                window.removeEventListener(evt, resetTimers);
            }
            if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
            if (warningTimerRef.current !== null) window.clearTimeout(warningTimerRef.current);
            idleTimerRef.current = null;
            warningTimerRef.current = null;
        };
    }, [currentUser, userProfile?.role, logout, toast, navigate]);
};
