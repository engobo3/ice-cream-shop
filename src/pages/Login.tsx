import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';

const Login: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const { login, signup } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setError('');
            await login(email, password);
            navigate('/');
        } catch (err) {
            setError('Failed to log in');
            console.error(err);
        }
    };

    const handleDemoLogin = async () => {
        try {
            setError('');
            await login('demo@scoops.drc', 'password123');
            navigate('/');
        } catch (err: any) {
            // If user not found, create it
            if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
                try {
                    await signup('demo@scoops.drc', 'password123');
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
            </form>

            <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                Pas encore de compte? <Link to="/signup" style={{ color: 'var(--color-primary)' }}>S'inscrire</Link>
            </div>
        </div>
    );
};

export default Login;
