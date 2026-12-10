import { describe, expect, it } from 'vitest';
import {
  addDays,
  bucketLabel,
  bucketTitle,
  buildCategories,
  buildFeedbackTrend,
  buildHourlyData,
  buildKpis,
  buildSplit,
  buildStarRows,
  buildTrendData,
  comparisonNote,
  coverageNotice,
  daysBetween,
  defaultGroup,
  describeChange,
  describeRatingChange,
  describeRun,
  endOfMonth,
  filtersToSearch,
  formatCompactMoney,
  formatHour,
  formatHourRange,
  formatMoney,
  formatShare,
  formatStamp,
  hourlySummary,
  isEmptyReport,
  isYmd,
  normaliseCustom,
  orientStars,
  presetRange,
  rankItems,
  readAnalyticsFilters,
  shortHour,
  itemChartRows,
  shortName,
  trendKind,
  trendSummary,
  trimIdleHours,
} from '../src/lib/analytics.js';

const TODAY = '2026-12-10';
const R = '\u20b9';

describe('dates', () => {
  it('adds and counts days across month, leap-year and year ends', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-03-02', '2026-03-04')).toBe(3);
    expect(daysBetween('2026-03-02', '2026-03-02')).toBe(1);
  });

  it('validates real calendar dates only', () => {
    expect(isYmd('2026-02-28')).toBe(true);
    expect(isYmd('2026-02-30')).toBe(false);
    expect(isYmd('2026-2-8')).toBe(false);
    expect(isYmd(null)).toBe(false);
  });

  it('finds the end of a month', () => {
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29');
    expect(endOfMonth('2026-12-05')).toBe('2026-12-31');
  });
});

