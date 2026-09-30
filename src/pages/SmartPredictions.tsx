import React, { useState, useEffect } from 'react';
import { PredictionService } from '../services/PredictionService';
import type {
    PredictionResult,
    DayForecast,
    DayRotation,
    StaffingRecommendation,
    FlavorInventoryForecast,
} from '../services/PredictionService';

type TabKey = 'forecast' | 'rotation' | 'staffing' | 'inventory';

const SmartPredictions: React.FC = () => {
    const [predictions, setPredictions] = useState<PredictionResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabKey>('forecast');

    const loadPredictions = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await PredictionService.generatePredictions();
            setPredictions(result);
        } catch (err) {
            console.error('Prediction error:', err);
            setError('Erreur lors du chargement des predictions.');
        }
        setLoading(false);
    };

    useEffect(() => {
        // Load-on-mount: the loader flips `loading` before its first await,
        // which the compiler lint reports as a synchronous setState.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void loadPredictions();
    }, []);

    const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;

    if (loading) {
        return (
            <div className="container section-padding" style={{ textAlign: 'center', paddingTop: '4rem' }}>
                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>🔮</div>
                <p>Analyse des donnees en cours...</p>
                <p style={{ color: '#888', fontSize: '0.85rem' }}>Chargement des commandes, meteo et inventaire</p>
            </div>
        );
    }

    if (error || !predictions) {
        return (
            <div className="container section-padding">
                <div style={{ padding: '2rem', backgroundColor: '#f8d7da', borderRadius: '8px', color: '#721c24' }}>
                    {error || 'Erreur inconnue.'}
                    <button onClick={loadPredictions} className="btn btn-outline" style={{ marginLeft: '1rem' }}>Reessayer</button>
                </div>
            </div>
        );
    }

    const { forecast, rotation, staffing, inventory, summary, warnings } = predictions;

    const tabs: Array<{ key: TabKey; label: string; icon: string }> = [
        { key: 'forecast', label: 'Previsions', icon: '📈' },
        { key: 'rotation', label: 'Rotation', icon: '🍦' },
        { key: 'staffing', label: 'Personnel', icon: '👥' },
        { key: 'inventory', label: 'Inventaire', icon: '📦' },
    ];

    return (
        <div className="container section-padding">
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h1 style={{ margin: 0 }}>Moteur de Prediction Intelligent</h1>
                <button onClick={loadPredictions} className="btn btn-outline" style={{ padding: '0.5rem 1rem' }}>
                    Actualiser
                </button>
            </div>
            <p style={{ color: '#888', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Genere le {predictions.generatedAt.toLocaleString('fr-FR')} — Basees sur {HISTORY_DAYS} jours d'historique + meteo Kinshasa
            </p>

            {/* Warnings */}
            {warnings.length > 0 && (
                <div style={{ marginBottom: '1.5rem' }}>
                    {warnings.map((w, i) => (
                        <div key={i} style={{ padding: '0.75rem 1rem', backgroundColor: '#fff3cd', border: '1px solid #ffc107', borderRadius: '8px', color: '#856404', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                            {w}
                        </div>
                    ))}
                </div>
            )}

            {/* Summary Banner */}
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                <SummaryCard label="Revenu Prevu Semaine" value={fmt(summary.totalPredictedRevenue)} color="#28a745" />
                <SummaryCard label="Commandes Prevues" value={String(summary.totalPredictedOrders)} color="#007bff" />
                <SummaryCard label="Meilleur Jour" value={`${capitalize(summary.bestDay.dayOfWeek)} — ${fmt(summary.bestDay.revenue)}`} color="#fd7e14" />
                <SummaryCard label="Jour le Plus Calme" value={`${capitalize(summary.worstDay.dayOfWeek)} — ${fmt(summary.worstDay.revenue)}`} color="#6c757d" />
            </div>

            {/* Tab Navigation */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                {tabs.map(tab => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        style={{
                            padding: '0.6rem 1.25rem',
                            borderRadius: '8px',
                            border: activeTab === tab.key ? '2px solid var(--color-primary, #D35400)' : '1px solid #ddd',
                            backgroundColor: activeTab === tab.key ? 'white' : '#f8f9fa',
                            fontWeight: activeTab === tab.key ? 700 : 400,
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                        }}
                    >
                        {tab.icon} {tab.label}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            {activeTab === 'forecast' && <ForecastSection forecast={forecast} fmt={fmt} />}
            {activeTab === 'rotation' && <RotationSection rotation={rotation} fmt={fmt} />}
            {activeTab === 'staffing' && <StaffingSection staffing={staffing} />}
            {activeTab === 'inventory' && <InventorySection inventory={inventory} />}
        </div>
    );
};

// ---- Sub-Components ----

const HISTORY_DAYS = 30;

const SummaryCard: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
    <div style={{
        flex: '1 1 0', minWidth: '180px', backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)', textAlign: 'center', borderTop: `3px solid ${color}`,
    }}>
        <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.4rem' }}>{label}</div>
        <div style={{ fontSize: '1.3rem', fontWeight: 700, color }}>{value}</div>
    </div>
);

// ---- Tab 1: Revenue Forecast ----

const ForecastSection: React.FC<{ forecast: DayForecast[]; fmt: (c: number) => string }> = ({ forecast, fmt }) => (
    <div>
        <h2 style={{ marginBottom: '1rem', fontSize: '1.3rem' }}>Previsions de Revenus (7 Jours)</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '2rem' }}>
            {forecast.map(day => {
                const bgColor = day.weatherMultiplier > 1 ? '#d4edda' : day.weatherMultiplier < 1 ? '#f8d7da' : '#f8f9fa';
                return (
                    <div key={day.date} style={{
                        padding: '1rem', borderRadius: '10px', backgroundColor: bgColor,
                        border: '1px solid #ddd', textAlign: 'center',
                    }}>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', textTransform: 'capitalize' }}>{day.dayOfWeek}</div>
                        <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.5rem' }}>{formatDateShort(day.date)}</div>
                        <div style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{day.weatherIcon}</div>
                        <div style={{ fontSize: '0.85rem' }}>{day.tempMax}°C</div>
                        <div style={{ fontSize: '0.75rem', color: '#888' }}>{day.precipitation}mm</div>
                        <div style={{ fontWeight: 700, fontSize: '1.2rem', marginTop: '0.5rem', color: '#333' }}>
                            {fmt(day.predictedRevenue)}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#666' }}>{day.predictedOrders} cdes</div>
                        <div style={{
                            marginTop: '0.5rem', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px',
                            display: 'inline-block',
                            backgroundColor: day.weatherMultiplier > 1 ? '#28a745' : day.weatherMultiplier < 1 ? '#dc3545' : '#6c757d',
                            color: 'white',
                        }}>
                            x{day.weatherMultiplier.toFixed(1)}
                        </div>
                    </div>
                );
            })}
        </div>

        {/* Baseline Table */}
        <div style={{ backgroundColor: 'white', borderRadius: '8px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem' }}>Detail des Calculs</h3>
            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                        <tr style={{ backgroundColor: '#f8f9fa', textAlign: 'left' }}>
                            <th style={thStyle}>Jour</th>
                            <th style={thStyle}>Base Historique</th>
                            <th style={thStyle}>Meteo</th>
                            <th style={thStyle}>Multiplicateur</th>
                            <th style={thStyle}>Prevision</th>
                        </tr>
                    </thead>
                    <tbody>
                        {forecast.map(day => (
                            <tr key={day.date} style={{ borderBottom: '1px solid #eee' }}>
                                <td style={tdStyle}>
                                    <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{day.dayOfWeek}</span>
                                    <span style={{ color: '#888', marginLeft: '0.5rem', fontSize: '0.8rem' }}>{formatDateShort(day.date)}</span>
                                </td>
                                <td style={tdStyle}>{fmt(day.baselineRevenue)}</td>
                                <td style={tdStyle}>{day.weatherIcon} {day.weatherReason}</td>
                                <td style={tdStyle}>
                                    <span style={{
                                        padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 600,
                                        backgroundColor: day.weatherMultiplier > 1 ? '#d4edda' : day.weatherMultiplier < 1 ? '#f8d7da' : '#e2e3e5',
                                        color: day.weatherMultiplier > 1 ? '#155724' : day.weatherMultiplier < 1 ? '#721c24' : '#383d41',
                                    }}>
                                        x{day.weatherMultiplier.toFixed(1)}
                                    </span>
                                </td>
                                <td style={{ ...tdStyle, fontWeight: 700 }}>{fmt(day.predictedRevenue)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    </div>
);

// ---- Tab 2: Flavor Rotation ----

const RotationSection: React.FC<{ rotation: DayRotation[]; fmt: (c: number) => string }> = ({ rotation, fmt }) => (
    <div>
        <h2 style={{ marginBottom: '0.5rem', fontSize: '1.3rem' }}>Rotation Optimale des Saveurs</h2>
        <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Combinaison de 2 saveurs recommandee par jour pour maximiser le revenu.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {rotation.map(day => (
                <div key={day.date} style={{
                    backgroundColor: 'white', borderRadius: '10px', padding: '1.25rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)', border: '1px solid #eee',
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                            <span style={{ fontWeight: 700, textTransform: 'capitalize', fontSize: '1.05rem' }}>{day.dayOfWeek}</span>
                            <span style={{ color: '#888', marginLeft: '0.5rem', fontSize: '0.85rem' }}>{formatDateShort(day.date)}</span>
                        </div>
                        {day.recommended.avgRevenue > 0 && (
                            <span style={{ fontSize: '0.8rem', color: '#28a745', fontWeight: 600 }}>
                                Moy. {fmt(day.recommended.avgRevenue)}/jour
                            </span>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                        <FlavorBadge name={day.recommended.flavor1Name} color="#D35400" />
                        <FlavorBadge name={day.recommended.flavor2Name} color="#2980B9" />
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#666', marginTop: '0.5rem' }}>{day.reason}</div>

                    {day.alternates.length > 0 && (
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f0f0f0' }}>
                            <span style={{ fontSize: '0.75rem', color: '#999' }}>Alternatives: </span>
                            {day.alternates.map((alt, i) => (
                                <span key={i} style={{ fontSize: '0.75rem', color: '#888' }}>
                                    {alt.flavor1Name} + {alt.flavor2Name}
                                    {alt.avgRevenue > 0 ? ` (${fmt(alt.avgRevenue)}/j)` : ''}
                                    {i < day.alternates.length - 1 ? ' | ' : ''}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>
    </div>
);

const FlavorBadge: React.FC<{ name: string; color: string }> = ({ name, color }) => (
    <div style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
        padding: '0.4rem 0.8rem', borderRadius: '20px',
        backgroundColor: color, color: 'white', fontWeight: 600, fontSize: '0.9rem',
    }}>
        🍦 {name}
    </div>
);

// ---- Tab 3: Staffing ----

const StaffingSection: React.FC<{ staffing: StaffingRecommendation[] }> = ({ staffing }) => (
    <div>
        <h2 style={{ marginBottom: '0.5rem', fontSize: '1.3rem' }}>Recommandations de Personnel</h2>
        <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Nombre d'employes recommande par jour selon le volume prevu.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '0.75rem' }}>
            {staffing.map(day => (
                <div key={day.date} style={{
                    backgroundColor: 'white', borderRadius: '10px', padding: '1.25rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                    borderLeft: `4px solid ${day.recommendedStaff >= 3 ? '#dc3545' : day.recommendedStaff >= 2 ? '#fd7e14' : '#28a745'}`,
                }}>
                    <div style={{ fontWeight: 700, textTransform: 'capitalize', marginBottom: '0.5rem' }}>{day.dayOfWeek}</div>
                    <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '0.75rem' }}>{formatDateShort(day.date)}</div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem', marginBottom: '0.5rem' }}>
                        <span style={{ fontSize: '2rem', fontWeight: 700, color: '#333' }}>{day.recommendedStaff}</span>
                        <span style={{ fontSize: '0.85rem', color: '#888' }}>employe{day.recommendedStaff > 1 ? 's' : ''}</span>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.5rem' }}>
                        {day.predictedOrders} commandes prevues
                    </div>

                    {day.peakHours.length > 0 && (
                        <div style={{ fontSize: '0.75rem', color: '#fd7e14', marginBottom: '0.4rem' }}>
                            Pointes: {day.peakHours.map(p => `${p.hour}h`).join(', ')}
                        </div>
                    )}

                    <div style={{ fontSize: '0.8rem', color: '#555', fontStyle: 'italic', borderTop: '1px solid #f0f0f0', paddingTop: '0.5rem' }}>
                        {day.note}
                    </div>
                </div>
            ))}
        </div>
    </div>
);

// ---- Tab 4: Inventory ----

const InventorySection: React.FC<{ inventory: FlavorInventoryForecast[] }> = ({ inventory }) => (
    <div>
        <h2 style={{ marginBottom: '0.5rem', fontSize: '1.3rem' }}>Previsions d'Inventaire</h2>
        <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Estimations de rupture de stock basees sur la demande prevue.
        </p>
        <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '650px' }}>
                <thead>
                    <tr style={{ backgroundColor: '#f8f9fa', textAlign: 'left', fontSize: '0.85rem' }}>
                        <th style={thStyle}>Saveur</th>
                        <th style={thStyle}>Stock Actuel</th>
                        <th style={thStyle}>Demande/Jour</th>
                        <th style={thStyle}>Jours Restants</th>
                        <th style={thStyle}>Reappro. Suggeree</th>
                        <th style={thStyle}>Statut</th>
                    </tr>
                </thead>
                <tbody>
                    {inventory.map(item => (
                        <tr key={item.flavorId} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ ...tdStyle, fontWeight: 600 }}>{item.flavorName}</td>
                            <td style={tdStyle}>{item.currentStock} unites</td>
                            <td style={tdStyle}>{item.dailyDemand.toFixed(1)}</td>
                            <td style={tdStyle}>
                                <span style={{
                                    fontWeight: 700,
                                    color: item.urgency === 'critical' ? '#dc3545' : item.urgency === 'warning' ? '#fd7e14' : '#28a745',
                                }}>
                                    {item.daysUntilStockout > 100 ? '∞' : `${item.daysUntilStockout.toFixed(1)} j`}
                                </span>
                            </td>
                            <td style={tdStyle}>{item.daysUntilStockout > 100 ? '—' : formatDateShort(item.suggestedReorderDate)}</td>
                            <td style={tdStyle}>
                                <span style={{
                                    padding: '3px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 700,
                                    backgroundColor: item.urgency === 'critical' ? '#f8d7da' : item.urgency === 'warning' ? '#fff3cd' : '#d4edda',
                                    color: item.urgency === 'critical' ? '#721c24' : item.urgency === 'warning' ? '#856404' : '#155724',
                                }}>
                                    {item.urgency === 'critical' ? 'Critique' : item.urgency === 'warning' ? 'Attention' : 'OK'}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    </div>
);

// ---- Helpers ----

function capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDateShort(isoDate: string): string {
    const d = new Date(isoDate + 'T12:00:00');
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

const thStyle: React.CSSProperties = { padding: '0.75rem', fontWeight: 600 };
const tdStyle: React.CSSProperties = { padding: '0.75rem' };

export default SmartPredictions;
