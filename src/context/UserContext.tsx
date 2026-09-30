import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { db } from '../firebase';
import { doc, onSnapshot, setDoc, updateDoc, increment, addDoc, collection, serverTimestamp } from 'firebase/firestore';

interface UserProfile {
    name?: string;
    points: number;
    tier?: 'Bronze' | 'Silver' | 'Gold';
    role?: 'customer' | 'employee' | 'manager' | 'admin';
    isClockedIn?: boolean;
    isOnLunch?: boolean;
    lastClockTime?: any;
    monthlySalary?: number;
}

interface UserContextType {
    userProfile: UserProfile | null;
    loadingProfile: boolean;
    addPoints: (amount: number) => Promise<void>;
    redeemPoints: (amount: number) => Promise<boolean>;
    clockInOut: () => Promise<void>;
    startLunch: () => Promise<void>;
    endLunch: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const useUser = () => {
    const context = useContext(UserContext);
    if (!context) throw new Error('useUser must be used within UserProvider');
    return context;
};

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();
    // The snapshot is keyed by uid so that a stale profile from a previous
    // session is never shown for a different user, and "loading" can be derived
    // instead of being reset inside the effect.
    const [snapshot, setSnapshot] = useState<{ uid: string; profile: UserProfile | null } | null>(null);

    useEffect(() => {
        if (!currentUser) return;

        const uid = currentUser.uid;
        const userRef = doc(db, 'users', uid);

        const unsubscribe = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
                setSnapshot({ uid, profile: docSnap.data() as UserProfile });
            } else {
                // Initialize profile if it doesn't exist
                setDoc(userRef, { points: 0, tier: 'Bronze', role: 'customer' });
                setSnapshot({ uid, profile: null });
            }
        });

        return unsubscribe;
    }, [currentUser]);

    const userProfile = currentUser && snapshot?.uid === currentUser.uid ? snapshot.profile : null;
    const loadingProfile = !!currentUser && snapshot?.uid !== currentUser.uid;

    const addPoints = async (amount: number) => {
        if (!currentUser) return;
        const userRef = doc(db, 'users', currentUser.uid);
        await updateDoc(userRef, {
            points: increment(amount)
        });
    };

    const redeemPoints = async (amount: number) => {
        if (!currentUser || !userProfile) return false;
        if (userProfile.points < amount) return false;

        const userRef = doc(db, 'users', currentUser.uid);
        await updateDoc(userRef, {
            points: increment(-amount)
        });
        return true;
    };

    const clockInOut = async () => {
        if (!currentUser) return;
        const userRef = doc(db, 'users', currentUser.uid);

        const newStatus = !userProfile?.isClockedIn;
        const now = serverTimestamp();

        // 1. Log the event (Immutable History)
        await addDoc(collection(db, 'time_logs'), {
            userId: currentUser.uid,
            email: currentUser.email,
            type: newStatus ? 'CLOCK_IN' : 'CLOCK_OUT',
            timestamp: now
        });

        // 2. Update toggle state on profile (Current Status)
        await updateDoc(userRef, {
            isClockedIn: newStatus,
            isOnLunch: false,
            lastClockTime: now
        });
    };

    const startLunch = async () => {
        if (!currentUser || !userProfile?.isClockedIn) return;
        const userRef = doc(db, 'users', currentUser.uid);
        const now = serverTimestamp();

        await addDoc(collection(db, 'time_logs'), {
            userId: currentUser.uid,
            email: currentUser.email,
            type: 'LUNCH_OUT',
            timestamp: now
        });

        await updateDoc(userRef, {
            isOnLunch: true,
            lastClockTime: now
        });
    };

    const endLunch = async () => {
        if (!currentUser || !userProfile?.isOnLunch) return;
        const userRef = doc(db, 'users', currentUser.uid);
        const now = serverTimestamp();

        await addDoc(collection(db, 'time_logs'), {
            userId: currentUser.uid,
            email: currentUser.email,
            type: 'LUNCH_IN',
            timestamp: now
        });

        await updateDoc(userRef, {
            isOnLunch: false,
            lastClockTime: now
        });
    };

    return (
        <UserContext.Provider value={{ userProfile, loadingProfile, addPoints, redeemPoints, clockInOut, startLunch, endLunch }}>
            {children}
        </UserContext.Provider>
    );
};
