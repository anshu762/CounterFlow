// Walk-in bill model. Turns whatever the extractor (or staff) provides into a clean,
// checked draft. Pure code, no I/O. Amounts are rupees exactly as printed on the bill:
// tax is never recomputed here, a mismatch only produces a warning.
import { z } from 'zod';

export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'other'];

export const LIMITS = {
  items: 100,
  name: 120,
  billNo: 40,
  tableNo: 20,
  customerName: 80,
  serverName: 80,
  maxMoney: 10000000,
  maxQuantity: 1000,
};

const TOLERANCE_PAISE = 5;
// "Grand Total (Rounded)" bills: when no round-off line is printed, allow up to 50 paise.
const ROUNDING_TOLERANCE_PAISE = 50;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const pad = (n) => String(n).padStart(2, '0');

export function toPaise(rupees) {
  const paise = Math.round(Math.abs(rupees) * 100 + 1e-7);
  if (paise === 0) return 0;
  return rupees < 0 ? -paise : paise;
}

const round2 = (n) => toPaise(n) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;

// ---------- text ----------

function cleanText(value, max) {
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = Array.from(String(value), (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : ch;
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.slice(0, max).trim() : null;
}

// ---------- numbers ----------

const NUMBER_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)$/;
const QTY_RE = /^(\d+\.?\d*|\.\d+)\s*(?:x|pcs?|nos?)?$/i;

function cleanNumber(text) {
  return text
    .replace(/\u20b9/g, '')
    .replace(/\brs\.?/gi, '')
    .replace(/\binr\b/gi, '')
    .replace(/\/-\s*$/, '')
    .replace(/[,\s]/g, '');
}

export function parseAmount(value, { allowNegative = false } = {}) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const text = cleanNumber(value);
    if (!NUMBER_RE.test(text)) return null;
    n = Number(text);
  } else {
    return null;
  }
  if (!Number.isFinite(n)) return null;
  if (n < 0 && !allowNegative) return null;
  if (Math.abs(n) > LIMITS.maxMoney) return null;
  return round2(n);
}

export function parseQuantity(value) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const match = QTY_RE.exec(value.replace(/,/g, '').trim());
    if (!match) return null;
    n = Number(match[1]);
  } else {
    return null;
  }
  if (!Number.isFinite(n)) return null;
  const q = round3(n);
  if (q <= 0 || q > LIMITS.maxQuantity) return null;
  return q;
}

export function parseRate(value) {
  const input = typeof value === 'string' ? value.replace(/%/g, '') : value;
  const n = parseAmount(input);
  if (n === null || n > 100) return null;
  return n;
}

// ---------- dates and times ----------

const ISO_DATE_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/;
const DAY_FIRST_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[\sT,].*)?$/;
const TIME_RE = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?$/i;

function splitDate(text) {
  let match = ISO_DATE_RE.exec(text);
  if (match) return { y: Number(match[1]), mo: Number(match[2]), d: Number(match[3]) };
  match = DAY_FIRST_RE.exec(text);
  if (!match) return null;
  const year = Number(match[3]);
  return {
    y: match[3].length === 2 ? year + 2000 : year,
    mo: Number(match[2]),
    d: Number(match[1]),
  };
}

// Returns YYYY-MM-DD or null. Numeric dates are read day-first (India).
export function parseBillDate(value) {
  if (typeof value !== 'string') return null;
  const parts = splitDate(value.trim());
  if (!parts) return null;
  const { y, mo, d } = parts;
  if (y < 2000 || y > 2100) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return `${y}-${pad(mo)}-${pad(d)}`;
}

function hour24(hour, meridiem) {
  if (!meridiem) return hour <= 23 ? hour : null;
  if (hour < 1 || hour > 12) return null;
  return meridiem === 'am' ? hour % 12 : (hour % 12) + 12;
}

// Returns HH:MM (24h) or null.
export function parseBillTime(value) {
  if (typeof value !== 'string') return null;
  const match = TIME_RE.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  const hour = hour24(Number(match[1]), match[3] ? match[3].toLowerCase() : null);
  if (hour === null) return null;
  return `${pad(hour)}:${pad(minutes)}`;
}

// ---------- payment and phone ----------

const UPI_RE = /\b(upi|gpay|google\s?pay|phone\s?pe|phonepe|paytm|bhim|qr)\b/;
const CARD_RE = /\b(card|visa|mastercard|rupay|debit|credit|pos)\b/;
const PAYMENT_WORD_RE =
  /^(cash|upi|card|gpay|google pay|phonepe|phone pe|paytm|bhim|debit card|credit card|online)$/i;
const PHONE_RE = /^\+?\d{7,15}$/;

