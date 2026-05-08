// Reusable Firebase mock helpers for Vitest.
// Mock functions are defined in setup.ts and shared via globalThis.
// Test files import from this module to get typed references.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;

// ---- Snapshot Builders ----

export function createMockQuerySnapshot(docs: Array<{ id: string; [key: string]: unknown }>) {
    return {
        docs: docs.map(d => ({
            id: d.id,
            data: () => {
                const { id: _id, ...rest } = d;
                return rest;
            },
            exists: () => true,
        })),
        size: docs.length,
        empty: docs.length === 0,
    };
}

export function createMockDocSnapshot(id: string, data: Record<string, unknown> | null) {
    return {
        id,
        data: () => data,
        exists: () => data !== null,
    };
}

// ---- Firestore Mock Functions (set by setup.ts) ----

export const mockGetDocs: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockGetDocs;
export const mockAddDoc: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockAddDoc;
export const mockUpdateDoc: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockUpdateDoc;
export const mockDeleteDoc: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockDeleteDoc;
export const mockSetDoc: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockSetDoc;
export const mockOnSnapshot: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockOnSnapshot;
export const mockRunTransaction: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockRunTransaction;
export const mockWriteBatch: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockWriteBatch;
export const mockServerTimestamp: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockServerTimestamp;
export const mockQuery: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockQuery;
export const mockWhere: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockWhere;
export const mockOrderBy: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockOrderBy;
export const mockCollection: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockCollection;
export const mockDoc: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockDoc;
export const mockIncrement: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockIncrement;
export const mockTimestampFromDate: ReturnType<typeof vi.fn> = g.__firestoreMocks?.mockTimestampFromDate;

// ---- Auth Mock Functions (set by setup.ts) ----

export const mockOnAuthStateChanged: ReturnType<typeof vi.fn> = g.__authMocks?.mockOnAuthStateChanged;
export const mockCreateUserWithEmailAndPassword: ReturnType<typeof vi.fn> = g.__authMocks?.mockCreateUserWithEmailAndPassword;
export const mockSignInWithEmailAndPassword: ReturnType<typeof vi.fn> = g.__authMocks?.mockSignInWithEmailAndPassword;
export const mockSignOut: ReturnType<typeof vi.fn> = g.__authMocks?.mockSignOut;
