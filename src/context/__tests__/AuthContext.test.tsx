import { vi } from 'vitest';

import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from '../AuthContext';
import {
    mockOnAuthStateChanged,
    mockCreateUserWithEmailAndPassword,
    mockSignInWithEmailAndPassword,
    mockSignOut,
} from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

// Test component that exposes auth context
function TestConsumer() {
    const { currentUser, loading } = useAuth();
    return (
        <div>
            <span data-testid="loading">{String(loading)}</span>
            <span data-testid="user">{currentUser ? currentUser.email : 'null'}</span>
        </div>
    );
}

describe('AuthContext', () => {
    it('provides null currentUser initially when no user is signed in', async () => {
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: null) => void) => {
            cb(null);
            return vi.fn();
        });

        await act(async () => {
            render(<AuthProvider><TestConsumer /></AuthProvider>);
        });

        expect(screen.getByTestId('user').textContent).toBe('null');
    });

    it('sets loading to false after auth state resolves', async () => {
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: null) => void) => {
            cb(null);
            return vi.fn();
        });

        await act(async () => {
            render(<AuthProvider><TestConsumer /></AuthProvider>);
        });

        expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    it('updates currentUser when onAuthStateChanged fires with user', async () => {
        const mockUser = { email: 'test@test.com', uid: 'uid-1' };
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: typeof mockUser) => void) => {
            cb(mockUser);
            return vi.fn();
        });

        await act(async () => {
            render(<AuthProvider><TestConsumer /></AuthProvider>);
        });

        expect(screen.getByTestId('user').textContent).toBe('test@test.com');
    });

    it('signup calls createUserWithEmailAndPassword', async () => {
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: null) => void) => {
            cb(null);
            return vi.fn();
        });
        mockCreateUserWithEmailAndPassword.mockResolvedValueOnce({ user: { uid: '1' } });

        let authHook: ReturnType<typeof useAuth>;
        function Grabber() {
            authHook = useAuth();
            return null;
        }

        await act(async () => {
            render(<AuthProvider><Grabber /></AuthProvider>);
        });

        await act(async () => {
            await authHook!.signup('a@b.com', 'pass123');
        });

        expect(mockCreateUserWithEmailAndPassword).toHaveBeenCalledWith(expect.anything(), 'a@b.com', 'pass123');
    });

    it('login calls signInWithEmailAndPassword', async () => {
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: null) => void) => {
            cb(null);
            return vi.fn();
        });
        mockSignInWithEmailAndPassword.mockResolvedValueOnce({});

        let authHook: ReturnType<typeof useAuth>;
        function Grabber() {
            authHook = useAuth();
            return null;
        }

        await act(async () => {
            render(<AuthProvider><Grabber /></AuthProvider>);
        });

        await act(async () => {
            await authHook!.login('a@b.com', 'pass123');
        });

        expect(mockSignInWithEmailAndPassword).toHaveBeenCalledWith(expect.anything(), 'a@b.com', 'pass123');
    });

    it('logout calls signOut', async () => {
        mockOnAuthStateChanged.mockImplementation((_auth: unknown, cb: (user: null) => void) => {
            cb(null);
            return vi.fn();
        });
        mockSignOut.mockResolvedValueOnce(undefined);

        let authHook: ReturnType<typeof useAuth>;
        function Grabber() {
            authHook = useAuth();
            return null;
        }

        await act(async () => {
            render(<AuthProvider><Grabber /></AuthProvider>);
        });

        await act(async () => {
            await authHook!.logout();
        });

        expect(mockSignOut).toHaveBeenCalledOnce();
    });

    it('throws if useAuth is used outside AuthProvider', () => {
        function Bad() {
            useAuth();
            return null;
        }
        expect(() => render(<Bad />)).toThrow('useAuth must be used within AuthProvider');
    });
});
