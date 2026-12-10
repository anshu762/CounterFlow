import { AppError } from '../../utils/errors.js';
import { businessDateOf } from '../../utils/businessDate.js';
import { FEEDBACK_CATEGORIES } from '../orders/orders.schemas.js';
import { UNCATEGORISED, buildSummaries, pickPeakHour, toPaise } from './analytics.compute.js';
import { addDays, bucketStart, chunkRange, countDays, eachDay, isYmd } from './analytics.dates.js';
import { MAX_RANGE_DAYS } from './analytics.schemas.js';

export const WINDOW_DAYS = 35;
export const CHUNK_DAYS = 92;
export const REFRESH_DAYS = 7;
export const REFRESH_COOLDOWN_MS = 45_000;
const MAX_BACKFILL_DAYS = 1100;

const round2 = (n) => Math.round(n * 100) / 100;

export function totalsOf(rows) {
  let appP = 0;
  let walkinP = 0;
  let appOrders = 0;
  let walkinBills = 0;
  let appItems = 0;
  let walkinMilli = 0;
  for (const row of rows) {
    appP += toPaise(row.appRevenue);
    walkinP += toPaise(row.walkinRevenue);
    appOrders += Number(row.appOrders) || 0;
    walkinBills += Number(row.walkinBills) || 0;
    appItems += Number(row.appItems) || 0;
    walkinMilli += Math.round((Number(row.walkinItems) || 0) * 1000);
  }
  const tickets = appOrders + walkinBills;
  return {
    revenue: (appP + walkinP) / 100,
    appRevenue: appP / 100,
    walkinRevenue: walkinP / 100,
    tickets,
    appOrders,
    walkinBills,
    avgTicket: tickets > 0 ? Math.round((appP + walkinP) / tickets) / 100 : null,
    itemsSold: (appItems * 1000 + walkinMilli) / 1000,
  };
}

// One bucket per day, week (Monday) or month. The first bucket is clipped to `from`.
export function buildTrend({ from, to, group, dailyRows }) {
  const byDate = new Map(dailyRows.map((row) => [row.date, row]));
  const buckets = new Map();
  let missingDays = 0;
  for (const date of eachDay(from, to)) {
    const row = byDate.get(date);
    if (!row) missingDays += 1;
    const start = bucketStart(date, group);
    const key = start < from ? from : start;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, from: date, to: date, days: 0, appP: 0, walkinP: 0, appOrders: 0, bills: 0 };
      buckets.set(key, bucket);
    }
    bucket.to = date;
    bucket.days += 1;
    if (row) {
      bucket.appP += toPaise(row.appRevenue);
      bucket.walkinP += toPaise(row.walkinRevenue);
      bucket.appOrders += Number(row.appOrders) || 0;
      bucket.bills += Number(row.walkinBills) || 0;
    }
  }
  const rows = [...buckets.values()].map((b) => ({
    key: b.key,
    from: b.from,
    to: b.to,
    days: b.days,
    revenue: (b.appP + b.walkinP) / 100,
    appRevenue: b.appP / 100,
    walkinRevenue: b.walkinP / 100,
    tickets: b.appOrders + b.bills,
    appOrders: b.appOrders,
    walkinBills: b.bills,
  }));
  return { rows, missingDays };
}

export function summariseFeedback(rows) {
  const stars = [0, 0, 0, 0, 0];
  const categories = new Map(FEEDBACK_CATEGORIES.map((c) => [c, { count: 0, sum: 0 }]));
  let count = 0;
  let sum = 0;
  for (const row of rows) {
    count += row.count;
    sum += row.ratingSum;
    row.stars.forEach((n, index) => {
      stars[index] += n;
    });
    const bucket = categories.get(row.category);
    if (bucket) {
      bucket.count += row.count;
      bucket.sum += row.ratingSum;
    }
  }
  return {
    count,
    average: count > 0 ? round2(sum / count) : null,
    stars,
    categories: FEEDBACK_CATEGORIES.map((category) => {
      const b = categories.get(category);
      return {
        category,
        count: b.count,
        average: b.count > 0 ? round2(b.sum / b.count) : null,
      };
    }),
  };
}

export function buildFeedbackTrend({ from, to, group, rows }) {
  const buckets = new Map();
  const keyOf = (date) => {
    const start = bucketStart(date, group);
    return start < from ? from : start;
  };
  for (const date of eachDay(from, to)) {
    const key = keyOf(date);
    if (!buckets.has(key)) buckets.set(key, { key, count: 0, sum: 0 });
  }
  for (const row of rows) {
    const bucket = buckets.get(keyOf(row.date));
    if (!bucket) continue;
    bucket.count += row.count;
    bucket.sum += row.ratingSum;
  }
  return [...buckets.values()].map((b) => ({
    key: b.key,
    count: b.count,
    average: b.count > 0 ? round2(b.sum / b.count) : null,
  }));
}

