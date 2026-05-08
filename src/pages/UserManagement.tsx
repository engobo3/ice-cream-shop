import React, { useEffect, useState } from 'react';
import { collection, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';

interface UserData {
    id: string;
    email?: string;
    role?: 'customer' | 'employee' | 'manager' | 'admin';
    points?: number;
    monthlySalary?: number;
}

const UserManagement: React.FC = () => {
    const [users, setUsers] = useState<UserData[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        try {
            const querySnapshot = await getDocs(collection(db, 'users'));
            // Note: This relies on 'users' collection being populated.
            // If signup doesn't write email to 'users', we won't see it here.
            // We'll map what we have.
            const userList = querySnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as UserData[];
            setUsers(userList);
        } catch (error) {
            console.error("Error fetching users:", error);
            alert("Failed to fetch users. Check console.");
        } finally {
            setLoading(false);
        }
    };

    const handleRoleUpdate = async (userId: string, newRole: string) => {
        if (!confirm(`Are you sure you want to promote this user to ${newRole}?`)) return;

        try {
            const userRef = doc(db, 'users', userId);
            await updateDoc(userRef, { role: newRole });

            // Optimistic update
            setUsers(prev => prev.map((u: UserData) =>
                u.id === userId ? { ...u, role: newRole as any } : u
            ));

            alert(`User role updated to ${newRole}`);
        } catch (error) {
            console.error("Error updating role:", error);
            alert("Failed to update role. Ensure you have Admin permissions.");
        }
    };

    const handleSalaryUpdate = async (userId: string, salaryCents: number) => {
        try {
            const userRef = doc(db, 'users', userId);
            await updateDoc(userRef, { monthlySalary: salaryCents });
            setUsers(prev => prev.map((u: UserData) =>
                u.id === userId ? { ...u, monthlySalary: salaryCents } : u
            ));
        } catch (error) {
            console.error("Error updating salary:", error);
            alert("Failed to update salary.");
        }
    };

    if (loading) return <div className="container section-padding">Loading users...</div>;

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '2rem' }}>User Management 👥</h1>

            <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', boxShadow: 'var(--shadow-sm)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '600px' }}>
                    <thead>
                        <tr style={{ backgroundColor: '#f8f9fa', color: '#666', fontSize: '0.9rem', textAlign: 'left' }}>
                            <th style={{ padding: '1rem' }}>User ID / Info</th>
                            <th style={{ padding: '1rem' }}>Current Role</th>
                            <th style={{ padding: '1rem' }}>Points</th>
                            <th style={{ padding: '1rem' }}>Salaire Mensuel</th>
                            <th style={{ padding: '1rem' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(user => (
                            <tr key={user.id} style={{ borderBottom: '1px solid #eee' }}>
                                <td style={{ padding: '1rem' }}>
                                    <div style={{ fontWeight: 600 }}>{user.id}</div>
                                    {/* Display more info if available */}
                                </td>
                                <td style={{ padding: '1rem' }}>
                                    <span style={{
                                        padding: '4px 8px',
                                        borderRadius: '4px',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        backgroundColor: getRoleColor(user.role),
                                        color: 'white'
                                    }}>
                                        {user.role || 'customer'}
                                    </span>
                                </td>
                                <td style={{ padding: '1rem' }}>{user.points || 0}</td>
                                <td style={{ padding: '1rem' }}>
                                    {(user.role === 'employee' || user.role === 'manager') ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                            <input
                                                type="number"
                                                defaultValue={Math.round((user.monthlySalary || 0) / 100)}
                                                onBlur={(e) => handleSalaryUpdate(user.id, Math.round(parseFloat(e.target.value) * 100) || 0)}
                                                style={{ width: '100px', padding: '0.4rem', borderRadius: '4px', border: '1px solid #ddd' }}
                                            />
                                            <span style={{ fontSize: '0.8rem', color: '#888' }}>$/mois</span>
                                        </div>
                                    ) : (
                                        <span style={{ color: '#ccc' }}>—</span>
                                    )}
                                </td>
                                <td style={{ padding: '1rem' }}>
                                    <select
                                        value={user.role || 'customer'}
                                        onChange={(e) => handleRoleUpdate(user.id, e.target.value)}
                                        style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd' }}
                                    >
                                        <option value="customer">Customer</option>
                                        <option value="employee">Employee</option>
                                        <option value="manager">Manager</option>
                                        <option value="admin">Admin</option>
                                    </select>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

// Helper for badge colors
const getRoleColor = (role?: string) => {
    switch (role) {
        case 'admin': return '#dc3545'; // Red
        case 'manager': return '#fd7e14'; // Orange
        case 'employee': return '#0d6efd'; // Blue
        default: return '#198754'; // Green (Customer)
    }
};

export default UserManagement;
