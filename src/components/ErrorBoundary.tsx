import React from 'react';

interface State {
    error: Error | null;
}

interface Props {
    children: React.ReactNode;
}

class ErrorBoundary extends React.Component<Props, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('ErrorBoundary caught an error:', error, info);
    }

    handleReload = () => {
        window.location.reload();
    };

    handleRetry = () => {
        this.setState({ error: null });
    };

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        const buttonStyle: React.CSSProperties = {
            padding: '0.75rem 1.5rem',
            border: 'none',
            borderRadius: '6px',
            fontSize: '1rem',
            cursor: 'pointer',
        };

        return (
            <div style={{ padding: '2rem', textAlign: 'center', maxWidth: '600px', margin: '4rem auto', fontFamily: 'system-ui, sans-serif' }}>
                <h1 style={{ color: '#dc3545', marginBottom: '1rem' }}>Une erreur s'est produite</h1>
                <p style={{ color: '#666', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                    L'application a rencontré un problème inattendu. Essayez de réessayer; si l'erreur revient, rechargez la page.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button onClick={this.handleRetry} style={{ ...buttonStyle, backgroundColor: '#0d6efd', color: 'white' }}>
                        Réessayer
                    </button>
                    <button onClick={this.handleReload} style={{ ...buttonStyle, backgroundColor: '#6c757d', color: 'white' }}>
                        Recharger la page
                    </button>
                </div>
                <details style={{ marginTop: '2rem', textAlign: 'left', color: '#888', fontSize: '0.85rem' }}>
                    <summary style={{ cursor: 'pointer' }}>Détails techniques</summary>
                    <pre style={{ marginTop: '0.5rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {error.message}
                    </pre>
                </details>
            </div>
        );
    }
}

export default ErrorBoundary;
