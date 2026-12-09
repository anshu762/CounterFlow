import { describe, it, expect } from 'vitest';
import {
  PAYMENT_METHODS,
  LIMITS,
  toPaise,
  parseAmount,
  parseQuantity,
  parseRate,
  parseBillDate,
  parseBillTime,
  parsePaymentMethod,
  parsePhone,
  taxTotal,
  normalizeDraft,
  reconcile,
  confirmBillSchema,
} from '../src/modules/walkin/walkin.bill.js';

const row = (name, quantity, unitPrice, amount) => ({ name, quantity, unitPrice, amount });
const wrap = (name) => row(name, null, null, null);
const codes = (draft) => reconcile(draft).map((w) => w.code);
const draftOf = (extra) => normalizeDraft({ billDate: '14-09-2026', ...extra });

// The three real bills, as an extractor might hand them back.
const bill45108 = {
  billNo: '45108',
  billDate: '14-09-2026',
  billTime: null,
  tableNo: '34',
  serverName: 'NARENDRA',
  customerName: 'Cash',
  customerPhone: null,
  paymentMethod: null,
  items: [
    row('Adams Ale (Paani)', 1, 75, '75.00'),
    row('Aerated Drinks', 2, 125, '250.00'),
    row('Blueberry Cheese', 1, 200, '200.00'),
    wrap('Pastry'),
    row('Chicken Peshawari', 1, 655, '655.00'),
    row('Fresh Fruit Pastry', 1, 190, '190.00'),
    row('Grilled Paneer In', 1, 725, '725.00'),
    wrap('Red Wine Pepper Sauce'),
    row('Punjabi Paneer', 1, 605, '605.00'),
    wrap('Tikka'),
    row('Spinach Cheese', 1, 525, '525.00'),
    wrap('Cigar Rolls'),
    row('Tandoori Butter Roti', 4, 75, '300.00'),
  ],
  subtotal: '3525.00',
  discount: null,
  taxRate: '5%',
  tax: '160.00',
  grandTotal: '3685.00',
};

const bill45115 = {
  billNo: '45115',
  billDate: '14-09-2026',
  tableNo: '58',
  serverName: 'SUBRAT',
  customerName: 'Cash',
  items: [row('Choco Excess 1/2Kg', 1, 905, '905.00')],
  subtotal: '905.00',
  taxRate: 5,
  tax: '45.00',
  grandTotal: '950.00',
};

const bill45114 = {
  billNo: '45114',
  billDate: '14-09-2026',
  tableNo: '59',
  serverName: 'VIREN KUMAR',
  customerName: 'Cash',
  items: [row('Chocolate  Praline 1Kg', 1, 1714, '1714.00')],
  subtotal: '1714.00',
  taxRate: 5,
  tax: '86.00',
  grandTotal: '1800.00',
};

describe('money and number parsing', () => {
  it('converts rupees to whole paise without float drift', () => {
    expect(toPaise(1.005)).toBe(101);
    expect(toPaise(19.99)).toBe(1999);
    expect(toPaise(-0.4)).toBe(-40);
    expect(toPaise(0)).toBe(0);
    expect(toPaise(-0.001)).toBe(0);
  });

  it.each([
    ['Rs. 1,234.50', 1234.5],
    ['250/-', 250],
    ['\u20b9 99', 99],
    ['INR 40', 40],
    ['12.345', 12.35],
    [7, 7],
    ['10000000', 10000000],
  ])('parseAmount reads %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each([null, undefined, '', 'abc', '12abc', '-5', 20000000, NaN, true])(
    'parseAmount returns null for %s',
    (input) => {
      expect(parseAmount(input)).toBeNull();
    },
  );

  it('parseAmount allows negatives only when asked', () => {
    expect(parseAmount('-5', { allowNegative: true })).toBe(-5);
  });

  it.each([
    ['2', 2],
    ['2 pcs', 2],
    ['1.5', 1.5],
    [3, 3],
    ['1,000', 1000],
    [0.12345, 0.123],
  ])('parseQuantity reads %s', (input, expected) => {
    expect(parseQuantity(input)).toBe(expected);
  });

  it.each([0, '0', 1001, 'two', null, -1])('parseQuantity returns null for %s', (input) => {
    expect(parseQuantity(input)).toBeNull();
  });

  it('parseRate reads a printed tax rate', () => {
    expect(parseRate('5%')).toBe(5);
    expect(parseRate(5)).toBe(5);
    expect(parseRate('2.5 %')).toBe(2.5);
    expect(parseRate(150)).toBeNull();
    expect(parseRate(-1)).toBeNull();
    expect(parseRate(null)).toBeNull();
  });
});

