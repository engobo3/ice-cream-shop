import React from 'react';
import { useUser } from '../context/UserContext';

import '../styles/components.css';

const ClockButton: React.FC = () => {
    const { userProfile, clockInOut, startLunch, endLunch } = useUser();

    if (!userProfile) return null;

    const isClockedIn = userProfile.isClockedIn;
    const isOnLunch = userProfile.isOnLunch;

    // State: Not clocked in → show "Pointer" (clock in)
    if (!isClockedIn) {
        return (
            <button onClick={clockInOut} className="btn clock-button clocked-out">
                Pointer
            </button>
        );
    }

    // State: On lunch → show "Fin Pause" (end lunch)
    if (isOnLunch) {
        return (
            <button onClick={endLunch} className="btn clock-button on-lunch">
                Fin Pause
            </button>
        );
    }

    // State: Clocked in, working → show lunch + clock out
    return (
        <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button onClick={startLunch} className="btn clock-button lunch-start">
                Pause
            </button>
            <button onClick={clockInOut} className="btn clock-button clocked-in">
                Fin Quart
            </button>
        </div>
    );
};

export default ClockButton;
