import { describe, it, expect } from 'vitest';
import { priceLine, priceOrder } from '../src/modules/orders/pricing.js';
import { computeEta } from '../src/modules/orders/eta.js';

describe('priceLine (prices exclude GST)', () => {
  it('adds 5% GST to a single item', () => {
    expect(priceLine({ unitPrice: 145, gstPercent: 5, quantity: 1 })).toEqual({
      lineSubtotal: 145,
      lineGst: 7.25,
      lineTotal: 152.25,
    });
  });

  it('multiplies by the quantity before taxing', () => {
    expect(priceLine({ unitPrice: 145, gstPercent: 5, quantity: 3 })).toEqual({
      lineSubtotal: 435,
      lineGst: 21.75,
      lineTotal: 456.75,
    });
  });

  it('rounds half-up to the paisa', () => {
    // 10.10 x 5% = 0.505 -> 0.51
    expect(priceLine({ unitPrice: 10.1, gstPercent: 5, quantity: 1 })).toEqual({
      lineSubtotal: 10.1,
      lineGst: 0.51,
      lineTotal: 10.61,
    });
  });

  it('is not hurt by float error (19.99 x 3)', () => {
    expect(priceLine({ unitPrice: 19.99, gstPercent: 5, quantity: 3 })).toEqual({
      lineSubtotal: 59.97,
      lineGst: 3,
      lineTotal: 62.97,
    });
  });

  it('handles 0% GST', () => {
    expect(priceLine({ unitPrice: 100, gstPercent: 0, quantity: 2 })).toEqual({
      lineSubtotal: 200,
      lineGst: 0,
      lineTotal: 200,
    });
  });
});

describe('priceLine (prices include GST)', () => {
  const opts = { pricesIncludeGst: true };

  it('takes the GST out of the listed price', () => {
    expect(priceLine({ unitPrice: 105, gstPercent: 5, quantity: 1 }, opts)).toEqual({
      lineSubtotal: 100,
      lineGst: 5,
      lineTotal: 105,
    });
  });

  it('keeps total = subtotal + gst after rounding', () => {
    const r = priceLine({ unitPrice: 100, gstPercent: 5, quantity: 1 }, opts);
    expect(r).toEqual({ lineSubtotal: 95.24, lineGst: 4.76, lineTotal: 100 });
  });
});

describe('priceOrder', () => {
  it('sums the lines and keeps the line details', () => {
    const r = priceOrder([
      { name: 'A', unitPrice: 145, gstPercent: 5, quantity: 1 },
      { name: 'B', unitPrice: 10.1, gstPercent: 5, quantity: 1 },
    ]);
    expect(r.subtotal).toBe(155.1);
    expect(r.gstTotal).toBe(7.76);
    expect(r.grandTotal).toBe(162.86);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ name: 'A', lineTotal: 152.25 });
  });

  it('always has grand total equal to subtotal plus GST, to the paisa', () => {
    const prices = [7, 12.5, 99.99, 145, 395.5, 625];
    for (const gstPercent of [0, 5, 12, 18, 28]) {
      for (const includes of [false, true]) {
        const r = priceOrder(
          prices.map((unitPrice, i) => ({ unitPrice, gstPercent, quantity: i + 1 })),
          { pricesIncludeGst: includes },
        );
        expect(Math.round(r.grandTotal * 100)).toBe(
          Math.round(r.subtotal * 100) + Math.round(r.gstTotal * 100),
        );
      }
    }
  });

  it('rejects impossible input', () => {
    const bad = (line) => () =>
      priceOrder([{ unitPrice: 10, gstPercent: 5, quantity: 1, ...line }]);
    expect(bad({ quantity: 0 })).toThrow(RangeError);
    expect(bad({ quantity: 51 })).toThrow(RangeError);
    expect(bad({ quantity: 1.5 })).toThrow(RangeError);
    expect(bad({ unitPrice: 0 })).toThrow(RangeError);
    expect(bad({ gstPercent: 29 })).toThrow(RangeError);
    expect(bad({ gstPercent: -1 })).toThrow(RangeError);
  });
});

describe('computeEta', () => {
  const now = new Date('2025-03-10T08:00:00.000Z');

  it('uses the prep time when nothing is ahead', () => {
    const r = computeEta({ prepTimes: [6], ordersAhead: 0, avgPrepSlotMinutes: 5, now });
    expect(r.etaMinutes).toBe(6);
    expect(r.estimatedReadyAt.toISOString()).toBe('2025-03-10T08:06:00.000Z');
  });

  it('uses the longest prep time plus the queue', () => {
    const r = computeEta({ prepTimes: [6, 10, 8], ordersAhead: 3, avgPrepSlotMinutes: 5, now });
    expect(r.etaMinutes).toBe(25);
    expect(r.estimatedReadyAt.toISOString()).toBe('2025-03-10T08:25:00.000Z');
  });

  it('rejects bad input', () => {
    expect(() => computeEta({ prepTimes: [], ordersAhead: 0, avgPrepSlotMinutes: 5, now })).toThrow(
      RangeError,
    );
    expect(() =>
      computeEta({ prepTimes: [5], ordersAhead: -1, avgPrepSlotMinutes: 5, now }),
    ).toThrow(RangeError);
    expect(() =>
      computeEta({ prepTimes: [5], ordersAhead: 0, avgPrepSlotMinutes: -1, now }),
    ).toThrow(RangeError);
  });
});
