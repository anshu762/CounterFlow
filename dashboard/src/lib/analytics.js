// Pure helpers for the Analytics page. No React and no network: date ranges on the India
// calendar, number and label formatting, and shaping the /report payload into chart data.
import { indiaToday } from './walkinToday';

export const MAX_RANGE_DAYS = 366;
export const DEFAULT_PRESET = '30d';

export const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: 'month', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'custom', label: 'Custom' },
];

export const GROUPS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
];
const GROUP_VALUES = GROUPS.map((g) => g.value);

const DOT = ' \u00b7 ';
const DAY_MS = 86400000;
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
function round1(value) {
  return Math.round(value * 10) / 10;
}
function round2(value) {
  return Math.round(value * 100) / 100;
}

// ---------- dates (YYYY-MM-DD strings, calendar maths done in UTC so no DST surprises) ----------

export function isYmd(value) {
  if (typeof value !== 'string') return false;
  const m = YMD.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function toDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toYmd(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(ymd, n) {
  const date = toDate(ymd);
  date.setUTCDate(date.getUTCDate() + n);
  return toYmd(date);
}

// Inclusive count of days.
export function daysBetween(from, to) {
  return Math.round((toDate(to) - toDate(from)) / DAY_MS) + 1;
}

export function startOfMonth(ymd) {
  return `${ymd.slice(0, 7)}-01`;
}

export function endOfMonth(ymd) {
  const date = toDate(startOfMonth(ymd));
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return toYmd(date);
}

export function presetRange(id, today) {
  if (!isYmd(today)) return null;
  switch (id) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case 'month':
      return { from: startOfMonth(today), to: today };
    case 'lastMonth': {
      const end = addDays(startOfMonth(today), -1);
      return { from: startOfMonth(end), to: end };
    }
    default:
      return null;
  }
}

// Short ranges read best per day, long ones per week or month.
export function defaultGroup(days) {
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}

function validCustomRange(from, to, today) {
  if (!isYmd(from) || !isYmd(to)) return null;
  if (from > to || to > today) return null;
  if (daysBetween(from, to) > MAX_RANGE_DAYS) return null;
  return { from, to };
}

// Reads the page filters from the URL. Anything invalid falls back to the default preset.
export function readAnalyticsFilters(params, today) {
  const rawPreset = params.get('range');
  const rawGroup = params.get('group');
  const groupExplicit = GROUP_VALUES.includes(rawGroup) ? rawGroup : null;
  let preset = PRESETS.some((p) => p.id === rawPreset) ? rawPreset : null;
  let range = null;
  if (preset && preset !== 'custom') {
    range = presetRange(preset, today);
  } else if (preset === 'custom' || params.get('from') || params.get('to')) {
    range = validCustomRange(params.get('from'), params.get('to'), today);
    preset = range ? 'custom' : null;
  }
  if (!range) {
    preset = DEFAULT_PRESET;
    range = presetRange(preset, today);
  }
  const days = daysBetween(range.from, range.to);
  return {
    preset,
    from: range.from,
    to: range.to,
    days,
    groupExplicit,
    group: groupExplicit ?? defaultGroup(days),
  };
}

// Plain object for setSearchParams. The default view keeps a clean URL.
export function filtersToSearch({ preset, from, to, groupExplicit }) {
  const out = {};
  if (preset === 'custom') {
    out.range = 'custom';
    out.from = from;
    out.to = to;
  } else if (preset && preset !== DEFAULT_PRESET) {
    out.range = preset;
  }
  if (groupExplicit) out.group = groupExplicit;
  return out;
}

// Keeps hand-typed custom dates valid: not in the future, in order, and at most a year.
// `changed` says which field the user just edited so the other one gives way.
export function normaliseCustom({ from, to }, changed, today) {
  if (!isYmd(from) || !isYmd(to) || !isYmd(today)) return null;
  let start = from > today ? today : from;
  let end = to > today ? today : to;
  if (start > end) {
    if (changed === 'from') end = start;
    else start = end;
  }
  if (daysBetween(start, end) > MAX_RANGE_DAYS) {
    if (changed === 'from') {
      const cap = addDays(start, MAX_RANGE_DAYS - 1);
      end = cap < today ? cap : today;
    } else {
      start = addDays(end, -(MAX_RANGE_DAYS - 1));
    }
  }
  return { from: start, to: end };
}

// ---------- formatting ----------

const utc = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options });
const SHORT_DATE = utc({ day: 'numeric', month: 'short' });
const LONG_DATE = utc({ day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY_DATE = utc({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const MONTH_YEAR = utc({ month: 'short', year: 'numeric' });
const STAMP_TIME = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const MONEY_WHOLE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const MONEY_FRACTION = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const INT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const QTY = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function shortDate(ymd) {
  return SHORT_DATE.format(toDate(ymd));
}
export function longDate(ymd) {
  return LONG_DATE.format(toDate(ymd));
}

export function formatRangeLabel(from, to) {
  if (from === to) return longDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? shortDate(from) : longDate(from)} to ${longDate(to)}`;
}

export function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '-';
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  return Number.isInteger(n) ? MONEY_WHOLE.format(n) : MONEY_FRACTION.format(n);
}

// Axis labels in lakh and crore, the way Indian owners read money.
export function formatCompactMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  const trim = (x) => String(Math.round(x * 100) / 100);
  if (abs >= 1e7) return `\u20b9${trim(n / 1e7)}Cr`;
  if (abs >= 1e5) return `\u20b9${trim(n / 1e5)}L`;
  if (abs >= 1e3) return `\u20b9${trim(n / 1e3)}k`;
  return `\u20b9${trim(n)}`;
}

export function formatInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? INT.format(n) : '-';
}
export function formatQty(value) {
  const n = Number(value);
  return Number.isFinite(n) ? QTY.format(n) : '-';
}

export function formatShare(fraction) {
  const n = Number(fraction);
  if (!Number.isFinite(n) || n <= 0) return '0.0%';
  if (n < 0.0005) return '<0.1%';
  return `${(n * 100).toFixed(1)}%`;
}

export function formatStars(average) {
  if (average === null || average === undefined) return '-';
  const n = Number(average);
  return Number.isFinite(n) ? round1(n).toFixed(1) : '-';
}

export function formatHour(hour) {
  return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
}
export function shortHour(hour) {
  return `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`;
}
export function formatHourRange(hour) {
  return `${formatHour(hour)} to ${formatHour((hour + 1) % 24)}`;
}

// "today at 1:05 pm" or "9 Dec at 1:05 pm", on the India clock.
export function formatStamp(iso, today) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = STAMP_TIME.format(date);
  const day = indiaToday(date);
  return day === today ? `today at ${time}` : `${shortDate(day)} at ${time}`;
}

// ---------- change versus the previous period ----------

export function describeChange(current, previous) {
  if (current === null || current === undefined || previous === null || previous === undefined) {
    return { kind: 'none', label: '', percent: null };
  }
  const c = Number(current);
  const p = Number(previous);
  if (!Number.isFinite(c) || !Number.isFinite(p)) return { kind: 'none', label: '', percent: null };
  if (p === 0) {
    return c === 0
      ? { kind: 'flat', label: 'No change', percent: 0 }
      : { kind: 'new', label: 'New', percent: null };
  }
  const fraction = (c - p) / p;
  const percent = Math.round(fraction * 1000) / 10;
  if (percent === 0) return { kind: 'flat', label: 'No change', percent: 0 };
  return {
    kind: fraction > 0 ? 'up' : 'down',
    label: `${fraction > 0 ? '+' : '-'}${Math.abs(percent)}%`,
    percent,
  };
}

// Ratings change in stars, not percent.
export function describeRatingChange(current, previous) {
  if (current === null || current === undefined || previous === null || previous === undefined) {
    return { kind: 'none', label: '', percent: null };
  }
  const delta = round1(Number(current) - Number(previous));
  if (!Number.isFinite(delta)) return { kind: 'none', label: '', percent: null };
  if (delta === 0) return { kind: 'flat', label: 'No change', percent: 0 };
  return {
    kind: delta > 0 ? 'up' : 'down',
    label: `${delta > 0 ? '+' : '-'}${Math.abs(delta)}`,
    percent: delta,
  };
}

export function comparisonNote(report) {
  const prev = report?.previous;
  if (!prev || !isYmd(prev.from) || !isYmd(prev.to)) return '';
  const days = daysBetween(prev.from, prev.to);
  const span = days === 1 ? 'day' : `${days} days`;
  return `Changes compare with the previous ${span} (${formatRangeLabel(prev.from, prev.to)}).`;
}

// ---------- KPI cards ----------

export function buildKpis(report) {
  const t = report.totals ?? {};
  const p = report.previousTotals ?? {};
  const peak = report.hourly?.peak ?? null;
  const fb = report.feedback ?? { count: 0, average: null };
  const tickets = num(peak?.tickets);
  const ratings = num(fb.count);
  return [
    {
      id: 'revenue',
      label: 'Total revenue',
      value: formatMoney(t.revenue),
      change: describeChange(t.revenue, p.revenue),
      detail: `${formatMoney(t.appRevenue)} app${DOT}${formatMoney(t.walkinRevenue)} walk-in`,
    },
    {
      id: 'tickets',
      label: 'Orders and bills',
      value: formatInt(t.tickets),
      change: describeChange(t.tickets, p.tickets),
      detail: `${formatInt(t.appOrders)} app${DOT}${formatInt(t.walkinBills)} walk-in`,
    },
    {
      id: 'avgTicket',
      label: 'Average ticket',
      value: formatMoney(t.avgTicket),
      change: describeChange(t.avgTicket, p.avgTicket),
      detail: 'Revenue per order or bill',
    },
    {
      id: 'items',
      label: 'Items sold',
      value: formatQty(t.itemsSold),
      change: describeChange(t.itemsSold, p.itemsSold),
      detail: 'Across app and walk-in',
    },
    {
      id: 'peak',
      label: 'Busiest hour',
      value: peak ? formatHourRange(peak.hour) : '-',
      change: { kind: 'none', label: '', percent: null },
      detail: peak
        ? `${formatMoney(peak.revenue)}${DOT}${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`
        : 'No sales with a time yet',
    },
    {
      id: 'rating',
      label: 'Average rating',
      value: fb.average === null || fb.average === undefined ? '-' : `${formatStars(fb.average)} / 5`,
      change: describeRatingChange(fb.average, fb.previous?.average),
      detail: `${ratings} ${ratings === 1 ? 'rating' : 'ratings'} from online orders`,
    },
  ];
}

// ---------- trend ----------

export function trendKind(points) {
  return points <= 14 ? 'bar' : 'area';
}

export function bucketLabel(bucket, group) {
  if (group === 'month') return MONTH_YEAR.format(toDate(bucket.from));
  return SHORT_DATE.format(toDate(bucket.from));
}

export function bucketTitle(bucket, group) {
  if (group === 'month') return MONTH_YEAR.format(toDate(bucket.from));
  if (group === 'week' && bucket.to && bucket.to !== bucket.from) {
    return `${shortDate(bucket.from)} to ${longDate(bucket.to)}`;
  }
  return WEEKDAY_DATE.format(toDate(bucket.from));
}

function labelFromKey(key, group) {
  if (YMD.test(key)) return group === 'month' ? MONTH_YEAR.format(toDate(key)) : shortDate(key);
  if (/^\d{4}-\d{2}$/.test(key)) return MONTH_YEAR.format(toDate(`${key}-01`));
  return String(key);
}

export function buildTrendData(report) {
  const group = report.range?.group ?? 'day';
  return (report.trend ?? []).map((b) => ({
    key: b.key,
    label: bucketLabel(b, group),
    title: bucketTitle(b, group),
    days: num(b.days),
    revenue: num(b.revenue),
    appRevenue: num(b.appRevenue),
    walkinRevenue: num(b.walkinRevenue),
    tickets: num(b.tickets),
    appOrders: num(b.appOrders),
    walkinBills: num(b.walkinBills),
  }));
}

export function trendSummary(data, group) {
  if (!data.length) return 'No data for this period.';
  const unit = group === 'month' ? 'month' : group === 'week' ? 'week' : 'day';
  const total = round2(data.reduce((sum, d) => sum + d.revenue, 0));
  const best = data.reduce((top, d) => (d.revenue > top.revenue ? d : top), data[0]);
  return `Revenue per ${unit}. Total ${formatMoney(total)}. Highest ${formatMoney(best.revenue)} on ${best.title}.`;
}

// ---------- hourly ----------

export function buildHourlyData(report) {
  const peakHour = report.hourly?.peak?.hour ?? null;
  const byHour = new Map((report.hourly?.hours ?? []).map((h) => [h.hour, h]));
  return Array.from({ length: 24 }, (_, hour) => {
    const h = byHour.get(hour) ?? {};
    return {
      hour,
      label: shortHour(hour),
      title: formatHourRange(hour),
      appRevenue: num(h.appRevenue),
      walkinRevenue: num(h.walkinRevenue),
      revenue: num(h.revenue),
      tickets: num(h.tickets),
      isPeak: hour === peakHour,
    };
  });
}

// Drops the quiet hours before opening and after closing. Keeps all 24 if nothing sold.
export function trimIdleHours(data) {
  const busy = (h) => h.revenue > 0 || h.tickets > 0;
  const first = data.findIndex(busy);
  if (first === -1) return data;
  let last = data.length - 1;
  while (last > first && !busy(data[last])) last -= 1;
  return data.slice(first, last + 1);
}

export function hourlySummary(report) {
  const peak = report.hourly?.peak;
  if (!peak) return 'No sales with a recorded time in this period.';
  const tickets = num(peak.tickets);
  return `Busiest hour is ${formatHourRange(peak.hour)} with ${formatMoney(peak.revenue)} from ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}.`;
}

// ---------- app vs walk-in ----------

export function buildSplit(report, metric = 'revenue') {
  const t = report.totals ?? {};
  const isRevenue = metric === 'revenue';
  const app = num(isRevenue ? t.appRevenue : t.appOrders);
  const walkin = num(isRevenue ? t.walkinRevenue : t.walkinBills);
  const total = app + walkin;
  const fmt = isRevenue ? formatMoney : formatInt;
  const parts = [
    { id: 'app', label: 'App orders', value: app },
    { id: 'walkin', label: 'Walk-in bills', value: walkin },
  ];
  let used = 0;
  const segments = parts.map((part) => {
    const share = total > 0 ? part.value / total : 0;
    const dash = share * 100;
    const segment = {
      ...part,
      display: fmt(part.value),
      share,
      shareLabel: formatShare(share),
      dash,
      offset: 25 - used, // donut starts at 12 o'clock
    };
    used += dash;
    return segment;
  });
  return {
    metric,
    total,
    empty: total === 0,
    totalLabel: fmt(total),
    centerLabel: isRevenue ? formatCompactMoney(total) : formatInt(total),
    segments,
  };
}

// ---------- items and categories ----------

export function shortName(name, max = 22) {
  const text = String(name ?? '');
  if (text.length <= max) return text;
  return `${text.slice(0, max - 3).trimEnd()}...`;
}

function normaliseItem(item) {
  return {
    key: item.key,
    name: item.name ?? 'Unnamed item',
    category: item.category ?? 'Uncategorised',
    qty: num(item.qty),
    revenue: num(item.revenue),
    appQty: num(item.appQty),
    appRevenue: num(item.appRevenue),
    walkinQty: num(item.walkinQty),
    walkinRevenue: num(item.walkinRevenue),
  };
}

// Items that sold at least once, ranked. Items with no sales are not in the report.
export function rankItems(items, { by = 'revenue', order = 'desc', limit = 8 } = {}) {
  const field = by === 'qty' ? 'qty' : 'revenue';
  const other = field === 'qty' ? 'revenue' : 'qty';
  const dir = order === 'asc' ? 1 : -1;
  return (items ?? [])
    .map(normaliseItem)
    .filter((i) => i.qty > 0)
    .sort(
      (a, b) =>
        dir * (a[field] - b[field]) || dir * (a[other] - b[other]) || a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

export function itemChartRows(rows, by, labelMax = 20) {
  const isQty = by === 'qty';
  const fmt = isQty ? formatQty : formatMoney;
  return rows.map((r) => ({
    key: r.key,
    label: shortName(r.name, labelMax),
    name: r.name,
    category: r.category,
    app: isQty ? r.appQty : r.appRevenue,
    walkin: isQty ? r.walkinQty : r.walkinRevenue,
    total: isQty ? r.qty : r.revenue,
    totalLabel: fmt(isQty ? r.qty : r.revenue),
    qtyLabel: formatQty(r.qty),
    revenueLabel: formatMoney(r.revenue),
  }));
}

export function itemsSummary(rows, by) {
  if (!rows.length) return 'No items sold in this period.';
  const isQty = by === 'qty';
  const parts = rows
    .slice(0, 3)
    .map((r) => `${r.name} (${isQty ? `${formatQty(r.qty)} sold` : formatMoney(r.revenue)})`);
  return `Top ${rows.length > 3 ? 'three' : rows.length} by ${isQty ? 'quantity' : 'revenue'}: ${parts.join(', ')}.`;
}


export function buildCategories(report) {
  const rows = (report.categories ?? [])
    .map((c) => ({
      category: c.category ?? 'Uncategorised',
      revenue: num(c.revenue),
      qty: num(c.qty),
      items: num(c.items),
      share: num(c.share),
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue ||
        a.category.localeCompare(b.category),
    );

  const maxShare = rows.reduce(
    (max, row) => Math.max(max, row.share),
    0,
  );

  return rows.map((row) => ({
    ...row,
    // Category labels use whole percentages.
    // Other analytics sections continue using formatShare().
    shareLabel: `${Math.round(row.share * 100)}%`,
    width: maxShare > 0
      ? (row.share / maxShare) * 100
      : 0,
  }));
}


// ---------- feedback ----------

// stars should be [1 star .. 5 stars]. If the average says the order is reversed, fix it.
export function orientStars(feedback) {
  const raw = Array.from({ length: 5 }, (_, i) => num(feedback?.stars?.[i]));
  const count = raw.reduce((a, b) => a + b, 0);
  const average = feedback?.average;
  if (!count || average === null || average === undefined) return raw;
  const ascending = raw.reduce((sum, c, i) => sum + (i + 1) * c, 0) / count;
  if (Math.abs(ascending - average) <= 0.011) return raw;
  const descending = raw.reduce((sum, c, i) => sum + (5 - i) * c, 0) / count;
  if (Math.abs(descending - average) <= 0.011) return [...raw].reverse();
  return raw;
}

// Rows from 5 stars down to 1.
export function buildStarRows(feedback) {
  const counts = orientStars(feedback);
  const total = counts.reduce((a, b) => a + b, 0);
  return [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: counts[rating - 1],
    share: total > 0 ? counts[rating - 1] / total : 0,
  }));
}

export function buildFeedbackTrend(report) {
  const group = report.range?.group ?? 'day';
  const labels = new Map((report.trend ?? []).map((b) => [b.key, bucketLabel(b, group)]));
  return (report.feedback?.trend ?? []).map((f) => ({
    key: f.key,
    label: labels.get(f.key) ?? labelFromKey(f.key, group),
    average: f.average === null || f.average === undefined ? null : num(f.average),
    count: num(f.count),
  }));
}

// ---------- notices ----------

export function isEmptyReport(report) {
  return !report || num(report.totals?.tickets) === 0;
}

export function coverageNotice(report) {
  const n = num(report?.coverage?.missingDays);
  if (n <= 0) return null;
  return `${n} ${n === 1 ? 'day' : 'days'} in this period ${n === 1 ? 'has' : 'have'} not been summarised yet, so the totals may look low.`;
}

export function describeRun(run, today) {
  if (!run) return null;
  const kind = String(run.kind ?? 'update').replace(/[-_]/g, ' ');
  const label = kind.charAt(0).toUpperCase() + kind.slice(1);
  const when = formatStamp(run.finishedAt, today);
  const base = `${label} ${run.ok ? 'finished' : 'failed'}${when ? ` ${when}` : ''}.`;
  return { ok: Boolean(run.ok), text: run.ok || !run.error ? base : `${base} ${run.error}` };
}
