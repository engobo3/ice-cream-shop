import React from 'react';

interface Props {
    open: boolean;
    blindCashCount: string;
    submitting?: boolean;
    onBlindCashCountChange: (v: string) => void;
    onCancel: () => void;
    onConfirm: () => void;
}

const CloseShiftModal: React.FC<Props> = ({
    open, blindCashCount, submitting, onBlindCashCountChange, onCancel, onConfirm,
}) => {
    if (!open) return null;

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '10px', width: 'min(400px, 90vw)' }}>
                <h2>🔐 Blind Close Shift</h2>
                <p style={{ marginBottom: '1.5rem', color: '#666' }}>
                    Please count the cash in the drawer and enter the total amount below.
                </p>

                <div style={{ marginBottom: '1.5rem' }}>
                    <label style={{ fontWeight: 'bold' }}>Total Cash in Drawer ($)</label>
                    <input
                        type="number"
                        autoFocus
                        value={blindCashCount}
                        onChange={e => onBlindCashCountChange(e.target.value)}
                        className="form-control"
                        style={{ width: '100%', padding: '0.8rem', fontSize: '1.2rem', marginTop: '0.5rem' }}
                    />
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <button onClick={onCancel} className="btn btn-outline" style={{ flex: 1 }} disabled={submitting}>
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                        disabled={!blindCashCount || submitting}
                    >
                        Confirm Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CloseShiftModal;
