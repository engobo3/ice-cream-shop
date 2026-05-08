import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';
import { functions } from '../firebase';
import { httpsCallable } from 'firebase/functions';

const DevTools: React.FC = () => {
    const { currentUser } = useAuth();
    const { userProfile } = useUser();
    const [isOpen, setIsOpen] = useState(false);
    const [status, setStatus] = useState('');

    if (!currentUser) return null;

    const handleBootstrapAdmin = async () => {
        try {
            setStatus('Promoting...');
            const bootstrapAdmin = httpsCallable(functions, 'bootstrapAdmin');
            const result = await bootstrapAdmin();
            setStatus((result.data as any).message);
        } catch (err: any) {
            setStatus(err.message || 'Failed');
            console.error(err);
        }
    };

    return (
        <div style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            fontFamily: 'sans-serif'
        }}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    backgroundColor: '#333',
                    color: 'white',
                    border: 'none',
                    borderRadius: '50%',
                    width: '50px',
                    height: '50px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
                    fontSize: '1.5rem'
                }}
            >
                🛠️
            </button>

            {isOpen && (
                <div style={{
                    backgroundColor: 'white',
                    padding: '1rem',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                    marginTop: '1rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    minWidth: '220px'
                }}>
                    <h4 style={{ margin: '0 0 0.5rem 0', borderBottom: '1px solid #eee', paddingBottom: '0.5rem' }}>Dev Tools</h4>
                    <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.5rem' }}>
                        Current Role: <strong>{userProfile?.role || 'none'}</strong>
                    </div>

                    {userProfile?.role !== 'admin' && (
                        <button onClick={handleBootstrapAdmin} style={btnStyle}>
                            Bootstrap Admin (one-time)
                        </button>
                    )}

                    {status && (
                        <div style={{ fontSize: '0.8rem', color: '#333', padding: '0.4rem', backgroundColor: '#f0f0f0', borderRadius: '4px' }}>
                            {status}
                        </div>
                    )}

                    <div style={{ fontSize: '0.7rem', color: '#999', marginTop: '0.5rem', textAlign: 'center' }}>
                        Only works if no admin exists yet
                    </div>
                </div>
            )}
        </div>
    );
};

const btnStyle = {
    padding: '0.5rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    backgroundColor: '#f8f9fa',
    cursor: 'pointer',
    textAlign: 'left' as const
};

export default DevTools;