export function parsePaymentMethod(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (!text) return null;
  if (/\bcash\b/.test(text)) return 'cash';
  if (UPI_RE.test(text)) return 'upi';
  if (CARD_RE.test(text)) return 'card';
  return 'other';
}

export function parsePhone(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).replace(/[\s().-]/g, '');
  return PHONE_RE.test(text) ? text : null;
}

// ---------- draft ----------

function fillGaps({ quantity, unitPrice, amount }) {
  if (amount === null && quantity !== null && unitPrice !== null) {
    const product = round2(quantity * unitPrice);
    amount = product <= LIMITS.maxMoney ? product : null;
  } else if (unitPrice === null && amount !== null && quantity !== null) {
    unitPrice = round2(amount / quantity);
  }
  return { quantity, unitPrice, amount };
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  for (const raw of rawItems) {
    if (!isObject(raw)) continue;
    const name = cleanText(raw.name, LIMITS.name);
    const { quantity, unitPrice, amount } = fillGaps({
      quantity: parseQuantity(raw.quantity ?? raw.qty),
      unitPrice: parseAmount(raw.unitPrice ?? raw.rate ?? raw.price),
      amount: parseAmount(raw.amount ?? raw.total),
    });
    const hasNumbers = quantity !== null || unitPrice !== null || amount !== null;
    if (!hasNumbers) {
      if (!name) continue;
      // A line with only text continues the item name above it (wrapped name).
      const previous = out[out.length - 1];
      if (previous && previous.name) {
        previous.name = `${previous.name} ${name}`.slice(0, LIMITS.name).trim();
        continue;
      }
    }
    out.push({ name, quantity, unitPrice, amount });
  }
  return out.slice(0, LIMITS.items);
}

function parseDiscount(value) {
  const n = parseAmount(value, { allowNegative: true });
  return n === null ? null : Math.abs(n);
}

// Lenient: never throws. Anything unreadable becomes null for staff to fill in.
export function normalizeDraft(raw) {
  const src = isObject(raw) ? raw : {};
  let paymentMethod = parsePaymentMethod(src.paymentMethod);
  let customerName = cleanText(src.customerName, LIMITS.customerName);
  // Some POS bills print "Name:Cash": that is the payment mode, not a customer.
  if (customerName && PAYMENT_WORD_RE.test(customerName)) {
    paymentMethod = paymentMethod ?? parsePaymentMethod(customerName);
    customerName = null;
  }
  const roundOff = parseAmount(src.roundOff, { allowNegative: true });
  return {
    billNo: cleanText(src.billNo, LIMITS.billNo),
    billDate: parseBillDate(src.billDate),
    billTime: parseBillTime(src.billTime),
    tableNo: cleanText(src.tableNo, LIMITS.tableNo),
    serverName: cleanText(src.serverName, LIMITS.serverName),
    customerName,
    customerPhone: parsePhone(src.customerPhone),
    paymentMethod,
    items: normalizeItems(src.items),
    subtotal: parseAmount(src.subtotal),
    discount: parseDiscount(src.discount),
    taxRate: parseRate(src.taxRate),
    tax: parseAmount(src.tax),
    cgst: parseAmount(src.cgst),
    sgst: parseAmount(src.sgst),
    serviceCharge: parseAmount(src.serviceCharge),
    roundOff: roundOff !== null && Math.abs(roundOff) <= 1000 ? roundOff : null,
    grandTotal: parseAmount(src.grandTotal),
  };
}

// The tax amount as printed: the single tax line, else CGST + SGST, else null.
export function taxTotal(draft) {
  if (isNum(draft.tax)) return draft.tax;
  if (isNum(draft.cgst) || isNum(draft.sgst)) {
    return round2((isNum(draft.cgst) ? draft.cgst : 0) + (isNum(draft.sgst) ? draft.sgst : 0));
  }
  return null;
}

// ---------- checks (warnings only, never blocking) ----------

const near = (a, b, tolerance = TOLERANCE_PAISE) => Math.abs(a - b) <= tolerance;
const money = (n) => n.toFixed(2);
const paiseOf = (v, fallback) => (isNum(v) ? toPaise(v) : fallback);

