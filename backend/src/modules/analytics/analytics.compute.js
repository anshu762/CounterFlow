import { FEEDBACK_CATEGORIES } from '../orders/orders.schemas.js';
import { eachDay, istHour } from './analytics.dates.js';

export const UNCATEGORISED = 'Uncategorised';

// Money is summed as whole paise so totals never pick up floating point noise.
export const toPaise = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const toMilli = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
};

export const normalizeName = (name) =>
  String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

// '10:20:00' -> 10. A bill saved without a time returns null.
export function hourOfTime(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : null;
}

// entries: [{ hour, paise, count }]. Highest revenue wins, then more tickets, then the earlier hour.
export function pickPeakHour(entries) {
  let best = null;
  for (const entry of entries) {
    if (entry.paise <= 0 && entry.count <= 0) continue;
    if (
      !best ||
      entry.paise > best.paise ||
      (entry.paise === best.paise &&
        (entry.count > best.count || (entry.count === best.count && entry.hour < best.hour)))
    ) {
      best = entry;
    }
  }
  return best ? best.hour : null;
}

const newDay = () => ({
  appPaise: 0,
  appOrders: 0,
  appItems: 0,
  walkinPaise: 0,
  walkinBills: 0,
  walkinMilli: 0,
  hours: new Map(),
});

function hourBucket(day, hour) {
  let bucket = day.hours.get(hour);
  if (!bucket) {
    bucket = { appPaise: 0, appOrders: 0, walkinPaise: 0, walkinBills: 0 };
    day.hours.set(hour, bucket);
  }
  return bucket;
}