describe('dates and times', () => {
  it.each([
    ['14-09-2026', '2026-09-14'],
    ['2026-09-14', '2026-09-14'],
    ['14/09/26', '2026-09-14'],
    ['5.1.2026', '2026-01-05'],
    ['2026-09-14T10:30:00Z', '2026-09-14'],
    ['  14-09-2026  ', '2026-09-14'],
  ])('parseBillDate reads %s', (input, expected) => {
    expect(parseBillDate(input)).toBe(expected);
  });

  it.each(['31-02-2026', '2026-13-01', '14-09-1999', 'yesterday', '', null, 20260914])(
    'parseBillDate returns null for %s',
    (input) => {
      expect(parseBillDate(input)).toBeNull();
    },
  );

  it.each([
    ['14:05', '14:05'],
    ['2:30 PM', '14:30'],
    ['12:15 am', '00:15'],
    ['12:00 PM', '12:00'],
    ['10.45', '10:45'],
    ['9:05:33', '09:05'],
  ])('parseBillTime reads %s', (input, expected) => {
    expect(parseBillTime(input)).toBe(expected);
  });

  it.each(['25:00', '13:00 pm', '9:61', '', null])('parseBillTime returns null for %s', (input) => {
    expect(parseBillTime(input)).toBeNull();
  });
});

describe('payment and phone', () => {
  it('knows four payment methods', () => {
    expect(PAYMENT_METHODS).toEqual(['cash', 'upi', 'card', 'other']);
  });

  it.each([
    ['Cash', 'cash'],
    ['CASH', 'cash'],
    ['GPay', 'upi'],
    ['Phone Pe', 'upi'],
    ['PhonePe', 'upi'],
    ['Paytm', 'upi'],
    ['Visa Debit', 'card'],
    ['Credit Card', 'card'],
    ['cheque', 'other'],
  ])('parsePaymentMethod maps %s to %s', (input, expected) => {
    expect(parsePaymentMethod(input)).toBe(expected);
  });

  it.each(['', null, 42])('parsePaymentMethod returns null for %s', (input) => {
    expect(parsePaymentMethod(input)).toBeNull();
  });

  it.each([
    ['+91 98765-43210', '+919876543210'],
    ['98765 43210', '9876543210'],
    [9876543210, '9876543210'],
  ])('parsePhone reads %s', (input, expected) => {
    expect(parsePhone(input)).toBe(expected);
  });

  it.each(['123', 'abc', '', null])('parsePhone returns null for %s', (input) => {
    expect(parsePhone(input)).toBeNull();
  });
});

