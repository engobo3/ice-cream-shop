import React, { useState, useEffect } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

interface InsightsData {
    topSellers: { name: string; qty: number; revenue: string }[];
    slowMovers: { name: string; qty: number }[];
    peakHours: { hour: string; orders: number }[];
    revenueTrend: 'increasing' | 'stable' | 'decreasing';
    revenueTrendDetail: string;
    recommendations: string[];
    summary: string;
}

const SalesInsights: React.FC = () => {
    const [insights, setInsights] = useState<InsightsData | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [fromCache, setFromCache] = useState(false);

    const fetchInsights = async (forceRefresh = false) => {
        setLoading(true);
        setError('');
        try {
            const fn = httpsCallable(functions, 'generateSalesInsights');
            const result = await fn({ forceRefresh });
            const data = result.data as any;
            setInsights(data.insights);
            setFromCache(data.fromCache);
        } catch (err: any) {
            setError(err.message || 'Failed to generate insights');
            console.error(err);
        }
        setLoading(false);
    };

    useEffect(() => {
        // Fetch-on-mount: the loader flips `loading` before its first await,
        // which the compiler lint reports as a synchronous setState.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchInsights();
    }, []);

    const trendIcon = insights?.revenueTrend === 'increasing' ? '▲'
        : insights?.revenueTrend === 'decreasing' ? '▼' : '▶';
    const trendColor = insights?.revenueTrend === 'increasing' ? '#16a34a'
        : insights?.revenueTrend === 'decreasing' ? '#dc2626' : '#d97706';

    const cardStyle: React.CSSProperties = {
        backgroundColor: 'white',
        borderRadius: '12px',
        padding: '1.25rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    };

    return (
        <div style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0 }}>AI Sales Insights</h2>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {fromCache && (
                        <span style={{ fontSize: '0.75rem', color: '#888', backgroundColor: '#f0f0f0', padding: '2px 8px', borderRadius: '12px' }}>
                            cached
                        </span>
                    )}
                    <button
                        onClick={() => fetchInsights(true)}
                        disabled={loading}
                        style={{
                            padding: '0.4rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid #ddd',
                            backgroundColor: loading ? '#f0f0f0' : 'white',
                            cursor: loading ? 'default' : 'pointer',
                            fontSize: '0.85rem',
                        }}
                    >
                        {loading ? 'Analyzing...' : 'Refresh'}
                    </button>
                </div>
            </div>

            {loading && !insights && (
                <div style={{ ...cardStyle, textAlign: 'center', padding: '2rem', color: '#888' }}>
                    Gemini is analyzing your sales data...
                </div>
            )}

            {error && (
                <div style={{ ...cardStyle, color: '#dc2626', backgroundColor: '#fef2f2' }}>
                    {error}
                </div>
            )}

            {insights && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Summary */}
                    <div style={{ ...cardStyle, backgroundColor: 'var(--color-secondary)', borderLeft: '4px solid var(--color-primary)' }}>
                        <div style={{ fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Summary</div>
                        <div style={{ lineHeight: 1.5 }}>{insights.summary}</div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        {/* Top Sellers */}
                        <div style={cardStyle}>
                            <div style={{ fontWeight: 600, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Top Sellers</div>
                            {insights.topSellers.slice(0, 5).map((item, i) => (
                                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.3rem 0', borderBottom: '1px solid #f0f0f0' }}>
                                    <span>{i + 1}. {item.name}</span>
                                    <span style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{item.qty} sold</span>
                                </div>
                            ))}
                        </div>

                        {/* Trend + Peak Hours */}
                        <div style={cardStyle}>
                            <div style={{ fontWeight: 600, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Revenue Trend</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                                <span style={{ fontSize: '1.5rem', color: trendColor }}>{trendIcon}</span>
                                <span style={{ fontWeight: 600, color: trendColor, textTransform: 'capitalize' }}>{insights.revenueTrend}</span>
                            </div>
                            <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '1rem' }}>{insights.revenueTrendDetail}</div>

                            <div style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.9rem' }}>Peak Hours</div>
                            {insights.peakHours.slice(0, 3).map((h, i) => (
                                <div key={i} style={{ fontSize: '0.85rem', padding: '0.2rem 0' }}>
                                    {h.hour} — {h.orders} orders
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Recommendations */}
                    <div style={cardStyle}>
                        <div style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.9rem' }}>AI Recommendations</div>
                        <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                            {insights.recommendations.map((rec, i) => (
                                <li key={i} style={{ lineHeight: 1.4, fontSize: '0.9rem' }}>{rec}</li>
                            ))}
                        </ul>
                    </div>

                    {/* Slow Movers */}
                    {insights.slowMovers && insights.slowMovers.length > 0 && (
                        <div style={{ ...cardStyle, backgroundColor: '#fffbeb', borderLeft: '4px solid #d97706' }}>
                            <div style={{ fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.85rem', color: '#92400e' }}>Slow Movers</div>
                            <div style={{ fontSize: '0.9rem' }}>
                                {insights.slowMovers.map(s => s.name).join(', ')} — consider promotions or menu rotation.
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default SalesInsights;
