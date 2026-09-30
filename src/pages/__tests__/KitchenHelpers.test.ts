import { cleanPhone, buildWhatsAppUrl, minutesAgo, formatTime } from '../../utils/kitchen';

describe('KitchenOrders helpers', () => {
    describe('cleanPhone', () => {
        it('removes spaces, dashes, parens, dots, plus signs', () => {
            expect(cleanPhone('+243 (0) 99-123.4567')).toBe('2430991234567');
        });

        it('handles already clean numbers', () => {
            expect(cleanPhone('0991234567')).toBe('0991234567');
        });

        it('strips all special characters', () => {
            expect(cleanPhone('(+243) 99-123-4567')).toBe('243991234567');
        });
    });

    describe('buildWhatsAppUrl', () => {
        it('adds DRC country code 243 when not present', () => {
            const url = buildWhatsAppUrl('0991234567', 5);
            expect(url).toContain('wa.me/2430991234567');
        });

        it('does not double-add 243 when already present', () => {
            const url = buildWhatsAppUrl('243991234567', 5);
            expect(url).toContain('wa.me/243991234567');
            expect(url).not.toContain('wa.me/243243');
        });

        it('includes order number in message', () => {
            const url = buildWhatsAppUrl('0991234567', 42);
            expect(url).toContain(encodeURIComponent('n°42'));
        });

        it('works without order number', () => {
            const url = buildWhatsAppUrl('0991234567');
            expect(url).toContain('wa.me/');
            expect(url).not.toContain('n°');
        });

        it('URL-encodes French message', () => {
            const url = buildWhatsAppUrl('0991234567', 1);
            expect(url).toContain('pr%C3%AAte');
            expect(url).toContain('r%C3%A9cup%C3%A9rer');
        });
    });

    describe('minutesAgo', () => {
        it('returns 0 for null timestamp', () => {
            expect(minutesAgo(null)).toBe(0);
        });

        it('calculates minutes from Firestore timestamp object', () => {
            const fiveMinAgo = Math.floor(Date.now() / 1000) - (5 * 60);
            const result = minutesAgo({ seconds: fiveMinAgo });
            expect(result).toBeGreaterThanOrEqual(4);
            expect(result).toBeLessThanOrEqual(6);
        });

        it('calculates minutes from toDate()-style timestamp', () => {
            const tenMinAgo = new Date(Date.now() - 10 * 60000);
            const result = minutesAgo({ toDate: () => tenMinAgo });
            expect(result).toBeGreaterThanOrEqual(9);
            expect(result).toBeLessThanOrEqual(11);
        });
    });

    describe('formatTime', () => {
        it('returns empty string for null timestamp', () => {
            expect(formatTime(null)).toBe('');
        });

        it('formats Firestore timestamp', () => {
            // 2025-01-15 14:30:00 UTC
            const ts = { seconds: 1736952600 };
            const formatted = formatTime(ts);
            // Should be a time string (format depends on locale)
            expect(formatted).toMatch(/\d{1,2}:\d{2}/);
        });
    });
});
