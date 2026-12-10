import { describe, expect, it } from 'vitest';
import {
  businessDateToday,
  draftToForm,
  formToPayload,
  formatBillDate,
  formatMoney,
  guessType,
  isValidIsoDate,
  itemsTotal,
  parseAmount,
  planUpload,
  validateForm,
} from '../src/lib/walkin';

const DRAFT = {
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
  taxRate: null,
  tax: 45,
  cgst: null,
  sgst: null,
  serviceCharge: null,
  roundOff: null,
  grandTotal: 950,
};

describe('dates', () => {
  it('formats a bill date', () => {
    expect(formatBillDate('2026-09-14')).toBe('14 Sep 2026');
    expect(formatBillDate('')).toBe('');
    expect(formatBillDate(null)).toBe('');
    expect(formatBillDate('garbage')).toBe('garbage');
  });

  it('uses the Kolkata date, not the browser date', () => {
    expect(businessDateToday(new Date('2026-09-14T10:00:00Z'))).toBe('2026-09-14');
    expect(businessDateToday(new Date('2026-09-14T20:00:00Z'))).toBe('2026-09-15');
  });

  it('validates real calendar dates only', () => {
    expect(isValidIsoDate('2026-09-14')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('14-09-2026')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
  });
});

describe('numbers', () => {
  it('parses amounts', () => {
    expect(parseAmount(' 1,250.50 ')).toBe(1250.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount('abc')).toBeNaN();
  });

  it('formats money or a dash', () => {
    const fmt = (n) => `Rs ${n}`;
    expect(formatMoney(950, fmt)).toBe('Rs 950');
    expect(formatMoney('950.5', fmt)).toBe('Rs 950.5');
    expect(formatMoney(null, fmt)).toBe('-');
    expect(formatMoney('x', fmt)).toBe('-');
  });
});

describe('form conversion', () => {
  it('turns a draft into a payload with nothing lost or invented', () => {
    expect(formToPayload(draftToForm(DRAFT))).toEqual(DRAFT);
  });

  it('adds the photo reference only when there is one', () => {
    const image = { url: 'https://res.cloudinary.com/x/a.jpg', publicId: 'walkin-bills/a' };
    expect(formToPayload(draftToForm(DRAFT), image).image).toEqual(image);
    expect('image' in formToPayload(draftToForm(DRAFT))).toBe(false);
  });

  it('starts an empty draft with one blank item row', () => {
    const form = draftToForm({});
    expect(form.items).toHaveLength(1);
    expect(form.billNo).toBe('');
  });

  it('works out a missing amount or price and drops blank rows', () => {
    const form = draftToForm(DRAFT);
    form.items = [
      { key: 'a', name: 'Tea', quantity: '2', unitPrice: '10', amount: '' },
      { key: 'b', name: 'Cake', quantity: '4', unitPrice: '', amount: '100' },
      { key: 'c', name: '', quantity: '1', unitPrice: '', amount: '' },
    ];
    expect(formToPayload(form).items).toEqual([
      { name: 'Tea', quantity: 2, unitPrice: 10, amount: 20 },
      { name: 'Cake', quantity: 4, unitPrice: 25, amount: 100 },
    ]);
    expect(itemsTotal(form.items)).toBe(120);
  });
});

describe('validateForm', () => {
  it('accepts a good draft', () => {
    expect(validateForm(draftToForm(DRAFT)).ok).toBe(true);
  });

  it('flags every missing required field on an empty form', () => {
    const { ok, errors } = validateForm(draftToForm({}));
    expect(ok).toBe(false);
    expect(Object.keys(errors).sort()).toEqual(['billDate', 'billNo', 'grandTotal', 'items']);
  });

  it('flags bad numbers and bad item rows', () => {
    const form = draftToForm(DRAFT);
    form.tax = 'abc';
    form.discount = '-5';
    form.taxRate = '150';
    form.items = [{ key: 'r1', name: 'Tea', quantity: '0', unitPrice: '10', amount: '' }];
    const { ok, errors, rows } = validateForm(form);
    expect(ok).toBe(false);
    expect(errors.tax).toBe('Enter a number.');
    expect(errors.discount).toBeDefined();
    expect(errors.taxRate).toBeDefined();
    expect(rows.r1).toBe('Quantity must be more than 0.');
  });

  it('allows a negative round off', () => {
    const form = draftToForm(DRAFT);
    form.roundOff = '-0.4';
    expect(validateForm(form).ok).toBe(true);
  });
});

describe('uploads', () => {
  it('guesses the type from the name when the browser gives none', () => {
    expect(guessType({ type: 'image/png', name: 'a.png' })).toBe('image/png');
    expect(guessType({ type: '', name: 'BILL.JPG' })).toBe('image/jpeg');
    expect(guessType({ type: '', name: 'bill.heic' })).toBe('');
  });

  it('plans send, resize or refuse', () => {
    const max = 1000;
    expect(planUpload({ type: 'image/jpeg', size: 900 }, max)).toBe('send');
    expect(planUpload({ type: 'image/jpeg', size: 1000 }, max)).toBe('send');
    expect(planUpload({ type: 'image/webp', size: 1001 }, max)).toBe('resize');
    expect(planUpload({ type: 'image/heic', size: 10 }, max)).toBe('unsupported');
    expect(planUpload({ type: '', size: 10 }, max)).toBe('unsupported');
  });
});