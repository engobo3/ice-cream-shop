import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { db } from '../firebase';
import { doc, onSnapshot, setDoc, updateDoc, increment } from 'firebase/firestore';

interface UserProfile {
    points: number;
    tier?: 'Bronze' | 'Silver' | 'Gold';
}

interface UserContextType {
    userProfile: UserProfile | null;
    loadingProfile: boolean;
    addPoints: (amount: number) => Promise<void>;
    redeemPoints: (amount: number) => Promise<boolean>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const useUser = () => {
    const context = useContext(UserContext);
    if (!context) throw new Error('useUser must be used within UserProvider');
    return context;
};

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();
    const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
    const [loadingProfile, setLoadingProfile] = useState(true);

    useEffect(() => {
        if (!currentUser) {
            setUserProfile(null);
            setLoadingProfile(false);
            return;
        }

        const userRef = doc(db, 'users', currentUser.uid);

        const unsubscribe = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
                setUserProfile(docSnap.data() as UserProfile);
            } else {
                // Initialize profile if it doesn't exist
                setDoc(userRef, { points: 0, tier: 'Bronze' });
            }
            setLoadingProfile(false);
        });

        return unsubscribe;
    }, [currentUser]);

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

    return (
        <UserContext.Provider value={{ userProfile, loadingProfile, addPoints, redeemPoints }}>
            {children}
        </UserContext.Provider>
    );
};
