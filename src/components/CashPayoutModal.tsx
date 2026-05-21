import React from 'react';

interface Props {
    open: boolean;
    amount: string;
    reason: string;
    submitting?: boolean;
    onAmountChange: (v: string) => void;
    onReasonChange: (v: string) => void;
    onCancel: () => void;
    onConfirm: () => void;
}

const CashPayoutModal: React.FC<Props> = ({
    open, amount, reason, submitting, onAmountChange, onReasonChange, onCancel, onConfirm,
}) => {
    if (!open) return null;

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1100,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
            <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '10px', width: 'min(350px, 90vw)' }}>
                <h3>💸 Cash Advance / Payout</h3>
                <p style={{ color: '#666', fontSize: '0.9rem' }}>
                    Record money taken from drawer (e.g. for Market)
                </p>

                <div style={{ marginBottom: '1rem' }}>
                    <label>Amount ($)</label>
                    <input
                        type="number"
                        value={amount}
                        onChange={e => onAmountChange(e.target.value)}
                        className="form-control"
                        autoFocus
                        style={{ width: '100%', padding: '0.5rem' }}
                    />
                </div>
                <div style={{ marginBottom: '1rem' }}>
                    <label>Reason</label>
                    <input
                        type="text"
                        value={reason}
                        onChange={e => onReasonChange(e.target.value)}
                        className="form-control"
                        placeholder="e.g., Market Run"
                        style={{ width: '100%', padding: '0.5rem' }}
                    />
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <button onClick={onCancel} className="btn btn-outline" style={{ flex: 1 }} disabled={submitting}>
                        Cancel
                    </button>
                    <button onClick={onConfirm} className="btn btn-primary" style={{ flex: 1 }} disabled={submitting}>
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CashPayoutModal;