export function reconcile(draft) {
  const d = draft ?? {};
  const warnings = [];
  const items = Array.isArray(d.items) ? d.items : [];

  if (items.length === 0) {
    warnings.push({ code: 'NO_ITEMS', message: 'No items were found on the bill.' });
  }

  items.forEach((item, index) => {
    if (isNum(item.quantity) && isNum(item.unitPrice) && isNum(item.amount)) {
      const expected = toPaise(item.quantity * item.unitPrice);
      if (!near(expected, toPaise(item.amount))) {
        warnings.push({
          code: 'ITEM_AMOUNT_MISMATCH',
          index,
          message: `Item ${index + 1}: ${item.quantity} x ${money(item.unitPrice)} is ${money(expected / 100)} but the bill shows ${money(item.amount)}.`,
        });
      }
    }
  });

  const itemsPaise =
    items.length > 0 && items.every((item) => isNum(item.amount))
      ? items.reduce((sum, item) => sum + toPaise(item.amount), 0)
      : null;
  const subtotalPaise = paiseOf(d.subtotal, null);
  const discountPaise = paiseOf(d.discount, 0);

  if (subtotalPaise !== null && itemsPaise !== null) {
    // The printed sub total may be before or after the discount.
    const ok = near(itemsPaise, subtotalPaise) || near(itemsPaise - discountPaise, subtotalPaise);
    if (!ok) {
      warnings.push({
        code: 'ITEMS_SUBTOTAL_MISMATCH',
        message: `The items add up to ${money(itemsPaise / 100)} but the sub total shows ${money(subtotalPaise / 100)}.`,
      });
    }
  }

  if (!isNum(d.grandTotal)) {
    warnings.push({ code: 'NO_TOTAL', message: 'No grand total was found on the bill.' });
  } else {
    const basePaise = subtotalPaise ?? itemsPaise;
    if (basePaise !== null) {
      const grandPaise = toPaise(d.grandTotal);
      const tax = taxTotal(d);
      const taxPaise = tax === null ? 0 : toPaise(tax);
      const extraPaise = paiseOf(d.serviceCharge, 0);
      const roundPaise = paiseOf(d.roundOff, 0);
      const tolerance = isNum(d.roundOff) ? TOLERANCE_PAISE : ROUNDING_TOLERANCE_PAISE;
      // tax on top, tax already in the prices, and the same two with the discount
      // already taken off the printed sub total.
      const candidates = [
        basePaise - discountPaise + extraPaise + taxPaise + roundPaise,
        basePaise - discountPaise + extraPaise + roundPaise,
        basePaise + extraPaise + taxPaise + roundPaise,
        basePaise + extraPaise + roundPaise,
      ];
      if (!candidates.some((c) => near(c, grandPaise, tolerance))) {
        warnings.push({
          code: 'TOTAL_MISMATCH',
          message: `The total on the bill (${money(grandPaise / 100)}) does not match the items and tax (${money(candidates[0] / 100)}).`,
        });
      }
    }
  }

  return warnings;
}

// ---------- what staff submit after reviewing ----------

const nullable = (schema) => schema.nullish().transform((v) => v ?? null);
const blankToNull = (v) => (v === '' ? null : v);

const optText = (max) => nullable(z.string().trim().max(max)).transform(blankToNull);

const rupees = z
  .number()
  .min(0, 'Amount cannot be negative')
  .max(LIMITS.maxMoney, 'Amount is too large')
  .transform(round2);

const itemSchema = z.strictObject({
  name: z.string().trim().min(1, 'Item name is required').max(LIMITS.name),
  quantity: z
    .number()
    .gt(0, 'Quantity must be more than 0')
    .max(LIMITS.maxQuantity, 'Quantity is too large')
    .transform(round3),
  unitPrice: rupees,
  amount: rupees,
});

export const confirmBillSchema = z.strictObject({
  billNo: optText(LIMITS.billNo),
  billDate: z.string().refine((s) => parseBillDate(s) === s, 'Enter a valid date (YYYY-MM-DD)'),
  billTime: nullable(
    z
      .string()
      .trim()
      .refine((s) => s === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), 'Enter a time like 14:30'),
  ).transform(blankToNull),
  tableNo: optText(LIMITS.tableNo),
  serverName: optText(LIMITS.serverName),
  customerName: optText(LIMITS.customerName),
  customerPhone: nullable(
    z
      .string()
      .trim()
      .refine((s) => s === '' || PHONE_RE.test(s), 'Enter a valid phone number'),
  ).transform(blankToNull),
  paymentMethod: nullable(z.enum(PAYMENT_METHODS)),
  items: z
    .array(itemSchema)
    .min(1, 'Add at least one item')
    .max(LIMITS.items, `A bill can have at most ${LIMITS.items} items`),
  subtotal: nullable(rupees),
  discount: nullable(rupees),
  taxRate: nullable(z.number().min(0).max(100).transform(round2)),
  tax: nullable(rupees),
  cgst: nullable(rupees),
  sgst: nullable(rupees),
  serviceCharge: nullable(rupees),
  roundOff: nullable(z.number().min(-1000).max(1000).transform(round2)),
  grandTotal: rupees,
});