function shapeHourly(rows, totals) {
  const byHour = new Map(rows.map((row) => [Number(row.hour), row]));
  const hours = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const row = byHour.get(hour);
    const appPaise = toPaise(row?.appRevenue);
    const walkinPaise = toPaise(row?.walkinRevenue);
    const appOrders = Number(row?.appOrders) || 0;
    const walkinBills = Number(row?.walkinBills) || 0;
    hours.push({
      hour,
      appRevenue: appPaise / 100,
      appOrders,
      walkinRevenue: walkinPaise / 100,
      walkinBills,
      revenue: (appPaise + walkinPaise) / 100,
      tickets: appOrders + walkinBills,
    });
  }
  const peakHour = pickPeakHour(
    hours.map((h) => ({ hour: h.hour, paise: toPaise(h.revenue), count: h.tickets })),
  );
  const timedBills = hours.reduce((sum, h) => sum + h.walkinBills, 0);
  const timedPaise = hours.reduce((sum, h) => sum + toPaise(h.walkinRevenue), 0);
  return {
    hours,
    peak:
      peakHour === null
        ? null
        : { hour: peakHour, revenue: hours[peakHour].revenue, tickets: hours[peakHour].tickets },
    // Walk-in bills saved without a time count in the totals but cannot be placed on the clock.
    untimedWalkin: {
      bills: Math.max(0, totals.walkinBills - timedBills),
      revenue: Math.max(0, toPaise(totals.walkinRevenue) - timedPaise) / 100,
    },
  };
}