function itemAcc(map, key, name, category) {
  let acc = map.get(key);
  if (!acc) {
    acc = {
      itemKey: key,
      name: String(name ?? '').trim() || 'Unnamed item',
      category: category || UNCATEGORISED,
      appQty: 0,
      appPaise: 0,
      walkinMilli: 0,
      walkinPaise: 0,
    };
    map.set(key, acc);
  }
  return acc;
}

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Turns raw rows into the rows of the four summary tables for the days from..to (inclusive).
// Input rows (all dates are IST 'YYYY-MM-DD'):
//   orders       { businessDate, placedAt, grandTotal }                      completed app orders
//   orderItems   { businessDate, itemId, name, category, quantity, lineTotal }
//   walkinBills  { billDate, billTime|null, grandTotal }                     saved = confirmed
//   walkinItems  { billDate, name, quantity, amount }
//   feedback     { businessDate, rating, category }
//   menuItems    { itemId, name, category }                                  to match walk-in names
export function buildSummaries({
  from,
  to,
  orders = [],
  orderItems = [],
  walkinBills = [],
  walkinItems = [],
  feedback = [],
  menuItems = [],
}) {
  const dates = eachDay(from, to);
  const days = new Map(dates.map((date) => [date, newDay()]));
  const itemDays = new Map(dates.map((date) => [date, new Map()]));
  const feedbackBuckets = new Map();

  const menuByName = new Map();
  for (const menuItem of [...menuItems].sort((a, b) =>
    byString(String(a.itemId), String(b.itemId)),
  )) {
    const normal = normalizeName(menuItem.name);
    if (normal && !menuByName.has(normal)) menuByName.set(normal, menuItem);
  }

  for (const order of orders) {
    const day = days.get(order.businessDate);
    if (!day) continue;
    const paise = toPaise(order.grandTotal);
    day.appPaise += paise;
    day.appOrders += 1;
    const hour = istHour(order.placedAt);
    if (hour !== null) {
      const bucket = hourBucket(day, hour);
      bucket.appPaise += paise;
      bucket.appOrders += 1;
    }
  }

  for (const row of orderItems) {
    const day = days.get(row.businessDate);
    if (!day) continue;
    const quantity = Math.max(0, Math.trunc(Number(row.quantity) || 0));
    day.appItems += quantity;
    const key = row.itemId ? `m:${row.itemId}` : `n:${normalizeName(row.name)}`;
    const acc = itemAcc(itemDays.get(row.businessDate), key, row.name, row.category);
    acc.appQty += quantity;
    acc.appPaise += toPaise(row.lineTotal);
  }

  for (const bill of walkinBills) {
    const day = days.get(bill.billDate);
    if (!day) continue;
    const paise = toPaise(bill.grandTotal);
    day.walkinPaise += paise;
    day.walkinBills += 1;
    const hour = hourOfTime(bill.billTime);
    if (hour !== null) {
      const bucket = hourBucket(day, hour);
      bucket.walkinPaise += paise;
      bucket.walkinBills += 1;
    }
  }

  for (const row of walkinItems) {
    const day = days.get(row.billDate);
    if (!day) continue;
    const milli = toMilli(row.quantity);
    day.walkinMilli += milli;
    const normal = normalizeName(row.name);
    const match = menuByName.get(normal);
    const key = match ? `m:${match.itemId}` : `n:${normal}`;
    const acc = itemAcc(
      itemDays.get(row.billDate),
      key,
      match ? match.name : row.name,
      match ? match.category : null,
    );
    acc.walkinMilli += milli;
    acc.walkinPaise += toPaise(row.amount);
  }

  for (const row of feedback) {
    if (!days.has(row.businessDate)) continue;
    const rating = Math.trunc(Number(row.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;
    const category = FEEDBACK_CATEGORIES.includes(row.category) ? row.category : 'other';
    const key = `${row.businessDate}|${category}`;
    let bucket = feedbackBuckets.get(key);
    if (!bucket) {
      bucket = {
        date: row.businessDate,
        category,
        count: 0,
        ratingSum: 0,
        stars: [0, 0, 0, 0, 0],
      };
      feedbackBuckets.set(key, bucket);
    }
    bucket.count += 1;
    bucket.ratingSum += rating;
    bucket.stars[rating - 1] += 1;
  }

  const daily = [];
  const hourly = [];
  const items = [];
  for (const date of dates) {
    const day = days.get(date);
    const hours = [...day.hours.keys()].sort((a, b) => a - b);
    const combined = [];
    const appOnly = [];
    const walkinOnly = [];
    for (const hour of hours) {
      const b = day.hours.get(hour);
      combined.push({
        hour,
        paise: b.appPaise + b.walkinPaise,
        count: b.appOrders + b.walkinBills,
      });
      appOnly.push({ hour, paise: b.appPaise, count: b.appOrders });
      walkinOnly.push({ hour, paise: b.walkinPaise, count: b.walkinBills });
      hourly.push({
        date,
        hour,
        appRevenue: b.appPaise / 100,
        appOrders: b.appOrders,
        walkinRevenue: b.walkinPaise / 100,
        walkinBills: b.walkinBills,
      });
    }
    daily.push({
      date,
      appRevenue: day.appPaise / 100,
      appOrders: day.appOrders,
      appItems: day.appItems,
      walkinRevenue: day.walkinPaise / 100,
      walkinBills: day.walkinBills,
      walkinItems: day.walkinMilli / 1000,
      peakHour: pickPeakHour(combined),
      appPeakHour: pickPeakHour(appOnly),
      walkinPeakHour: pickPeakHour(walkinOnly),
    });
    const accs = [...itemDays.get(date).values()].sort((a, b) => byString(a.itemKey, b.itemKey));
    for (const acc of accs) {
      items.push({
        date,
        itemKey: acc.itemKey,
        name: acc.name,
        category: acc.category,
        appQty: acc.appQty,
        appRevenue: acc.appPaise / 100,
        walkinQty: acc.walkinMilli / 1000,
        walkinRevenue: acc.walkinPaise / 100,
      });
    }
  }

  const feedbackRows = [...feedbackBuckets.values()].sort(
    (a, b) =>
      byString(a.date, b.date) ||
      FEEDBACK_CATEGORIES.indexOf(a.category) - FEEDBACK_CATEGORIES.indexOf(b.category),
  );

  return { daily, hourly, items, feedback: feedbackRows };
}
