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

/** How often the poll checks elapsed idle time. */
const TICK_MS = 5000;

/** Events that count as "user is still here". */
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;

/**
 * Auto-logout on inactivity.
 *
 * Mount once at the top of the tree (App.tsx) inside the providers. No-op while
 * logged out.
 *
 * Design: instead of a timer that gets reset on every mouse move (churny) and
 * an effect that depends on `toast`/`navigate` (whose identities change when a
 * toast is shown — which previously cleared the logout timer the instant the
 * warning appeared, so logout never fired), we track a single `lastActivity`
 * timestamp and a single polling interval. Activity events just stamp the
 * timestamp. The poll compares elapsed time against the threshold. Because the
 * effect depends only on [currentUser, role], showing the warning toast can't
 * disturb it — callbacks are read from refs kept current by a separate effect.
 */
export const useIdleLogout = (): void => {
    const { currentUser, logout } = useAuth();
    const { userProfile } = useUser();
    const toast = useToast();
    const navigate = useNavigate();

    // Latest callbacks, read from refs so the timer effect never depends on
    // their (unstable) identities.
    const logoutRef = useRef(logout);
    const toastRef = useRef(toast);
    const navigateRef = useRef(navigate);
    useEffect(() => {
        logoutRef.current = logout;
        toastRef.current = toast;
        navigateRef.current = navigate;
    });

    // Initialised to 0 (not Date.now(), which is impure during render); the
    // effect below stamps the real start time when a session begins.
    const lastActivityRef = useRef<number>(0);
    const warnedRef = useRef(false);
    const loggingOutRef = useRef(false);

    const role = userProfile?.role ?? 'customer';

    useEffect(() => {
        if (!currentUser) return;

        const idleMs = IDLE_MINUTES_BY_ROLE[role] * 60 * 1000;

        // Reset state for this session.
        lastActivityRef.current = Date.now();
        warnedRef.current = false;
        loggingOutRef.current = false;

        const onActivity = () => {
            lastActivityRef.current = Date.now();
            // If we had warned but the user came back, clear the warning state
            // (the poll will re-warn later if they go idle again).
            warnedRef.current = false;
        };

        const tick = () => {
            if (loggingOutRef.current) return;
            const idleFor = Date.now() - lastActivityRef.current;

            if (!warnedRef.current && idleFor >= idleMs) {
                warnedRef.current = true;
                toastRef.current.info(
                    `Déconnexion automatique dans ${WARNING_SECONDS} secondes — bougez la souris pour rester connecté.`,
                );
            } else if (warnedRef.current && idleFor >= idleMs + WARNING_SECONDS * 1000) {
                loggingOutRef.current = true;
                void (async () => {
                    try {
                        await logoutRef.current();
                        toastRef.current.info('Vous avez été déconnecté pour inactivité.');
                        navigateRef.current('/login');
                    } catch (err) {
                        console.error('Idle logout failed:', err);
                        loggingOutRef.current = false;
                    }
                })();
            }
        };

        const intervalId = window.setInterval(tick, TICK_MS);
        for (const evt of ACTIVITY_EVENTS) {
            window.addEventListener(evt, onActivity, { passive: true });
        }

        return () => {
            window.clearInterval(intervalId);
            for (const evt of ACTIVITY_EVENTS) {
                window.removeEventListener(evt, onActivity);
            }
        };
    }, [currentUser, role]);
};
