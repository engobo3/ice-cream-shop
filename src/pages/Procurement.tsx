
import React, { useState, useEffect } from 'react';
import { collection, addDoc, query, where, getDocs, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const Procurement: React.FC = () => {
    const { currentUser } = useAuth();
    const navigate = useNavigate();

    // Form State
    const [itemName, setItemName] = useState('');
    const [quantity, setQuantity] = useState('');
    const [unitPrice, setUnitPrice] = useState('');
    const [totalPrice, setTotalPrice] = useState('');
    const [vendor, setVendor] = useState('');
    const [notes, setNotes] = useState('');

    // Hardware State
    const [location, setLocation] = useState<GeolocationPosition | null>(null);
    const [locationError, setLocationError] = useState('');
    const [photo, setPhoto] = useState<File | null>(null);

    // Logic State
    const [priceWarning, setPriceWarning] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!currentUser) {
            navigate('/login');
        }
        // Get Location immediately on load
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => setLocation(pos),
                (err) => setLocationError(err.message)
            );
        } else {
            setLocationError("Geolocation is not supported by this browser.");
        }
    }, [currentUser, navigate]);

    // Price Benchmark Logic
    const checkPrice = async () => {
        if (!itemName || !unitPrice) return;

        try {
            // Find last purchase of this item
            const q = query(
                collection(db, 'procurement_logs'),
                where('itemName', '==', itemName),
                orderBy('timestamp', 'desc'),
                limit(1)
            );

            const snapshot = await getDocs(q);
            if (!snapshot.empty) {
                const lastRecord = snapshot.docs[0].data();
                const lastPrice = lastRecord.unitPrice;
                const currentPrice = parseFloat(unitPrice);

                if (currentPrice > lastPrice * 1.1) { // 10% threshold
                    setPriceWarning(`⚠️ WARNING: Last time we paid $${lastPrice.toFixed(2)}. This is ${((currentPrice / lastPrice - 1) * 100).toFixed(0)}% higher!`);
                } else {
                    setPriceWarning('');
                }
            } else {
                setPriceWarning(''); // New item
            }
        } catch (e) {
            console.error("Error benchmarking price:", e);
        }
    };

    const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setUnitPrice(val);
        if (quantity && val) {
            setTotalPrice((parseFloat(val) * parseFloat(quantity)).toFixed(2));
        }
    };

    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setQuantity(val);
        if (unitPrice && val) {
            setTotalPrice((parseFloat(unitPrice) * parseFloat(val)).toFixed(2));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        try {
            // In a real app, upload photo to Firebase Storage here and get URL
            // const photoUrl = await uploadPhoto(photo);

            await addDoc(collection(db, 'procurement_logs'), {
                itemName,
                quantity: parseFloat(quantity),
                unitPrice: parseFloat(unitPrice),
                totalPrice: parseFloat(totalPrice),
                vendor,
                notes,
                location: location ? {
                    lat: location.coords.latitude,
                    lng: location.coords.longitude,
                    accuracy: location.coords.accuracy
                } : null,
                timestamp: serverTimestamp(),
                user: currentUser?.email,
                flagged: !!priceWarning,
                photo: photo ? "pending_upload_implementation" : null // Placeholder
            });

            alert("Record Saved!");
            // Stay in current context (employee or manager)
            const path = window.location.pathname;
            if (path.startsWith('/manager')) {
                navigate('/manager/buyer');
            } else {
                navigate('/employee/buyer');
            }
        } catch (err) {
            console.error(err);
            alert("Error saving record.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="container section-padding" style={{ maxWidth: '600px' }}>
            <h1 style={{ marginBottom: '0.5rem' }}>🛒 Buyer Mode</h1>
            <p style={{ color: '#666', marginBottom: '2rem' }}>Live Procurement Log</p>

            {/* GPS Indicator */}
            <div style={{
                marginBottom: '1.5rem',
                padding: '0.5rem',
                backgroundColor: location ? '#d4edda' : '#f8d7da',
                color: location ? '#155724' : '#721c24',
                borderRadius: '4px',
                fontSize: '0.9rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
            }}>
                <span>{location ? '📍 GPS Locked' : '📡 Acquiring GPS...'}</span>
                {locationError && <span>({locationError})</span>}
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Item Name</label>
                    <input
                        type="text"
                        value={itemName}
                        onChange={e => setItemName(e.target.value)}
                        onBlur={checkPrice}
                        className="form-control"
                        required
                        placeholder="e.g., Milk, Sugar, Napkins"
                        style={{ width: '100%', padding: '0.8rem' }}
                    />
                </div>

                <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ flex: 1 }}>
                        <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Quantity</label>
                        <input
                            type="number"
                            step="any"
                            value={quantity}
                            onChange={handleQuantityChange}
                            className="form-control"
                            required
                            style={{ width: '100%', padding: '0.8rem' }}
                        />
                    </div>
                    <div style={{ flex: 1 }}>
                        <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Unit Price ($)</label>
                        <input
                            type="number"
                            step="0.01"
                            value={unitPrice}
                            onChange={handlePriceChange}
                            onBlur={checkPrice}
                            className="form-control"
                            required
                            style={{ width: '100%', padding: '0.8rem' }}
                        />
                    </div>
                </div>

                {priceWarning && (
                    <div style={{
                        padding: '1rem',
                        backgroundColor: '#fff3cd',
                        color: '#856404',
                        border: '1px solid #ffeeba',
                        borderRadius: '4px',
                        fontWeight: 'bold',
                        animation: 'pulse 2s infinite'
                    }}>
                        {priceWarning}
                    </div>
                )}

                <div>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Total Cost: ${totalPrice || '0.00'}</label>
                </div>

                <div>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Vendor / Shop Name</label>
                    <input
                        type="text"
                        value={vendor}
                        onChange={e => setVendor(e.target.value)}
                        className="form-control"
                        placeholder="e.g., Big Market, Stall #42"
                        style={{ width: '100%', padding: '0.8rem' }}
                    />
                </div>

                <div>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>Notes</label>
                    <textarea
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        className="form-control"
                        placeholder="Optional notes..."
                        style={{ width: '100%', padding: '0.8rem' }}
                    />
                </div>

                <div>
                    <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.5rem' }}>📸 Live Proof (Receipt + Items)</label>
                    <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={e => setPhoto(e.target.files ? e.target.files[0] : null)}
                        className="form-control"
                        required
                        style={{ width: '100%', padding: '0.8rem' }}
                    />
                    <small style={{ color: '#666' }}>Camera capture required.</small>
                </div>

                <div style={{ marginTop: '1rem' }}>
                    <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={submitting || !location}
                        style={{
                            width: '100%',
                            padding: '1rem',
                            fontSize: '1.2rem',
                            opacity: (submitting || !location) ? 0.7 : 1
                        }}
                    >
                        {submitting ? 'Saving...' : 'Submit Entry'}
                    </button>
                    {!location && <p style={{ textAlign: 'center', color: 'red', marginTop: '0.5rem' }}>GPS Location Required to Submit</p>}
                </div>
            </form>
        </div>
    );
};

export default Procurement;