describe('normalizeDraft', () => {
  it.each([[null], [undefined], ['text'], [42], [[]], [{}]])('survives %j', (input) => {
    expect(() => normalizeDraft(input)).not.toThrow();
    expect(normalizeDraft(input).items).toEqual([]);
  });

  it('gives every field as null for an empty object', () => {
    expect(normalizeDraft({})).toEqual({
      billNo: null,
      billDate: null,
      billTime: null,
      tableNo: null,
      serverName: null,
      customerName: null,
      customerPhone: null,
      paymentMethod: null,
      items: [],
      subtotal: null,
      discount: null,
      taxRate: null,
      tax: null,
      cgst: null,
      sgst: null,
      serviceCharge: null,
      roundOff: null,
      grandTotal: null,
    });
  });

  it('moves a payment word out of the customer name', () => {
    const a = normalizeDraft({ customerName: 'Cash' });
    expect(a.customerName).toBeNull();
    expect(a.paymentMethod).toBe('cash');
    const b = normalizeDraft({ customerName: 'Cash', paymentMethod: 'UPI' });
    expect(b.customerName).toBeNull();
    expect(b.paymentMethod).toBe('upi');
  });

  it('keeps a real customer name', () => {
    const d = normalizeDraft({ customerName: 'Ravi Kumar', paymentMethod: 'card' });
    expect(d.customerName).toBe('Ravi Kumar');
    expect(d.paymentMethod).toBe('card');
  });

  it('derives a missing amount from quantity and price', () => {
    const d = normalizeDraft({ items: [{ name: 'Tea', quantity: 2, unitPrice: 30 }] });
    expect(d.items).toEqual([{ name: 'Tea', quantity: 2, unitPrice: 30, amount: 60 }]);
  });

  it('derives a missing unit price from amount and quantity', () => {
    const d = normalizeDraft({ items: [{ name: 'Tea', quantity: 4, amount: '100' }] });
    expect(d.items).toEqual([{ name: 'Tea', quantity: 4, unitPrice: 25, amount: 100 }]);
  });

  it('accepts qty, rate and total as item keys', () => {
    const d = normalizeDraft({ items: [{ name: 'Tea', qty: '2', rate: '30', total: '60' }] });
    expect(d.items).toEqual([{ name: 'Tea', quantity: 2, unitPrice: 30, amount: 60 }]);
  });

  it('joins a wrapped item name onto the row above', () => {
    const d = normalizeDraft({ items: [row('Blueberry Cheese', 1, 200, 200), wrap('Pastry')] });
    expect(d.items).toEqual([
      { name: 'Blueberry Cheese Pastry', quantity: 1, unitPrice: 200, amount: 200 },
    ]);
  });

  it('keeps a text-only row when there is nothing above it', () => {
    const d = normalizeDraft({ items: [wrap('Notes')] });
    expect(d.items).toEqual([{ name: 'Notes', quantity: null, unitPrice: null, amount: null }]);
  });

  it('drops rows with nothing in them', () => {
    const d = normalizeDraft({
      items: [{}, { name: '   ' }, null, 'text', { name: '', quantity: 'x' }],
    });
    expect(d.items).toEqual([]);
  });

  it('keeps a row that has numbers but no name', () => {
    const d = normalizeDraft({ items: [{ quantity: 1, unitPrice: 10, amount: 10 }] });
    expect(d.items).toEqual([{ name: null, quantity: 1, unitPrice: 10, amount: 10 }]);
  });

  it('caps the item list', () => {
    const items = Array.from({ length: LIMITS.items + 20 }, (_, i) => row(`Item ${i}`, 1, 10, 10));
    expect(normalizeDraft({ items }).items).toHaveLength(LIMITS.items);
  });

  it('reads a negative discount as a positive one and drops a silly round off', () => {
    expect(normalizeDraft({ discount: '-50.00' }).discount).toBe(50);
    expect(normalizeDraft({ discount: 'Rs. 10' }).discount).toBe(10);
    expect(normalizeDraft({ roundOff: '-0.40' }).roundOff).toBe(-0.4);
    expect(normalizeDraft({ roundOff: '5000' }).roundOff).toBeNull();
  });

  it('trims, truncates and stringifies text fields', () => {
    const d = normalizeDraft({ customerName: 'a'.repeat(200), billNo: 45108, tableNo: ' 7 ' });
    expect(d.customerName).toHaveLength(LIMITS.customerName);
    expect(d.billNo).toBe('45108');
    expect(d.tableNo).toBe('7');
  });

  it('turns unreadable values into null', () => {
    const d = normalizeDraft({
      billDate: 'sometime',
      billTime: 'late',
      grandTotal: 'n/a',
      customerPhone: '12',
    });
    expect(d.billDate).toBeNull();
    expect(d.billTime).toBeNull();
    expect(d.grandTotal).toBeNull();
    expect(d.customerPhone).toBeNull();
  });
});

describe('taxTotal', () => {
  it('uses the single tax line first', () => {
    expect(taxTotal({ tax: 10, cgst: 1, sgst: 1 })).toBe(10);
  });

  it('adds CGST and SGST when there is no single line', () => {
    expect(taxTotal({ tax: null, cgst: 2.5, sgst: 2.5 })).toBe(5);
  });

  it('is null when no tax is printed', () => {
    expect(taxTotal({})).toBeNull();
  });
});

