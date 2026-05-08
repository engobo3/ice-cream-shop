import '@testing-library/jest-dom';

// Global mock for firebase init module — prevents real Firebase connections in all tests
vi.mock('../firebase', () => ({
    db: {},
    auth: {},
    app: {},
    functions: {},
    storage: {},
    ai: {},
}));

// ---- vi.hoisted: mock functions are hoisted alongside vi.mock ----

const firestoreMocks = vi.hoisted(() => ({
    mockGetDocs: vi.fn(),
    mockAddDoc: vi.fn(),
    mockUpdateDoc: vi.fn(),
    mockDeleteDoc: vi.fn(),
    mockSetDoc: vi.fn(),
    mockOnSnapshot: vi.fn(),
    mockRunTransaction: vi.fn(),
    mockWriteBatch: vi.fn(),
    mockServerTimestamp: vi.fn(() => ({ _type: 'serverTimestamp' })),
    mockQuery: vi.fn((...args: unknown[]) => args),
    mockWhere: vi.fn((...args: unknown[]) => args),
    mockOrderBy: vi.fn((...args: unknown[]) => args),
    mockCollection: vi.fn((...args: unknown[]) => args),
    mockDoc: vi.fn((...args: unknown[]) => args),
    mockIncrement: vi.fn((n: number) => ({ _type: 'increment', value: n })),
    mockTimestampFromDate: vi.fn((d: Date) => ({ seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0 })),
}));

vi.mock('firebase/firestore', () => ({
    collection: firestoreMocks.mockCollection,
    doc: firestoreMocks.mockDoc,
    getDocs: firestoreMocks.mockGetDocs,
    addDoc: firestoreMocks.mockAddDoc,
    updateDoc: firestoreMocks.mockUpdateDoc,
    deleteDoc: firestoreMocks.mockDeleteDoc,
    setDoc: firestoreMocks.mockSetDoc,
    onSnapshot: firestoreMocks.mockOnSnapshot,
    runTransaction: firestoreMocks.mockRunTransaction,
    writeBatch: firestoreMocks.mockWriteBatch,
    serverTimestamp: firestoreMocks.mockServerTimestamp,
    query: firestoreMocks.mockQuery,
    where: firestoreMocks.mockWhere,
    orderBy: firestoreMocks.mockOrderBy,
    increment: firestoreMocks.mockIncrement,
    Timestamp: { fromDate: firestoreMocks.mockTimestampFromDate },
}));

const authMocks = vi.hoisted(() => ({
    mockOnAuthStateChanged: vi.fn(),
    mockCreateUserWithEmailAndPassword: vi.fn(),
    mockSignInWithEmailAndPassword: vi.fn(),
    mockSignOut: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
    onAuthStateChanged: authMocks.mockOnAuthStateChanged,
    createUserWithEmailAndPassword: authMocks.mockCreateUserWithEmailAndPassword,
    signInWithEmailAndPassword: authMocks.mockSignInWithEmailAndPassword,
    signOut: authMocks.mockSignOut,
}));

// Expose on globalThis so test files can import mock references via firebaseMocks.ts
(globalThis as Record<string, unknown>).__firestoreMocks = firestoreMocks;
(globalThis as Record<string, unknown>).__authMocks = authMocks;

// Browser API stubs
vi.stubGlobal('alert', vi.fn());
vi.stubGlobal('confirm', vi.fn(() => true));
