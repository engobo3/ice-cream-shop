// Test fixtures / factory functions for all domain objects.
// All monetary values in CENTS per project convention.

export function createFlavor(overrides?: Record<string, unknown>) {
    return {
        id: 'flavor-1',
        name: 'Chocolat',
        description: 'Chocolat riche et onctueux',
        price: 300,
        cost: 100,
        image: 'https://example.com/choco.jpg',
        popular: false,
        stock: 10,
        active: true,
        ...overrides,
    };
}

export function createCartItem(overrides?: Record<string, unknown>) {
    return {
        id: 'flavor-1-cornet',
        flavorId: 'flavor-1',
        name: 'Chocolat',
        price: 300,
        type: 'cornet' as const,
        quantity: 1,
        image: 'https://example.com/choco.jpg',
        ...overrides,
    };
}

export function createOrder(overrides?: Record<string, unknown>) {
    return {
        id: 'order-1',
        userId: 'user-1',
        items: [createCartItem()],
        totalPrice: 300,
        totalCost: 100,
        discountAmount: 0,
        status: 'PENDING_PAYMENT' as const,
        paymentMethod: 'cash' as const,
        customerName: 'Jean',
        customerPhone: '0991234567',
        orderNumber: 1,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        source: 'pos' as const,
        ...overrides,
    };
}

export function createUserProfile(overrides?: Record<string, unknown>) {
    return {
        name: 'Jean',
        points: 100,
        tier: 'Bronze' as const,
        role: 'customer' as const,
        isClockedIn: false,
        isOnLunch: false,
        monthlySalary: 0,
        ...overrides,
    };
}

export function createTimeLog(overrides?: Record<string, unknown>) {
    return {
        id: 'log-1',
        userId: 'user-1',
        email: 'test@test.com',
        type: 'CLOCK_IN' as const,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        ...overrides,
    };
}

export function createInventoryBatch(overrides?: Record<string, unknown>) {
    return {
        id: 'batch-1',
        flavorId: 'flavor-1',
        flavorName: 'Chocolat',
        qty: 10,
        bin: 'A1',
        costPerUnit: 50,
        receivedDate: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        ...overrides,
    };
}

export function createShift(overrides?: Record<string, unknown>) {
    return {
        id: 'shift-1',
        userId: 'user-1',
        email: 'test@test.com',
        name: 'Jean',
        date: '2025-01-15',
        role: 'employee' as const,
        createdBy: 'manager-1',
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        ...overrides,
    };
}

export function toFirestoreTimestamp(date: Date) {
    return { seconds: Math.floor(date.getTime() / 1000), nanoseconds: 0 };
}
