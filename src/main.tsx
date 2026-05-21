import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!);

// Dynamic import so a module-load failure inside App (e.g. firebase.ts throwing
// because a VITE_FIREBASE_* env var is missing) can be caught here instead of
// crashing the bundle and showing a blank page.
try {
    const { default: App } = await import('./App.tsx');
    root.render(
        <StrictMode>
            <App />
        </StrictMode>,
    );
} catch (error) {
    console.error('App failed to start:', error);
    const message = error instanceof Error ? error.message : String(error);
    root.render(
        <div style={{
            padding: '2rem',
            textAlign: 'center',
            maxWidth: '600px',
            margin: '4rem auto',
            fontFamily: 'system-ui, sans-serif',
        }}>
            <h1 style={{ color: '#dc3545', marginBottom: '1rem' }}>Erreur de configuration</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                L'application n'a pas pu démarrer. Contactez l'administrateur.
            </p>
            <details style={{ textAlign: 'left', color: '#888', fontSize: '0.85rem' }}>
                <summary style={{ cursor: 'pointer' }}>Détails techniques</summary>
                <pre style={{ marginTop: '0.5rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {message}
                </pre>
            </details>
        </div>,
    );
}
