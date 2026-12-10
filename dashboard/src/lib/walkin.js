// Pure helpers for the Walk-in bills pages (no React, no network), so they are easy to test.

export const PAYMENT_METHODS = [
  { value: '', label: 'Not stated' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export const PAYMENT_LABELS = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' };

export const LIST_STEP = 25;
export const LIST_MAX = 100;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EXTENSION_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const TEXT_FIELDS = [
  'billNo',
  'billDate',
  'billTime',
  'tableNo',
  'serverName',
  'customerName',
  'customerPhone',
  'paymentMethod',
];
export const MONEY_FIELDS = [
  'subtotal',
  'discount',
  'taxRate',
  'tax',
  'cgst',
  'sgst',
  'serviceCharge',
  'roundOff',
  'grandTotal',
];

const text = (value) => (value === null || value === undefined ? '' : String(value));
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

// "2026-09-14" -> "14 Sep 2026". Anything else is returned as it came.
export function formatBillDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(value));
  if (!match) return text(value);
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return text(value);
  return `${Number(match[3])} ${month} ${match[1]}`;
}

// Today in the cafe's time zone (never the browser's), as YYYY-MM-DD.
export function businessDateToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type)?.value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function isValidIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value));
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

// '' -> null, '1,250.50' -> 1250.5, 'abc' -> NaN.
export function parseAmount(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).trim().replace(/,/g, '');
  if (cleaned === '') return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : Number.NaN;
}

export function formatMoney(value, formatter) {
  if (value === null || value === undefined || value === '') return '-';
  const number = Number(value);
  return Number.isFinite(number) ? formatter(number) : '-';
}

let rowCounter = 0;
export function newRow(row = {}) {
  rowCounter += 1;
  return {
    key: `row-${rowCounter}`,
    name: text(row.name),
    quantity: text(row.quantity),
    unitPrice: text(row.unitPrice),
    amount: text(row.amount),
  };
}
export const emptyRow = () => newRow({ quantity: 1 });

export function isBlankRow(row) {
  return row.name.trim() === '' && row.unitPrice.trim() === '' && row.amount.trim() === '';
}

// A reader draft (or {}) -> the strings the form inputs hold.
export function draftToForm(draft) {
  const source = draft ?? {};
  const form = {};
  for (const name of TEXT_FIELDS) form[name] = text(source[name]);
  for (const name of MONEY_FIELDS) form[name] = text(source[name]);
  const rows = Array.isArray(source.items) ? source.items.map((item) => newRow(item)) : [];
  form.items = rows.length > 0 ? rows : [emptyRow()];
  return form;
}

// Numbers for one row. A missing amount or unit price is derived from the other two.
function readRow(row) {
  const quantity = parseAmount(row.quantity);
  let unitPrice = parseAmount(row.unitPrice);
  let amount = parseAmount(row.amount);
  if (amount === null && Number.isFinite(quantity) && Number.isFinite(unitPrice)) {
    amount = round2(quantity * unitPrice);
  }
  if (unitPrice === null && Number.isFinite(quantity) && quantity > 0 && Number.isFinite(amount)) {
    unitPrice = round2(amount / quantity);
  }
  return { name: row.name.trim(), quantity, unitPrice, amount };
}

export function itemsTotal(rows) {
  let sum = 0;
  for (const row of rows) {
    if (isBlankRow(row)) continue;
    const { amount } = readRow(row);
    if (Number.isFinite(amount)) sum += amount;
  }
  return round2(sum);
}

function rowProblem(row) {
  const { name, quantity, unitPrice, amount } = readRow(row);
  if (name === '') return 'Enter the item name.';
  if (!Number.isFinite(quantity) || quantity <= 0) return 'Quantity must be more than 0.';
  if (Number.isNaN(unitPrice) || (unitPrice !== null && unitPrice < 0)) {
    return 'Enter the price as a number, not below 0.';
  }
  if (!Number.isFinite(amount)) return 'Enter the amount.';
  if (amount < 0) return 'Amount cannot be negative.';
  return null;
}

// -> { ok, errors: { fieldName: message, items?: message }, rows: { rowKey: message } }
export function validateForm(form) {
  const errors = {};
  const rows = {};

  if (form.billNo.trim() === '') errors.billNo = 'Enter the bill number.';
  if (!isValidIsoDate(form.billDate)) errors.billDate = 'Pick the bill date.';

  for (const name of MONEY_FIELDS) {
    const value = parseAmount(form[name]);
    if (Number.isNaN(value)) {
      errors[name] = 'Enter a number.';
    } else if (value !== null && value < 0 && name !== 'roundOff') {
      errors[name] = 'This cannot be negative.';
    } else if (name === 'taxRate' && value !== null && value > 100) {
      errors[name] = 'The tax rate cannot be more than 100.';
    }
  }
  if (!errors.grandTotal && parseAmount(form.grandTotal) === null) {
    errors.grandTotal = 'Enter the grand total.';
  }

  const active = form.items.filter((row) => !isBlankRow(row));
  if (active.length === 0) errors.items = 'Add at least one item.';
  for (const row of active) {
    const problem = rowProblem(row);
    if (problem) rows[row.key] = problem;
  }

  const ok = Object.keys(errors).length === 0 && Object.keys(rows).length === 0;
  return { ok, errors, rows };
}

// The body for POST /api/admin/walkin/bills. Call only after validateForm says ok.
export function formToPayload(form, image = null) {
  const payload = {};
  for (const name of TEXT_FIELDS) {
    const value = form[name].trim();
    payload[name] = value === '' ? null : value;
  }
  for (const name of MONEY_FIELDS) {
    const value = parseAmount(form[name]);
    payload[name] = Number.isFinite(value) ? value : null;
  }
  payload.items = form.items.filter((row) => !isBlankRow(row)).map((row) => readRow(row));
  if (image) payload.image = image;
  return payload;
}

export function guessType(file) {
  if (file.type) return file.type;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name ?? '');
  return extension ? (EXTENSION_TYPES[extension[1].toLowerCase()] ?? '') : '';
}

// 'unsupported' | 'send' (as it is) | 'resize' (too big for the server)
export function planUpload({ type, size }, maxBytes) {
  if (!ACCEPTED_IMAGE_TYPES.includes(type)) return 'unsupported';
  return size <= maxBytes ? 'send' : 'resize';
}