describe('reconcile', () => {
  it('flags a bill with no items and no total', () => {
    expect(codes(normalizeDraft({}))).toEqual(['NO_ITEMS', 'NO_TOTAL']);
  });

  it('flags an item whose amount is not quantity x price', () => {
    const w = reconcile(draftOf({ items: [row('Tea', 2, 30, 70)], subtotal: 70, grandTotal: 70 }));
    expect(w.map((x) => x.code)).toEqual(['ITEM_AMOUNT_MISMATCH']);
    expect(w[0].index).toBe(0);
    expect(w[0].message).toContain('Item 1');
  });

  it('flags a sub total that differs from the items', () => {
    const d = draftOf({ items: [row('Tea', 2, 30, 60)], subtotal: 100, grandTotal: 100 });
    expect(codes(d)).toEqual(['ITEMS_SUBTOTAL_MISMATCH']);
  });

  it('flags a grand total that does not match items plus tax', () => {
    const w = reconcile(normalizeDraft({ ...bill45108, grandTotal: '3585.00' }));
    expect(w.map((x) => x.code)).toEqual(['TOTAL_MISMATCH']);
    expect(w[0].message).toContain('3585.00');
    expect(w[0].message).toContain('3685.00');
  });

  it('accepts a bill where the prices already include tax', () => {
    const d = draftOf({
      items: [row('Tea', 2, 50, 100), row('Cake', 1, 200, 200)],
      subtotal: 300,
      taxRate: 5,
      tax: '14.29',
      grandTotal: 300,
    });
    expect(codes(d)).toEqual([]);
  });

  it('accepts a discount taken off the sub total', () => {
    const d = draftOf({
      items: [row('Tea', 2, 100, 200)],
      discount: 20,
      subtotal: 200,
      grandTotal: 180,
    });
    expect(codes(d)).toEqual([]);
  });

  it('accepts a sub total that is already after the discount', () => {
    const d = draftOf({
      items: [row('Tea', 2, 100, 200)],
      discount: 20,
      subtotal: 180,
      grandTotal: 180,
    });
    expect(codes(d)).toEqual([]);
  });

  it('allows up to 50 paise of rounding when no round off is printed', () => {
    const d = draftOf({
      items: [row('Tea', 1, 100, 100)],
      subtotal: 100,
      tax: '5.25',
      grandTotal: 105,
    });
    expect(codes(d)).toEqual([]);
  });

  it('accepts a printed round off that reconciles the total', () => {
    const d = draftOf({
      items: [row('Tea', 1, 100, 100)],
      subtotal: 100,
      tax: '5.25',
      roundOff: '-0.25',
      grandTotal: 105,
    });
    expect(codes(d)).toEqual([]);
  });

  it('is strict when a round off is printed', () => {
    const d = draftOf({
      items: [row('Tea', 1, 100, 100)],
      subtotal: 100,
      tax: '5.25',
      roundOff: '0.00',
      grandTotal: 105,
    });
    expect(codes(d)).toEqual(['TOTAL_MISMATCH']);
  });

  it('flags a total more than 50 paise away with no round off', () => {
    const d = draftOf({
      items: [row('Tea', 1, 100, 100)],
      subtotal: 100,
      tax: '5.25',
      grandTotal: 106,
    });
    expect(codes(d)).toEqual(['TOTAL_MISMATCH']);
  });

  it('skips checks it cannot do when item amounts are missing', () => {
    const d = draftOf({ items: [{ name: 'Tea', quantity: 2 }], subtotal: 60, grandTotal: 60 });
    expect(codes(d)).toEqual([]);
  });
});

describe('the three real bills', () => {
  it('reads bill 45108 (nine lines, wrapped names, Cash)', () => {
    const d = normalizeDraft(bill45108);
    expect(d).toMatchObject({
      billNo: '45108',
      billDate: '2026-09-14',
      billTime: null,
      tableNo: '34',
      serverName: 'NARENDRA',
      customerName: null,
      paymentMethod: 'cash',
      subtotal: 3525,
      taxRate: 5,
      tax: 160,
      grandTotal: 3685,
    });
    expect(d.items.map((i) => i.name)).toEqual([
      'Adams Ale (Paani)',
      'Aerated Drinks',
      'Blueberry Cheese Pastry',
      'Chicken Peshawari',
      'Fresh Fruit Pastry',
      'Grilled Paneer In Red Wine Pepper Sauce',
      'Punjabi Paneer Tikka',
      'Spinach Cheese Cigar Rolls',
      'Tandoori Butter Roti',
    ]);
    expect(d.items.reduce((sum, i) => sum + i.quantity, 0)).toBe(13);
    expect(d.items[1]).toEqual({
      name: 'Aerated Drinks',
      quantity: 2,
      unitPrice: 125,
      amount: 250,
    });
  });

  it('reads bill 45115', () => {
    const d = normalizeDraft(bill45115);
    expect(d).toMatchObject({
      billNo: '45115',
      tableNo: '58',
      serverName: 'SUBRAT',
      paymentMethod: 'cash',
      tax: 45,
      grandTotal: 950,
    });
    expect(d.items).toEqual([
      { name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 },
    ]);
  });

  it('reads bill 45114 and collapses the double space in the name', () => {
    const d = normalizeDraft(bill45114);
    expect(d).toMatchObject({
      billNo: '45114',
      tableNo: '59',
      serverName: 'VIREN KUMAR',
      tax: 86,
      grandTotal: 1800,
    });
    expect(d.items[0].name).toBe('Chocolate Praline 1Kg');
  });

  it.each([
    ['45108', bill45108],
    ['45115', bill45115],
    ['45114', bill45114],
  ])('bill %s has no warnings and staff can save it as read', (_no, bill) => {
    const d = normalizeDraft(bill);
    expect(reconcile(d)).toEqual([]);
    const result = confirmBillSchema.safeParse(d);
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });
});

