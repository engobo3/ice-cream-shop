import { z } from 'zod';

// --- ENUMS ---
export const PAYMENT_METHOD = z.enum(['cash', 'card', 'mobile_money']);
/**
 * Order lifecycle. Stages are linear except for CANCELLED, which is a terminal
 * branch reachable from PENDING_PAYMENT or PAID only.
 *
 *   PENDING_PAYMENT ─► PAID ─► PREPARING ─► READY_FOR_PICKUP ─► COMPLETED
 *           └────────────┘
 *                  ▼
 *              CANCELLED
 *
 * `FULFILLED` is the legacy "ready" value kept here only for backward
 * compatibility with orders written before the pipeline was expanded — new
 * code should treat it as equivalent to READY_FOR_PICKUP. Do not write it.
 */
export const ORDER_STATUS = z.enum([
    'PENDING_PAYMENT',
    'PAID',
    'PREPARING',
    'READY_FOR_PICKUP',
    'COMPLETED',
    'CANCELLED',
    'FULFILLED', // legacy — same UI bucket as READY_FOR_PICKUP
]);
export const FLAVOR_TYPE = z.enum(['cornet', 'pot', 'sachet']);
export const USER_TIER = z.enum(['Bronze', 'Silver', 'Gold']);
export const EXPENSE_TYPE = z.enum(['Loyer', 'Electricité', 'Salaire', 'Equipement', 'Autre']);

// --- SHARED SUB-SCHEMAS ---
const TimestampSchema = z.object({
    seconds: z.number(),
    nanoseconds: z.number()
}).or(z.date()).or(z.null()).optional();

// --- ENTITIES ---

// 1. FLAVOR (Menu Item)
// All monetary values in CENTS (Integer)
export const FlavorSchema = z.object({
    id: z.string().optional(),
    name: z.string().min(1, "Name is required"),
    description: z.string().optional(),
    price: z.number().int().nonnegative("Price must be non-negative cents"), // e.g., 500 for $5.00
    cost: z.number().int().nonnegative().optional(), // COGS in cents
    image: z.string().url().optional(),
    popular: z.boolean().default(false),
    stock: z.number().int().default(0), // Aggregated stock count (optional, derivative)
    active: z.boolean().default(true)
});
export type Flavor = z.infer<typeof FlavorSchema>;


// 2. INVENTORY BATCH (FIFO Tracking)
// 2. INVENTORY BATCH (FIFO Tracking)
export const InventoryBatchSchema = z.object({
    id: z.string().optional(),
    flavorId: z.string(),
    flavorName: z.string().optional(), // Denormalized for query ease
    qty: z.number().int().nonnegative(),
    receivedDate: TimestampSchema,
    expiryDate: TimestampSchema.optional(),
    costPerUnit: z.number().int().nonnegative().default(0), // Cents
    bin: z.string().optional() // Location
});
export type InventoryBatch = z.infer<typeof InventoryBatchSchema>;

// 2b. INVENTORY EVENT (Audit Log)
export const InventoryEventSchema = z.object({
    id: z.string().optional(),
    type: z.enum(['stow', 'pick', 'audit_adjustment', 'sale', 'waste']),
    batchId: z.string().optional(),
    flavorId: z.string().optional(),
    flavorName: z.string().optional(),
    bin: z.string().optional(),
    qty: z.number().int(), // Positive or Negative
    delta: z.number().int().optional(), // For audit adjustments
    prevQty: z.number().int().optional(),
    newQty: z.number().int().optional(),
    timestamp: TimestampSchema,
    userId: z.string().optional()
});
export type InventoryEvent = z.infer<typeof InventoryEventSchema>;


// 3. CART ITEM (Transient)
export const CartItemSchema = z.object({
    id: z.string(), // local ID
    flavorId: z.string(),
    name: z.string(),
    price: z.number().int().nonnegative(), // Cents
    type: FLAVOR_TYPE,
    quantity: z.number().int().positive(),
    image: z.string().optional()
});
export type CartItem = z.infer<typeof CartItemSchema>;


// 4. ORDER
export const OrderSchema = z.object({
    id: z.string().optional(),
    userId: z.string().default('guest'),
    items: z.array(CartItemSchema),

    // Totals (in CENTS)
    totalPrice: z.number().int().nonnegative(),
    totalCost: z.number().int().nonnegative().default(0), // COGS
    discountAmount: z.number().int().nonnegative().default(0),

    status: ORDER_STATUS.default('PENDING_PAYMENT'),
    paymentMethod: PAYMENT_METHOD,

    // Customer Info
    customerName: z.string().optional(),
    customerPhone: z.string().optional(),
    orderNumber: z.number().int().optional(), // Daily sequential: 1, 2, 3...

    // Audit Trail
    timestamp: TimestampSchema,
    source: z.enum(['pos', 'web']).default('pos'),

    // Per-stage timestamps (set when status transitions; null until then)
    paidAt: TimestampSchema,
    preparingAt: TimestampSchema,
    readyAt: TimestampSchema,
    completedAt: TimestampSchema,
    cancelledAt: TimestampSchema,
    cancelReason: z.string().optional(),

    // Payment Details
    paymentDetails: z.object({
        amountTendered: z.number().int().nonnegative().optional(), // Cents
        changeGiven: z.number().int().nonnegative().optional(),    // Cents
        provider: z.string().optional(),       // Mobile Money Provider
        phone: z.string().optional(),          // Mobile Money Phone
        last4: z.string().optional()           // Card Last 4
    }).optional()
});
export type Order = z.infer<typeof OrderSchema>;


// 5. USER (Customer/Staff)
export const UserProfileSchema = z.object({
    uid: z.string().optional(),
    email: z.string().email(),

    // Loyalty
    points: z.number().int().nonnegative().default(0),
    tier: USER_TIER.default('Bronze'),

    // Staffing
    role: z.enum(['customer', 'employee', 'manager', 'admin']).default('customer'),
    isClockedIn: z.boolean().default(false),
    isOnLunch: z.boolean().default(false),
    lastClockTime: TimestampSchema,
    monthlySalary: z.number().int().nonnegative().default(0), // Cents per month
});
export type UserProfile = z.infer<typeof UserProfileSchema>;


// 6. EXPENSE
export const ExpenseSchema = z.object({
    id: z.string().optional(),
    description: z.string().min(3),
    amount: z.number().int().positive(), // Cents
    type: EXPENSE_TYPE,
    receiptUrl: z.string().url().nullable().optional(),
    verified: z.boolean().default(false),
    timestamp: TimestampSchema,
    userId: z.string().optional() // Who recorded it
});
export type Expense = z.infer<typeof ExpenseSchema>;


// 7. CASH MOVEMENT (Payouts/Returns)
export const CashMovementSchema = z.object({
    id: z.string().optional(),
    type: z.enum(['payout', 'return']),
    amount: z.number().int().positive(), // Cents
    reason: z.string().min(3),
    timestamp: TimestampSchema,
    userId: z.string()
});
export type CashMovement = z.infer<typeof CashMovementSchema>;

// 8. SHIFT (Schedule Assignment)
export const ShiftSchema = z.object({
    id: z.string().optional(),
    userId: z.string(),
    email: z.string().email(),
    name: z.string().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // "YYYY-MM-DD"
    role: z.enum(['employee', 'manager']),
    createdBy: z.string(),
    createdAt: TimestampSchema,
    notes: z.string().optional(),
});
export type Shift = z.infer<typeof ShiftSchema>;

// Helper Types
export type TransactionResult = { success: boolean, error?: string, id?: string };
