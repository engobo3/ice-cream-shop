import { vi } from 'vitest';

import { render, screen, act } from '@testing-library/react';
import { SaleProvider, useSale } from '../SaleContext';
import { mockOnSnapshot, mockUpdateDoc, mockSetDoc } from '../../test/firebaseMocks';

beforeEach(() => { vi.clearAllMocks(); });

// Helper: simulate onSnapshot delivering a sale config
function setupSnapshot(data: Record<string, unknown> | null) {
    mockOnSnapshot.mockImplementation((_ref: unknown, cb: (snap: { exists: () => boolean; data: () => typeof data }) => void) => {
        cb({
            exists: () => data !== null,
            data: () => data,
        });
        return vi.fn(); // unsubscribe
    });
}

function TestConsumer() {
    const { sale, getDiscountedPrice } = useSale();
    return (
        <div>
            <span data-testid="active">{sale?.isActive ? 'yes' : 'no'}</span>
            <span data-testid="pct">{sale?.discountPercentage ?? 'null'}</span>
            <span data-testid="discount5">{getDiscountedPrice('$5.00')}</span>
            <span data-testid="discountNoSign">{getDiscountedPrice('10.00')}</span>
        </div>
    );
}

describe('SaleContext', () => {
    describe('getDiscountedPrice', () => {
        it('returns original price when sale is inactive', async () => {
            setupSnapshot({ isActive: false, discountPercentage: 20, message: 'Test' });

            await act(async () => {
                render(<SaleProvider><TestConsumer /></SaleProvider>);
            });

            expect(screen.getByTestId('discount5').textContent).toBe('5');
        });

        it('applies percentage discount when sale is active', async () => {
            setupSnapshot({ isActive: true, discountPercentage: 20, message: 'Promo' });

            await act(async () => {
                render(<SaleProvider><TestConsumer /></SaleProvider>);
            });

            expect(screen.getByTestId('discount5').textContent).toBe('4');
        });

        it('handles "$5.00" string format correctly', async () => {
            setupSnapshot({ isActive: true, discountPercentage: 50, message: 'Half off' });

            await act(async () => {
                render(<SaleProvider><TestConsumer /></SaleProvider>);
            });

            expect(screen.getByTestId('discount5').textContent).toBe('2.5');
        });

        it('handles "10.00" without dollar sign', async () => {
            setupSnapshot({ isActive: true, discountPercentage: 10, message: 'Promo' });

            await act(async () => {
                render(<SaleProvider><TestConsumer /></SaleProvider>);
            });

            expect(screen.getByTestId('discountNoSign').textContent).toBe('9');
        });
    });

    describe('toggleSale', () => {
        it('calls updateDoc with isActive', async () => {
            setupSnapshot({ isActive: false, discountPercentage: 10, message: 'Test' });
            mockUpdateDoc.mockResolvedValueOnce(undefined);

            let saleHook: ReturnType<typeof useSale>;
            function Grabber() { saleHook = useSale(); return null; }

            await act(async () => {
                render(<SaleProvider><Grabber /></SaleProvider>);
            });

            await act(async () => {
                await saleHook!.toggleSale(true, 25, 'New promo');
            });

            expect(mockUpdateDoc).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ isActive: true, discountPercentage: 25, message: 'New promo' })
            );
        });
    });

    describe('initialization', () => {
        it('initializes default config when document does not exist', async () => {
            mockOnSnapshot.mockImplementation((_ref: unknown, cb: (snap: { exists: () => boolean; data: () => null }) => void) => {
                cb({ exists: () => false, data: () => null });
                return vi.fn();
            });
            mockSetDoc.mockResolvedValueOnce(undefined);

            await act(async () => {
                render(<SaleProvider><TestConsumer /></SaleProvider>);
            });

            expect(mockSetDoc).toHaveBeenCalledOnce();
        });
    });

    it('throws if useSale is used outside SaleProvider', () => {
        function Bad() { useSale(); return null; }
        expect(() => render(<Bad />)).toThrow('useSale must be used within SaleProvider');
    });
});
