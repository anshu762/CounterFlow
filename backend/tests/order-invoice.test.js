import { describe, it, expect } from 'vitest';
import { buildInvoice } from '../src/modules/orders/orders.invoice.js';

const line = (over) => ({
  name: 'Item',
  variantLabel: null,
  isVeg: true,
  quantity: 1,
  unitPrice: 100,
  gstPercent: 5,
  lineSubtotal: 100,
  lineGst: 5,
  lineTotal: 105,
  note: null,
  ...over,
});

const order = {
  id: 'o-1',
  billNo: 42,
  businessDate: '2025-03-10',
  placedAt: '2025-03-10T08:00:00.000Z',
  tokenNo: 7,
  status: 'completed',
  paymentStatus: 'paid',
  paidAt: '2025-03-10T08:30:00.000Z',
  subtotal: 340.17,
  gstTotal: 21.83,
  grandTotal: 362,
  pricesIncludeGst: false,
  items: [
    line({ name: 'A', unitPrice: 140.17, lineSubtotal: 140.17, lineGst: 4.83, lineTotal: 145 }),
    line({ name: 'B', gstPercent: 12, lineSubtotal: 100, lineGst: 12, lineTotal: 112 }),
    line({ name: 'C' }),
  ],
};

const cafe = {
  name: 'Test Cafe',
  phone: '+911234567890',
  address: '1 Main Road',
  city: 'Pune',
  state: 'MH',
  gstin: '27ABCDE1234F1Z5',
  billPrefix: 'TC-',
};

describe('buildInvoice', () => {
  it('shows cafe details, bill number and totals', () => {
    const invoice = buildInvoice({ order, cafe });
    expect(invoice.cafe.name).toBe('Test Cafe');
    expect(invoice.cafe.gstin).toBe('27ABCDE1234F1Z5');
    expect(invoice.cafe.email).toBeNull();
    expect(invoice.bill.billNumber).toBe('TC-42');
    expect(invoice.order.tokenNo).toBe(7);
    expect(invoice.totals).toEqual({
      currency: 'INR',
      subtotal: 340.17,
      gstTotal: 21.83,
      grandTotal: 362,
      pricesIncludeGst: false,
    });
    expect(invoice.items).toHaveLength(3);
  });

  it('uses the plain bill number when there is no prefix', () => {
    const invoice = buildInvoice({ order, cafe: { name: 'X' } });
    expect(invoice.bill.billNumber).toBe('42');
    expect(invoice.cafe.phone).toBeNull();
  });

  it('groups GST by rate and splits it into CGST and SGST in whole paise', () => {
    const { gstSummary } = buildInvoice({ order, cafe });
    expect(gstSummary).toEqual([
      { gstPercent: 5, taxableAmount: 240.17, cgst: 4.91, sgst: 4.92, totalGst: 9.83 },
      { gstPercent: 12, taxableAmount: 100, cgst: 6, sgst: 6, totalGst: 12 },
    ]);
  });

  it('keeps CGST plus SGST equal to the rate total', () => {
    for (const row of buildInvoice({ order, cafe }).gstSummary) {
      expect(Math.round((row.cgst + row.sgst) * 100)).toBe(Math.round(row.totalGst * 100));
    }
  });
});
