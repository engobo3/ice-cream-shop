// Display helpers shared by the kitchen queue (KitchenOrders) and its tests.
// Kept outside the page component so the page file only exports a component
// (required for Vite fast refresh).

/**
 * Anything an order's `timestamp` field may hold at runtime: the Firestore
 * Timestamp class (has `toDate()`), a plain `{ seconds }` object after JSON
 * serialization, a Date, or nothing at all.
 */
export type TimestampLike =
    | { toDate: () => Date }
    | { seconds: number }
    | Date
    | null
    | undefined;

function toDate(timestamp: TimestampLike): Date | null {
    if (!timestamp) return null;
    if (timestamp instanceof Date) return timestamp;
    if ('toDate' in timestamp && typeof timestamp.toDate === 'function') return timestamp.toDate();
    if ('seconds' in timestamp && typeof timestamp.seconds === 'number') return new Date(timestamp.seconds * 1000);
    return null;
}

export function formatTime(timestamp: TimestampLike): string {
    const date = toDate(timestamp);
    if (!date) return '';
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function minutesAgo(timestamp: TimestampLike): number {
    const date = toDate(timestamp);
    if (!date) return 0;
    return Math.floor((Date.now() - date.getTime()) / 60000);
}

export function cleanPhone(phone: string): string {
    return phone.replace(/[\s\-().+]/g, '');
}

export function buildWhatsAppUrl(phone: string, orderNumber?: number): string {
    const cleaned = cleanPhone(phone);
    // Add DRC country code if not present
    const fullNumber = cleaned.startsWith('243') ? cleaned : `243${cleaned}`;
    const message = encodeURIComponent(
        `Bonjour! Votre commande SCOOPS${orderNumber ? ` n°${orderNumber}` : ''} est prête. Venez la récupérer!`
    );
    return `https://wa.me/${fullNumber}?text=${message}`;
}
