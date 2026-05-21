import { useIdleLogout } from '../hooks/useIdleLogout';

/**
 * Mounting wrapper for the `useIdleLogout` hook.
 *
 * The hook depends on `useNavigate` (from react-router) and on the
 * AuthContext + UserContext + ToastContext, so it has to live below all of
 * those providers and below `<Router>`. Putting it in a leaf component keeps
 * App.tsx readable instead of having a side-effect call inline in the JSX.
 */
const IdleLogoutSentinel: React.FC = () => {
    useIdleLogout();
    return null;
};

export default IdleLogoutSentinel;