describe('confirmBillSchema', () => {
  const valid = {
    billNo: '45115',
    billDate: '2026-09-14',
    billTime: null,
    tableNo: '58',
    serverName: 'SUBRAT',
    customerName: null,
    customerPhone: null,
    paymentMethod: 'cash',
    items: [{ name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 }],
    subtotal: 905,
    discount: null,
    taxRate: 5,
    tax: 45,
    cgst: null,
    sgst: null,
    serviceCharge: null,
    roundOff: null,
    grandTotal: 950,
  };
  const attempt = (patch) => confirmBillSchema.safeParse({ ...valid, ...patch });

  it('accepts a complete bill', () => {
    const r = attempt({});
    expect(r.success).toBe(true);
    expect(r.data.grandTotal).toBe(950);
    expect(r.data.customerName).toBeNull();
  });

  it('accepts the minimum: date, one item and a total', () => {
    const r = confirmBillSchema.safeParse({
      billDate: '2026-09-14',
      items: [{ name: 'Tea', quantity: 1, unitPrice: 30, amount: 30 }],
      grandTotal: 30,
    });
    expect(r.success).toBe(true);
    expect(r.data.billNo ?? null).toBeNull();
    expect(r.data.subtotal ?? null).toBeNull();
    expect(r.data.paymentMethod ?? null).toBeNull();
  });

  it('rounds money to 2 places and quantity to 3', () => {
    const r = attempt({
      grandTotal: 10.456,
      items: [{ name: 'Tea', quantity: 0.12345, unitPrice: 1.234, amount: 0.152 }],
    });
    expect(r.data.grandTotal).toBe(10.46);
    expect(r.data.items[0]).toEqual({
      name: 'Tea',
      quantity: 0.123,
      unitPrice: 1.23,
      amount: 0.15,
    });
  });

  it('trims text and turns blanks into null', () => {
    const r = attempt({
      customerName: ' Ravi ',
      billNo: '  ',
      customerPhone: '',
      billTime: '',
      tableNo: '  12 ',
    });
    expect(r.success).toBe(true);
    expect(r.data.customerName).toBe('Ravi');
    expect(r.data.billNo).toBeNull();
    expect(r.data.customerPhone).toBeNull();
    expect(r.data.billTime).toBeNull();
    expect(r.data.tableNo).toBe('12');
  });

  it.each([
    ['a missing date', { billDate: undefined }],
    ['a day-first date', { billDate: '14-09-2026' }],
    ['an impossible date', { billDate: '2026-02-30' }],
    ['no items', { items: [] }],
    ['101 items', { items: Array.from({ length: 101 }, () => valid.items[0]) }],
    ['a zero quantity', { items: [{ ...valid.items[0], quantity: 0 }] }],
    ['a negative amount', { items: [{ ...valid.items[0], amount: -1 }] }],
    ['a blank item name', { items: [{ ...valid.items[0], name: '  ' }] }],
    ['no grand total', { grandTotal: undefined }],
    ['a negative grand total', { grandTotal: -5 }],
    ['a bad phone', { customerPhone: '12' }],
    ['a bad time', { billTime: '25:00' }],
    ['an unknown payment method', { paymentMethod: 'bitcoin' }],
    ['a huge round off', { roundOff: 2000 }],
    ['an extra field', { extra: 1 }],
    ['text instead of a number', { subtotal: 'abc' }],
    ['an extra item field', { items: [{ ...valid.items[0], sku: 'x' }] }],
  ])('rejects %s', (_label, patch) => {
    expect(attempt(patch).success).toBe(false);
  });
});