function shapeItems(rows) {
  return rows
    .map((row) => ({
      key: row.key,
      name: row.name,
      category: row.category || UNCATEGORISED,
      qty: Math.round((Number(row.appQty) + Number(row.walkinQty)) * 1000) / 1000,
      revenue: (toPaise(row.appRevenue) + toPaise(row.walkinRevenue)) / 100,
      appQty: Number(row.appQty) || 0,
      appRevenue: toPaise(row.appRevenue) / 100,
      walkinQty: Number(row.walkinQty) || 0,
      walkinRevenue: toPaise(row.walkinRevenue) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty || (a.key < b.key ? -1 : 1));
}

function shapeCategories(items) {
  const map = new Map();
  let totalPaise = 0;
  for (const item of items) {
    const paise = toPaise(item.revenue);
    totalPaise += paise;
    const acc = map.get(item.category) ?? { category: item.category, paise: 0, qty: 0, items: 0 };
    acc.paise += paise;
    acc.qty += item.qty;
    acc.items += 1;
    map.set(item.category, acc);
  }
  return [...map.values()]
    .map((c) => ({
      category: c.category,
      revenue: c.paise / 100,
      qty: Math.round(c.qty * 1000) / 1000,
      items: c.items,
      share: totalPaise > 0 ? Math.round((c.paise / totalPaise) * 10000) / 10000 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || (a.category < b.category ? -1 : 1));
}

function bestDayOf(rows) {
  let best = null;
  for (const row of rows) {
    const paise = toPaise(row.appRevenue) + toPaise(row.walkinRevenue);
    if (paise > 0 && (!best || paise > best.paise)) best = { date: row.date, paise };
  }
  return best ? { date: best.date, revenue: best.paise / 100 } : null;
}

function latestIso(values) {
  let best = null;
  for (const value of values) {
    const ms = new Date(value).getTime();
    if (Number.isFinite(ms) && (best === null || ms > best)) best = ms;
  }
  return best === null ? null : new Date(best).toISOString();
}

export function createAnalyticsService({
  store,
  now = () => new Date(),
  cooldownMs = REFRESH_COOLDOWN_MS,
} = {}) {
  const state = { lastRun: null };
  let inFlight = false;
  let lastRefreshAt = 0;

  const today = () => businessDateOf(now());

  function assertRange(from, to) {
    if (!isYmd(from) || !isYmd(to)) {
      throw new AppError('Use valid dates written as YYYY-MM-DD', 400, 'VALIDATION_ERROR');
    }
    if (from > to) {
      throw new AppError('The start date must not be after the end date', 400, 'VALIDATION_ERROR');
    }
    if (countDays(from, to) > MAX_RANGE_DAYS) {
      throw new AppError(`Pick at most ${MAX_RANGE_DAYS} days`, 400, 'VALIDATION_ERROR');
    }
    if (to > today()) {
      throw new AppError('The end date cannot be in the future', 400, 'VALIDATION_ERROR');
    }
  }

  // The only writer. The in-process flag avoids a pointless transaction; the database lock
  // in the store protects against a second process.
  async function run(kind, from, to) {
    if (inFlight) return { status: 'busy' };
    inFlight = true;
    const startedAt = now().toISOString();
    const days = countDays(from, to);
    try {
      const counts = { daily: 0, hourly: 0, items: 0, feedback: 0 };
      for (const chunk of chunkRange(from, to, CHUNK_DAYS)) {
        const result = await store.recompute(chunk, buildSummaries);
        if (!result.ok) {
          state.lastRun = {
            kind,
            ok: false,
            from,
            to,
            startedAt,
            finishedAt: now().toISOString(),
            error: 'Another recompute was already running',
          };
          return { status: 'busy' };
        }
        for (const key of Object.keys(counts)) counts[key] += result.counts?.[key] ?? 0;
      }
      state.lastRun = {
        kind,
        ok: true,
        from,
        to,
        days,
        startedAt,
        finishedAt: now().toISOString(),
      };
      return { status: 'done', from, to, days, counts };
    } catch (err) {
      state.lastRun = {
        kind,
        ok: false,
        from,
        to,
        startedAt,
        finishedAt: now().toISOString(),
        error: 'The run failed. See the server log.',
      };
      throw err;
    } finally {
      inFlight = false;
    }
  }

  async function report({ from, to, group = 'day' }) {
    assertRange(from, to);
    const days = countDays(from, to);
    const previousTo = addDays(from, -1);
    const previousFrom = addDays(from, -days);

    const [dailyAll, hourlyRows, itemRows, feedbackAll] = await Promise.all([
      store.dailyRows(previousFrom, to),
      store.hourlyRows(from, to),
      store.itemRows(from, to),
      store.feedbackRows(previousFrom, to),
    ]);
    const dailyRows = dailyAll.filter((row) => row.date >= from);
    const previousDaily = dailyAll.filter((row) => row.date < from);
    const feedbackRows = feedbackAll.filter((row) => row.date >= from);
    const previousFeedback = feedbackAll.filter((row) => row.date < from);

    const totals = totalsOf(dailyRows);
    const { rows: trend, missingDays } = buildTrend({ from, to, group, dailyRows });
    const items = shapeItems(itemRows);
    const current = summariseFeedback(feedbackRows);
    const previous = summariseFeedback(previousFeedback);

    return {
      range: { from, to, days, group },
      previous: { from: previousFrom, to: previousTo },
      generatedAt: now().toISOString(),
      coverage: {
        missingDays,
        lastComputedAt: latestIso(dailyRows.map((row) => row.computedAt)),
      },
      totals,
      previousTotals: totalsOf(previousDaily),
      trend,
      hourly: shapeHourly(hourlyRows, totals),
      bestDay: bestDayOf(dailyRows),
      items,
      categories: shapeCategories(items),
      feedback: {
        ...current,
        previous: { count: previous.count, average: previous.average },
        trend: buildFeedbackTrend({ from, to, group, rows: feedbackRows }),
      },
    };
  }

  async function status() {
    const s = await store.status();
    return {
      firstDate: s.firstDate ?? null,
      lastDate: s.lastDate ?? null,
      days: s.days ?? 0,
      lastComputedAt: s.lastComputedAt ? new Date(s.lastComputedAt).toISOString() : null,
      lastRun: state.lastRun,
      refreshCooldownSeconds: Math.round(cooldownMs / 1000),
    };
  }

  // Quick refresh for the page: the last week, at most once per cooldown.
  async function refresh() {
    const at = now().getTime();
    if (lastRefreshAt && at - lastRefreshAt < cooldownMs) return { status: 'recent' };
    const to = today();
    const result = await run('refresh', addDays(to, -(REFRESH_DAYS - 1)), to);
    if (result.status === 'done') lastRefreshAt = at;
    return result;
  }

  async function recompute({ from, to }) {
    assertRange(from, to);
    return run('manual', from, to);
  }

  // Nightly job: the rolling window, so late walk-in edits and deletions get picked up.
  async function nightly() {
    const to = today();
    return run('nightly', addDays(to, -(WINDOW_DAYS - 1)), to);
  }

  // Boot job: the free Render plan sleeps, so a nightly run can be missed. Fill the gap since
  // the last summary and refresh the rolling window.
  async function catchUp() {
    const to = today();
    const windowStart = addDays(to, -(WINDOW_DAYS - 1));
    const earliestAllowed = addDays(to, -(MAX_BACKFILL_DAYS - 1));
    const s = await store.status();
    let from = windowStart;
    if (s.lastDate) {
      const next = addDays(s.lastDate, 1);
      if (next < from) from = next;
    } else {
      const earliest = await store.earliestSourceDate();
      if (earliest && earliest < from) from = earliest;
    }
    if (from < earliestAllowed) from = earliestAllowed;
    return run('catch-up', from, to);
  }

  return { report, status, refresh, recompute, nightly, catchUp };
}
