import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';

const Login: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const { login, signup } = useAuth();
    const navigate = useNavigate();

    const handleRedirect = async (uid: string) => {
        try {
            // Fetch user profile to get role
            // We need to import db and doc/getDoc
            const { doc, getDoc } = await import('firebase/firestore');
            const { db } = await import('../firebase');

            const userDoc = await getDoc(doc(db, 'users', uid));
            if (userDoc.exists()) {
                const userData = userDoc.data();
                const role = userData.role || 'customer';

                switch (role) {
                    case 'admin':
                        navigate('/admin');
                        break;
                    case 'manager':
                        navigate('/manager');
                        break;
                    case 'employee':
                        navigate('/employee');
                        break;
                    default:
                        navigate('/'); // Customer
                }
            } else {
                navigate('/');
            }
        } catch (error) {
            console.error("Error fetching user role:", error);
            navigate('/');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setError('');
            await login(email, password);
            // Get current user after login (it should be set in AuthContext but we can't access it immediately synchronously if context updates)
            // But login() waits for signInWithEmailAndPassword.
            // We can get the user from auth.currentUser or wait.
            const { auth } = await import('../firebase');
            if (auth.currentUser) {
                await handleRedirect(auth.currentUser.uid);
            } else {
                navigate('/');
            }
        } catch (err) {
            setError('Failed to log in');
            console.error(err);
        }
    };

    const handleDemoLogin = async () => {
        try {
            setError('');
            await login('demo@scoops.drc', 'password123');
            const { auth } = await import('../firebase');
            if (auth.currentUser) {
                await handleRedirect(auth.currentUser.uid);
            }
        } catch (err: any) {
            // If user not found, create it
            if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
                try {
                    await signup('demo@scoops.drc', 'password123');
                    // Create default profile for demo user? 
                    // Context handles it but maybe delayed.
                    navigate('/');
                } catch (signupErr) {
                    setError('Failed to create demo account');
                    console.error(signupErr);
                }
            } else {
                setError('Failed to log in as demo user');
                console.error(err);
            }
        }
    };

    return (
        <div className="container section-padding" style={{ maxWidth: '400px' }}>
            <h1 style={{ textAlign: 'center', marginBottom: '2rem' }}>Connexion</h1>
            {error && <div style={{ color: 'red', marginBottom: '1rem', textAlign: 'center' }}>{error}</div>}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <input
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd' }}
                />
                <input
                    type="password"
                    placeholder="Mot de passe"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd' }}
                />
                <button type="submit" className="btn btn-primary" style={{ borderRadius: '8px' }}>
                    Se connecter
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '1rem 0' }}>
                    <div style={{ flex: 1, height: '1px', background: '#ddd' }}></div>
                    <span style={{ color: '#888', fontSize: '0.9rem' }}>OU</span>
                    <div style={{ flex: 1, height: '1px', background: '#ddd' }}></div>
                </div>
                <button
                    type="button"
                    onClick={handleDemoLogin}
                    className="btn"
                    style={{
                        borderRadius: '8px',
                        backgroundColor: 'var(--color-secondary)',
                        color: 'var(--color-dark)',
                        fontWeight: 'bold'
                    }}
                >
                    🎓 Compte Démo (Recruteur)
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '1rem 0' }}>
                    <div style={{ flex: 1, height: '1px', background: '#ddd' }}></div>
                    <span style={{ color: '#888', fontSize: '0.9rem' }}>EMPLOYEE</span>
                    <div style={{ flex: 1, height: '1px', background: '#ddd' }}></div>
                </div>

                <Link
                    to="/procurement"
                    className="btn btn-outline"
                    style={{
                        borderRadius: '8px',
                        textAlign: 'center',
                        fontWeight: 'bold',
                        display: 'block'
                    }}
                >
                    🛒 Go to Buyer Mode
                </Link>
            </form>

            <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                Pas encore de compte? <Link to="/signup" style={{ color: 'var(--color-primary)' }}>S'inscrire</Link>
            </div>
        </div>
    );
};

export default Login;
