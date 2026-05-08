import React, { useEffect, useState } from 'react';
import { FlavorService } from '../services/FlavorService';
import type { Flavor } from '../models/Schemas';
import { INITIAL_FLAVORS_DATA } from '../utils/seed';

import '../styles/components.css';

const MAX_DAILY_FLAVORS = 2;

const StoreManagement: React.FC = () => {
    const [allFlavors, setAllFlavors] = useState<Flavor[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                const data = await FlavorService.getAll();
                // Normalize: old docs may not have 'active' field — treat as false
                setAllFlavors(data.map(f => ({ ...f, active: f.active === true })));
            } catch (err) {
                console.error('Error loading flavors:', err);
            }
            setLoading(false);
        };
        load();
    }, []);

    const activeCount = allFlavors.filter(f => f.active).length;

    const handleReseed = async () => {
        if (!window.confirm('Réinitialiser toutes les saveurs? Les données actuelles seront remplacées.')) return;
        setSaving(true);
        try {
            await FlavorService.reseed(INITIAL_FLAVORS_DATA);
            const data = await FlavorService.getAll();
            setAllFlavors(data.map(f => ({ ...f, active: f.active === true })));
        } catch (err) {
            console.error('Error reseeding:', err);
            alert('Erreur lors de la réinitialisation.');
        }
        setSaving(false);
    };

    const toggleFlavor = async (flavor: Flavor) => {
        if (!flavor.id) return;

        const isCurrentlyActive = flavor.active;

        // If trying to activate and already at max, block
        if (!isCurrentlyActive && activeCount >= MAX_DAILY_FLAVORS) {
            alert(`Maximum ${MAX_DAILY_FLAVORS} saveurs par jour. Désactivez une saveur d'abord.`);
            return;
        }

        setSaving(true);
        try {
            await FlavorService.update(flavor.id, { active: !isCurrentlyActive });
            setAllFlavors(prev =>
                prev.map(f => f.id === flavor.id ? { ...f, active: !isCurrentlyActive } : f)
            );
        } catch (err) {
            console.error('Error toggling flavor:', err);
            alert('Erreur lors de la mise à jour.');
        }
        setSaving(false);
    };

    return (
        <div className="container section-padding">
            <h1>Gestion du Magasin</h1>

            <div style={{
                marginTop: '2rem',
                padding: '1.5rem',
                backgroundColor: 'white',
                borderRadius: '12px',
                boxShadow: 'var(--shadow-sm)'
            }}>
                <h2 style={{ marginBottom: '0.5rem' }}>Saveurs du Jour</h2>
                <p style={{ color: '#666', marginBottom: '1.5rem' }}>
                    Sélectionnez {MAX_DAILY_FLAVORS} saveurs à vendre aujourd'hui. Les clients et le POS ne verront que les saveurs actives.
                </p>

                <div style={{
                    display: 'inline-block',
                    padding: '0.4rem 1rem',
                    borderRadius: '20px',
                    backgroundColor: activeCount === MAX_DAILY_FLAVORS ? '#d4edda' : '#fff3cd',
                    color: activeCount === MAX_DAILY_FLAVORS ? '#155724' : '#856404',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    marginBottom: '1.5rem'
                }}>
                    {activeCount} / {MAX_DAILY_FLAVORS} saveurs actives
                </div>

                {loading ? (
                    <p>Chargement...</p>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {allFlavors.map(flavor => (
                            <div
                                key={flavor.id}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '1rem',
                                    borderRadius: '10px',
                                    border: flavor.active
                                        ? '2px solid var(--color-primary)'
                                        : '1px solid #ddd',
                                    backgroundColor: flavor.active ? '#FFF8F0' : 'white',
                                    opacity: saving ? 0.7 : 1,
                                    transition: 'all 0.2s'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <img
                                        src={flavor.image}
                                        alt={flavor.name}
                                        style={{ width: '50px', height: '50px', borderRadius: '8px', objectFit: 'cover' }}
                                    />
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>{flavor.name}</div>
                                        <div style={{ fontSize: '0.85rem', color: '#666' }}>{flavor.description}</div>
                                    </div>
                                </div>
                                <button
                                    onClick={() => toggleFlavor(flavor)}
                                    disabled={saving}
                                    className="btn"
                                    style={{
                                        backgroundColor: flavor.active ? 'var(--color-primary)' : '#e9ecef',
                                        color: flavor.active ? 'white' : '#333',
                                        padding: '0.5rem 1.2rem',
                                        minWidth: '100px'
                                    }}
                                >
                                    {flavor.active ? 'Active' : 'Inactive'}
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="store-details-card" style={{ marginTop: '2rem' }}>
                <h3>Détails du Magasin</h3>
                <p><strong>Nom:</strong> SCOOPS Kinshasa</p>
                <p><strong>Statut:</strong> <span className="status-open">Ouvert</span></p>
            </div>

            <div style={{ marginTop: '2rem', padding: '1.5rem', backgroundColor: 'white', borderRadius: '12px', boxShadow: 'var(--shadow-sm)' }}>
                <h3>Maintenance</h3>
                <p style={{ color: '#666', marginBottom: '1rem', fontSize: '0.9rem' }}>
                    Si les saveurs dans la base de données sont incorrectes, utilisez ce bouton pour les réinitialiser.
                </p>
                <button
                    onClick={handleReseed}
                    disabled={saving}
                    className="btn"
                    style={{ backgroundColor: '#dc3545', color: 'white' }}
                >
                    Réinitialiser les saveurs
                </button>
            </div>
        </div>
    );
};

export default StoreManagement;