describe('presetRange', () => {
  it('builds each preset ending today', () => {
    expect(presetRange('today', TODAY)).toEqual({ from: TODAY, to: TODAY });
    expect(presetRange('7d', TODAY)).toEqual({ from: '2026-12-04', to: TODAY });
    expect(presetRange('30d', TODAY)).toEqual({ from: '2026-11-11', to: TODAY });
    expect(presetRange('90d', TODAY)).toEqual({ from: '2026-09-12', to: TODAY });
    expect(presetRange('month', TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
    expect(presetRange('lastMonth', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('wraps last month across a year end and rejects unknown ids', () => {
    expect(presetRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('nope', TODAY)).toBeNull();
    expect(presetRange('7d', 'bad')).toBeNull();
  });

  it('picks a sensible grouping', () => {
    expect(defaultGroup(1)).toBe('day');
    expect(defaultGroup(31)).toBe('day');
    expect(defaultGroup(32)).toBe('week');
    expect(defaultGroup(120)).toBe('week');
    expect(defaultGroup(121)).toBe('month');
  });
});

describe('filters in the URL', () => {
  const read = (qs) => readAnalyticsFilters(new URLSearchParams(qs), TODAY);

  it('defaults to the last 30 days', () => {
    expect(read('')).toEqual({
      preset: '30d',
      from: '2026-11-11',
      to: TODAY,
      days: 30,
      groupExplicit: null,
      group: 'day',
    });
  });

  it('reads a preset and an explicit grouping', () => {
    const f = read('range=7d&group=week');
    expect(f.preset).toBe('7d');
    expect(f.days).toBe(7);
    expect(f.group).toBe('week');
    expect(f.groupExplicit).toBe('week');
  });

  it('reads a valid custom range, with or without range=custom', () => {
    expect(read('range=custom&from=2026-12-01&to=2026-12-05')).toMatchObject({
      preset: 'custom',
      from: '2026-12-01',
      to: '2026-12-05',
      days: 5,
    });
    expect(read('from=2026-12-01&to=2026-12-05').preset).toBe('custom');
  });

  it('falls back to the default for anything invalid', () => {
    expect(read('range=bogus').preset).toBe('30d');
    expect(read('range=custom&from=2026-12-05&to=2026-12-01').preset).toBe('30d');
    expect(read('range=custom&from=2026-12-01&to=2026-12-11').preset).toBe('30d');
    expect(read('range=custom&from=2025-01-01&to=2026-12-10').preset).toBe('30d');
    expect(read('group=hourly').groupExplicit).toBeNull();
  });

  it('writes a clean URL for the default view', () => {
    expect(filtersToSearch({ preset: '30d', groupExplicit: null })).toEqual({});
    expect(filtersToSearch({ preset: '7d', groupExplicit: null })).toEqual({ range: '7d' });
    expect(
      filtersToSearch({ preset: 'custom', from: '2026-12-01', to: '2026-12-05', groupExplicit: 'week' }),
    ).toEqual({ range: 'custom', from: '2026-12-01', to: '2026-12-05', group: 'week' });
    expect(filtersToSearch({ preset: '30d', groupExplicit: 'month' })).toEqual({ group: 'month' });
  });
});

describe('normaliseCustom', () => {
  it('lets the other date give way when they cross', () => {
    expect(normaliseCustom({ from: '2026-12-08', to: '2026-12-05' }, 'from', TODAY)).toEqual({
      from: '2026-12-08',
      to: '2026-12-08',
    });
    expect(normaliseCustom({ from: '2026-12-08', to: '2026-12-05' }, 'to', TODAY)).toEqual({
      from: '2026-12-05',
      to: '2026-12-05',
    });
  });

  it('never goes past today', () => {
    expect(normaliseCustom({ from: '2026-12-05', to: '2026-12-20' }, 'to', TODAY)).toEqual({
      from: '2026-12-05',
      to: TODAY,
    });
  });

  it('caps the span at 366 days', () => {
    expect(normaliseCustom({ from: '2025-01-01', to: TODAY }, 'from', TODAY)).toEqual({
      from: '2025-01-01',
      to: '2026-01-01',
    });
    const r = normaliseCustom({ from: '2025-01-01', to: TODAY }, 'to', TODAY);
    expect(r).toEqual({ from: '2025-12-10', to: TODAY });
    expect(daysBetween(r.from, r.to)).toBe(366);
  });

  it('refuses invalid input', () => {
    expect(normaliseCustom({ from: '', to: TODAY }, 'from', TODAY)).toBeNull();
  });
});

describe('formatting', () => {
  it('formats rupees, whole or with paise', () => {
    expect(formatMoney(1250)).toBe(`${R}1,250`);
    expect(formatMoney(99.5)).toBe(`${R}99.50`);
    expect(formatMoney(1991251.5)).toBe(`${R}19,91,251.50`);
    expect(formatMoney(0)).toBe(`${R}0`);
    expect(formatMoney(null)).toBe('-');
    expect(formatMoney('abc')).toBe('-');
  });

  it('compacts axis labels in k, lakh and crore', () => {
    expect(formatCompactMoney(0)).toBe(`${R}0`);
    expect(formatCompactMoney(950)).toBe(`${R}950`);
    expect(formatCompactMoney(12500)).toBe(`${R}12.5k`);
    expect(formatCompactMoney(250000)).toBe(`${R}2.5L`);
    expect(formatCompactMoney(12000000)).toBe(`${R}1.2Cr`);
  });

  it('formats hours', () => {
    expect(formatHour(0)).toBe('12 am');
    expect(formatHour(9)).toBe('9 am');
    expect(formatHour(12)).toBe('12 pm');
    expect(formatHour(13)).toBe('1 pm');
    expect(formatHour(23)).toBe('11 pm');
    expect(shortHour(0)).toBe('12a');
    expect(shortHour(18)).toBe('6p');
    expect(formatHourRange(23)).toBe('11 pm to 12 am');
  });

  it('formats shares', () => {
    expect(formatShare(0.8187)).toBe('81.9%');
    expect(formatShare(0.5)).toBe('50.0%');
    expect(formatShare(0)).toBe('0.0%');
    expect(formatShare(0.0004)).toBe('<0.1%');
    expect(formatShare(Number.NaN)).toBe('0.0%');
  });

  it('writes time stamps on the India clock', () => {
    const iso = '2026-12-10T07:35:00Z'; // 1:05 pm in India
    expect(formatStamp(iso, '2026-12-10')).toMatch(/^today at 1:05\s?pm$/i);
    expect(formatStamp(iso, '2026-12-11')).toMatch(/^10 Dec at 1:05\s?pm$/i);
    expect(formatStamp(null, TODAY)).toBe('');
    expect(formatStamp('nonsense', TODAY)).toBe('');
  });
});

describe('describeChange', () => {
  it('reports up, down and flat as a percent', () => {
    expect(describeChange(120, 100)).toEqual({ kind: 'up', label: '+20%', percent: 20 });
    expect(describeChange(80, 100)).toEqual({ kind: 'down', label: '-20%', percent: -20 });
    expect(describeChange(110.5, 100).label).toBe('+10.5%');
    expect(describeChange(100, 100).kind).toBe('flat');
    expect(describeChange(100.04, 100).kind).toBe('flat');
  });

  it('handles an empty previous period', () => {
    expect(describeChange(5, 0).kind).toBe('new');
    expect(describeChange(0, 0).kind).toBe('flat');
  });

  it('says nothing when a side is missing', () => {
    expect(describeChange(null, 5).kind).toBe('none');
    expect(describeChange(5, null).kind).toBe('none');
  });

  it('reports ratings in stars', () => {
    expect(describeRatingChange(4.2, 3.9)).toMatchObject({ kind: 'up', label: '+0.3' });
    expect(describeRatingChange(3.9, 4.2)).toMatchObject({ kind: 'down', label: '-0.3' });
    expect(describeRatingChange(4, 4).kind).toBe('flat');
    expect(describeRatingChange(4, null).kind).toBe('none');
  });
});

const REPORT = {
  range: { from: '2026-03-02', to: '2026-03-04', days: 3, group: 'day' },
  previous: { from: '2026-02-27', to: '2026-03-01' },
  coverage: { missingDays: 0, lastComputedAt: '2026-03-10T05:00:00.000Z' },
  totals: {
    revenue: 710.75,
    appRevenue: 530.75,
    walkinRevenue: 180,
    tickets: 6,
    appOrders: 4,
    walkinBills: 2,
    avgTicket: 118.46,
    itemsSold: 8,
  },
  previousTotals: {
    revenue: 0,
    appRevenue: 0,
    walkinRevenue: 0,
    tickets: 0,
    appOrders: 0,
    walkinBills: 0,
    avgTicket: null,
    itemsSold: 0,
  },
  trend: [
    { key: '2026-03-02', from: '2026-03-02', to: '2026-03-02', days: 1, revenue: 100, appRevenue: 60, walkinRevenue: 40, tickets: 2, appOrders: 1, walkinBills: 1 },
    { key: '2026-03-03', from: '2026-03-03', to: '2026-03-03', days: 1, revenue: 250.5, appRevenue: 200.5, walkinRevenue: 50, tickets: 2, appOrders: 2, walkinBills: 0 },
  ],
  hourly: {
    hours: [
      { hour: 10, appRevenue: 300.5, appOrders: 2, walkinRevenue: 120, walkinBills: 1, revenue: 420.5, tickets: 3 },
      { hour: 13, appRevenue: 230.25, appOrders: 2, walkinRevenue: 0, walkinBills: 0, revenue: 230.25, tickets: 2 },
    ],
    peak: { hour: 10, revenue: 420.5, tickets: 3 },
    untimedWalkin: { bills: 1, revenue: 60 },
  },
  feedback: { count: 3, average: 3.67, stars: [0, 1, 1, 1, 0], previous: { count: 0, average: null } },
};

describe('buildKpis', () => {
  const kpis = buildKpis(REPORT);
  const byId = Object.fromEntries(kpis.map((k) => [k.id, k]));

  it('returns the six cards in order', () => {
    expect(kpis.map((k) => k.id)).toEqual(['revenue', 'tickets', 'avgTicket', 'items', 'peak', 'rating']);
  });

  it('formats the values', () => {
    expect(byId.revenue.value).toBe(`${R}710.75`);
    expect(byId.tickets.value).toBe('6');
    expect(byId.avgTicket.value).toBe(`${R}118.46`);
    expect(byId.items.value).toBe('8');
    expect(byId.peak.value).toBe('10 am to 11 am');
    expect(byId.peak.detail).toContain(`${R}420.50`);
    expect(byId.peak.detail).toContain('3 tickets');
    expect(byId.rating.value).toBe('3.7 / 5');
  });

  it('compares with the previous period', () => {
    expect(byId.revenue.change.kind).toBe('new');
    expect(byId.avgTicket.change.kind).toBe('none');
    expect(byId.peak.change.kind).toBe('none');
    expect(byId.rating.change.kind).toBe('none');
  });

  it('survives a report with no sales', () => {
    const empty = buildKpis({ totals: {}, previousTotals: {}, hourly: { peak: null }, feedback: { count: 0, average: null } });
    expect(empty.find((k) => k.id === 'peak').value).toBe('-');
    expect(empty.find((k) => k.id === 'rating').value).toBe('-');
  });
});

describe('trend', () => {
  it('labels buckets by grouping', () => {
    expect(bucketLabel({ from: '2026-03-02' }, 'day')).toBe('2 Mar');
    expect(bucketLabel({ from: '2026-03-02' }, 'week')).toBe('2 Mar');
    expect(bucketLabel({ from: '2026-03-01' }, 'month')).toBe('Mar 2026');
    expect(bucketTitle({ from: '2026-03-02', to: '2026-03-08' }, 'week')).toBe('2 Mar to 8 Mar 2026');
    expect(bucketTitle({ from: '2026-03-02', to: '2026-03-02' }, 'day')).toContain('2 Mar');
    expect(bucketTitle({ from: '2026-03-02', to: '2026-03-02' }, 'day')).toContain('2026');
  });

  it('shapes the report for the chart', () => {
    const data = buildTrendData(REPORT);
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({ label: '2 Mar', revenue: 100, appRevenue: 60, walkinRevenue: 40 });
  });

  it('chooses bars for short series and an area for long ones', () => {
    expect(trendKind(1)).toBe('bar');
    expect(trendKind(14)).toBe('bar');
    expect(trendKind(15)).toBe('area');
  });

  it('summarises for screen readers', () => {
    expect(trendSummary([{ revenue: 100, title: 'A' }, { revenue: 250.5, title: 'B' }], 'day')).toBe(
      `Revenue per day. Total ${R}350.50. Highest ${R}250.50 on B.`,
    );
    expect(trendSummary([], 'day')).toBe('No data for this period.');
  });

  it('describes the comparison period', () => {
    const note = comparisonNote(REPORT);
    expect(note).toContain('previous 3 days');
    expect(note).toContain('27 Feb');
    expect(comparisonNote({})).toBe('');
  });
});

describe('hourly', () => {
  const data = buildHourlyData(REPORT);

  it('always has 24 hours and flags the peak', () => {
    expect(data).toHaveLength(24);
    expect(data[10]).toMatchObject({ hour: 10, revenue: 420.5, isPeak: true, label: '10a' });
    expect(data[11]).toMatchObject({ revenue: 0, isPeak: false });
  });

  it('trims quiet hours at both ends', () => {
    expect(trimIdleHours(data).map((h) => h.hour)).toEqual([10, 11, 12, 13]);
    expect(trimIdleHours(buildHourlyData({}))).toHaveLength(24);
  });

  it('summarises the peak', () => {
    expect(hourlySummary(REPORT)).toBe(`Busiest hour is 10 am to 11 am with ${R}420.50 from 3 tickets.`);
    expect(hourlySummary({})).toBe('No sales with a recorded time in this period.');
  });
});

describe('buildSplit', () => {
  it('splits revenue', () => {
    const s = buildSplit(REPORT, 'revenue');
    expect(s.empty).toBe(false);
    expect(s.total).toBeCloseTo(710.75, 5);
    expect(s.segments.map((x) => x.shareLabel)).toEqual(['74.7%', '25.3%']);
    expect(s.segments[0].offset).toBe(25);
    expect(s.segments[0].dash).toBeCloseTo(74.678, 2);
    expect(s.segments[1].offset).toBeCloseTo(25 - s.segments[0].dash, 5);
    expect(s.centerLabel).toBe(`${R}710.75`);
  });

  it('splits the number of orders and bills', () => {
    const s = buildSplit(REPORT, 'count');
    expect(s.segments.map((x) => x.shareLabel)).toEqual(['66.7%', '33.3%']);
    expect(s.totalLabel).toBe('6');
  });

  it('is empty when nothing sold', () => {
    const s = buildSplit({ totals: {} }, 'revenue');
    expect(s.empty).toBe(true);
    expect(s.segments.every((x) => x.share === 0)).toBe(true);
  });
});

describe('items', () => {
  const items = [
    { key: 'a', name: 'A', qty: 10, revenue: 100 },
    { key: 'b', name: 'B', qty: 3, revenue: 300 },
    { key: 'c', name: 'C', qty: 5, revenue: 50 },
    { key: 'd', name: 'D', qty: 5, revenue: 70 },
    { key: 'e', name: 'E', qty: 0, revenue: 0 },
  ];
  const names = (rows) => rows.map((r) => r.name);

  it('ranks best sellers by revenue or quantity', () => {
    expect(names(rankItems(items, { by: 'revenue' }))).toEqual(['B', 'A', 'D', 'C']);
    expect(names(rankItems(items, { by: 'qty' }))).toEqual(['A', 'D', 'C', 'B']);
    expect(names(rankItems(items, { by: 'revenue', limit: 2 }))).toEqual(['B', 'A']);
  });

  it('ranks the least sold, never listing items with no sales', () => {
    expect(names(rankItems(items, { by: 'qty', order: 'asc' }))).toEqual(['B', 'C', 'D', 'A']);
  });

  it('breaks full ties by name', () => {
    const tied = [
      { key: 'z', name: 'Zed', qty: 1, revenue: 10 },
      { key: 'p', name: 'Apple', qty: 1, revenue: 10 },
    ];
    expect(names(rankItems(tied, { order: 'asc' }))).toEqual(['Apple', 'Zed']);
  });

  it('shortens long names', () => {
    expect(shortName('Chicken Biryani Special', 10)).toBe('Chicken...');
    expect(shortName('Tea', 10)).toBe('Tea');
  });

  it('sorts categories and scales their bars to the biggest one', () => {
    const rows = buildCategories({
      categories: [
        { category: 'Drinks', revenue: 300, qty: 20, items: 2, share: 0.3 },
        { category: 'Uncategorised', revenue: 100, qty: 1, items: 1, share: 0.1 },
        { category: 'Mains', revenue: 600, qty: 10, items: 3, share: 0.6 },
      ],
    });
    expect(rows.map((r) => r.category)).toEqual(['Mains', 'Drinks', 'Uncategorised']);
    expect(rows.map((r) => r.shareLabel)).toEqual(['60%', '30%', '10%']);
    expect(rows[0].width).toBe(100);
    expect(rows[1].width).toBeCloseTo(50, 5);
    expect(rows[2].width).toBeCloseTo(16.67, 1);
  });
});

describe('feedback', () => {
  it('keeps star counts that already run 1 to 5', () => {
    expect(orientStars({ stars: [0, 0, 1, 1, 1], average: 4 })).toEqual([0, 0, 1, 1, 1]);
  });

  it('flips counts that arrive 5 to 1, using the average to tell', () => {
    expect(orientStars({ stars: [1, 1, 1, 0, 0], average: 4 })).toEqual([0, 0, 1, 1, 1]);
  });

  it('trusts the order when there is no average', () => {
    expect(orientStars({ stars: [1, 0, 0, 0, 2], average: null })).toEqual([1, 0, 0, 0, 2]);
    expect(orientStars({})).toEqual([0, 0, 0, 0, 0]);
  });

  it('lists 5 stars first with each share', () => {
    const rows = buildStarRows({ stars: [0, 0, 1, 1, 1], average: 4 });
    expect(rows.map((r) => r.rating)).toEqual([5, 4, 3, 2, 1]);
    expect(rows.map((r) => r.count)).toEqual([1, 1, 1, 0, 0]);
    expect(rows[0].share).toBeCloseTo(0.3333, 3);
    expect(buildStarRows({}).every((r) => r.share === 0)).toBe(true);
  });

  it('labels the rating trend and keeps gaps as null', () => {
    const data = buildFeedbackTrend({
      range: { group: 'day' },
      trend: [{ key: '2026-03-02', from: '2026-03-02', days: 1 }],
      feedback: {
        trend: [
          { key: '2026-03-02', count: 2, average: 4.5 },
          { key: '2026-03-03', count: 0, average: null },
        ],
      },
    });
    expect(data).toEqual([
      { key: '2026-03-02', label: '2 Mar', average: 4.5, count: 2 },
      { key: '2026-03-03', label: '3 Mar', average: null, count: 0 },
    ]);
  });
});

describe('notices', () => {
  it('detects an empty report', () => {
    expect(isEmptyReport(null)).toBe(true);
    expect(isEmptyReport({ totals: { tickets: 0 } })).toBe(true);
    expect(isEmptyReport(REPORT)).toBe(false);
  });

  it('warns about days that are not summarised yet', () => {
    expect(coverageNotice({ coverage: { missingDays: 0 } })).toBeNull();
    expect(coverageNotice({ coverage: { missingDays: 1 } })).toBe(
      '1 day in this period has not been summarised yet, so the totals may look low.',
    );
    expect(coverageNotice({ coverage: { missingDays: 3 } })).toBe(
      '3 days in this period have not been summarised yet, so the totals may look low.',
    );
  });

  it('describes the last job run', () => {
    expect(describeRun(null, TODAY)).toBeNull();
    const ok = describeRun({ kind: 'catch-up', ok: true, finishedAt: '2026-12-10T07:35:00Z' }, TODAY);
    expect(ok.ok).toBe(true);
    expect(ok.text).toMatch(/^Catch up finished today at 1:05\s?pm\.$/i);
    const bad = describeRun({ kind: 'nightly', ok: false, error: 'boom', finishedAt: '2026-12-10T07:35:00Z' }, TODAY);
    expect(bad.ok).toBe(false);
    expect(bad.text).toMatch(/^Nightly failed .* boom$/);
  });
});

describe('itemChartRows labels', () => {
  const rows = [
    {
      key: 'm:1',
      name: 'Chicken Bacon Ranch Pizza',
      category: 'Pizza',
      qty: 3,
      revenue: 300,
      appQty: 2,
      appRevenue: 200,
      walkinQty: 1,
      walkinRevenue: 100,
    },
  ];

  it('shortens the axis label to the length it is given and keeps the full name', () => {
    const [row] = itemChartRows(rows, 'revenue', 12);
    expect(row.label).toBe('Chicken B...');
    expect(row.name).toBe('Chicken Bacon Ranch Pizza');
  });

  it('defaults to 20 characters', () => {
    expect(itemChartRows(rows, 'revenue')[0].label).toBe('Chicken Bacon Ran...');
  });
});