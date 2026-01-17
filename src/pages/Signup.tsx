import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';

const Signup: React.FC = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const { signup } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            return setError('Passwords do not match');
        }

        try {
            setError('');
            await signup(email, password);
            navigate('/');
        } catch (err) {
            setError('Failed to create an account');
            console.error(err);
        }
    };

    return (
        <div className="container section-padding" style={{ maxWidth: '400px' }}>
            <h1 style={{ textAlign: 'center', marginBottom: '2rem' }}>Inscription</h1>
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
                <input
                    type="password"
                    placeholder="Confirmer le mot de passe"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid #ddd' }}
                />
                <button type="submit" className="btn btn-primary" style={{ borderRadius: '8px' }}>
                    S'inscrire
                </button>
            </form>

            <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                Déjà un compte? <Link to="/login" style={{ color: 'var(--color-primary)' }}>Se connecter</Link>
            </div>
        </div>
    );
};

export default Signup;
