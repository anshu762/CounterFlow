import { describe, expect, it } from 'vitest';
import {
  buildFeedbackTrend,
  buildTrend,
  createAnalyticsService,
  totalsOf,
} from '../src/modules/analytics/analytics.service.js';
import { NOW, RANGE, makeSource } from './helpers/analyticsFixtures.js';
import { createMemoryAnalyticsStore } from './helpers/memoryAnalyticsStore.js';

function setup(source = makeSource(), now = () => NOW) {
  const store = createMemoryAnalyticsStore(source);
  const service = createAnalyticsService({ store, now });
  return { store, service };
}
const query = { ...RANGE, group: 'day' };

describe('report on fixed data', () => {
  it('returns exact totals, split and averages', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { totals, range, previous } = await service.report(query);
    expect(range).toEqual({ from: '2026-03-02', to: '2026-03-04', days: 3, group: 'day' });
    expect(previous).toEqual({ from: '2026-02-27', to: '2026-03-01' });
    expect(totals).toEqual({
      revenue: 710.75,
      appRevenue: 530.75,
      walkinRevenue: 180,
      tickets: 6,
      appOrders: 4,
      walkinBills: 2,
      avgTicket: 118.46,
      itemsSold: 8,
    });
  });

  it('has zero totals and no average for an earlier empty period', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { previousTotals } = await service.report(query);
    expect(previousTotals.revenue).toBe(0);
    expect(previousTotals.tickets).toBe(0);
    expect(previousTotals.avgTicket).toBeNull();
  });

  it('builds a zero-filled daily trend', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { trend, coverage } = await service.report(query);
    expect(trend.map((t) => [t.key, t.revenue, t.tickets])).toEqual([
      ['2026-03-02', 630.75, 5],
      ['2026-03-03', 0, 0],
      ['2026-03-04', 80, 1],
    ]);
    expect(coverage.missingDays).toBe(0);
    expect(coverage.lastComputedAt).toBe('2026-03-10T00:00:00.000Z');
  });

  it('reports the peak hour, the best day and walk-in bills without a time', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { hourly, bestDay } = await service.report(query);
    expect(hourly.hours).toHaveLength(24);
    expect(hourly.peak).toEqual({ hour: 10, revenue: 420.5, tickets: 3 });
    expect(hourly.hours[14].revenue).toBe(150.25);
    expect(hourly.hours[0].revenue).toBe(80);
    expect(hourly.untimedWalkin).toEqual({ bills: 1, revenue: 60 });
    expect(bestDay).toEqual({ date: '2026-03-02', revenue: 630.75 });
  });

  it('ranks items and splits by category', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { items, categories } = await service.report(query);
    expect(items.map((i) => [i.name, i.qty, i.revenue])).toEqual([
      ['Americano', 6, 500],
      ['Brownie Special', 1, 60],
      ['Samosa', 1, 50.75],
    ]);
    expect(items[0]).toMatchObject({
      appQty: 4,
      walkinQty: 2,
      appRevenue: 380,
      walkinRevenue: 120,
    });
    expect(categories.map((c) => [c.category, c.revenue])).toEqual([
      ['Hot Coffee', 500],
      ['Uncategorised', 60],
      ['Snacks', 50.75],
    ]);
    expect(categories[0].share).toBeCloseTo(0.8187, 4);
  });

  it('summarises feedback with stars, topics and a trend', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const { feedback } = await service.report(query);
    expect(feedback.count).toBe(3);
    expect(feedback.average).toBe(3.67);
    expect(feedback.stars).toEqual([0, 1, 0, 1, 1]);
    expect(feedback.categories.map((c) => c.category)).toEqual([
      'food',
      'service',
      'wait_time',
      'billing',
      'other',
    ]);
    expect(feedback.categories.find((c) => c.category === 'food')).toEqual({
      category: 'food',
      count: 2,
      average: 4.5,
    });
    expect(feedback.categories.find((c) => c.category === 'service').average).toBeNull();
    expect(feedback.trend).toEqual([
      { key: '2026-03-02', count: 3, average: 3.67 },
      { key: '2026-03-03', count: 0, average: null },
      { key: '2026-03-04', count: 0, average: null },
    ]);
    expect(feedback.previous).toEqual({ count: 0, average: null });
  });

  it('says how many days have not been calculated yet', async () => {
    const { service } = setup();
    const before = await service.report(query);
    expect(before.coverage.missingDays).toBe(3);
    expect(before.totals.revenue).toBe(0);
    expect(before.coverage.lastComputedAt).toBeNull();
  });
});

describe('recompute is idempotent and follows the source', () => {
  it('gives the same report when run twice', async () => {
    const { service } = setup();
    await service.recompute(RANGE);
    const first = await service.report(query);
    await service.recompute(RANGE);
    const second = await service.report(query);
    expect(second).toEqual(first);
  });

  it('drops a walk-in bill that was deleted after the first run', async () => {
    const { service, store } = setup();
    await service.recompute(RANGE);
    expect((await service.report(query)).totals.revenue).toBe(710.75);
    store.source.walkinBills = store.source.walkinBills.filter((b) => b.billTime !== '10:20:00');
    store.source.walkinItems = store.source.walkinItems.filter((i) => i.name !== '  americano ');
    await service.recompute(RANGE);
    const after = await service.report(query);
    expect(after.totals.walkinRevenue).toBe(60);
    expect(after.totals.revenue).toBe(590.75);
    expect(after.totals.walkinBills).toBe(1);
    expect(after.hourly.hours[10].walkinBills).toBe(0);
    expect(after.items.find((i) => i.name === 'Americano').walkinQty).toBe(0);
  });
});

describe('grouping', () => {
  it('groups by Monday weeks and clips the first one to the range', () => {
    const dailyRows = [];
    const { rows, missingDays } = buildTrend({
      from: '2026-03-01',
      to: '2026-03-08',
      group: 'week',
      dailyRows,
    });
    expect(rows.map((r) => [r.key, r.days])).toEqual([
      ['2026-03-01', 1],
      ['2026-03-02', 7],
    ]);
    expect(missingDays).toBe(8);
  });

  it('groups by calendar month', () => {
    const { rows } = buildTrend({
      from: '2026-02-27',
      to: '2026-03-02',
      group: 'month',
      dailyRows: [],
    });
    expect(rows.map((r) => [r.key, r.days])).toEqual([
      ['2026-02-27', 2],
      ['2026-03-01', 2],
    ]);
  });

  it('adds up money in whole paise', () => {
    const rows = [
      {
        appRevenue: 0.1,
        walkinRevenue: 0,
        appOrders: 1,
        walkinBills: 0,
        appItems: 1,
        walkinItems: 0,
      },
      {
        appRevenue: 0.2,
        walkinRevenue: 0,
        appOrders: 1,
        walkinBills: 0,
        appItems: 1,
        walkinItems: 0,
      },
    ];
    expect(totalsOf(rows).revenue).toBe(0.3);
    expect(totalsOf([]).avgTicket).toBeNull();
  });

  it('keeps empty feedback buckets so the line has no holes', () => {
    const trend = buildFeedbackTrend({
      from: '2026-03-01',
      to: '2026-03-08',
      group: 'week',
      rows: [
        { date: '2026-03-03', count: 2, ratingSum: 9, stars: [0, 0, 0, 1, 1], category: 'food' },
      ],
    });
    expect(trend).toEqual([
      { key: '2026-03-01', count: 0, average: null },
      { key: '2026-03-02', count: 2, average: 4.5 },
    ]);
  });
});

describe('range rules', () => {
  it('rejects bad, reversed, too long and future ranges with a 400', async () => {
    const { service } = setup();
    const bad = [
      { from: 'nope', to: '2026-03-04' },
      { from: '2026-03-04', to: '2026-03-02' },
      { from: '2025-01-01', to: '2026-03-04' },
      { from: '2026-03-04', to: '2026-03-11' },
    ];
    for (const range of bad) {
      await expect(service.report({ ...range, group: 'day' })).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(service.recompute(range)).rejects.toMatchObject({ status: 400 });
    }
  });

  it('accepts exactly 366 days', async () => {
    const { service } = setup();
    const result = await service.report({ from: '2025-03-10', to: '2026-03-10', group: 'month' });
    expect(result.range.days).toBe(366);
  });
});

describe('jobs', () => {
  it('refreshes the last 7 days, at most once per cooldown', async () => {
    let at = NOW;
    const { service, store } = setup(makeSource(), () => at);
    expect((await service.refresh()).status).toBe('done');
    expect(store.state.calls).toEqual([{ from: '2026-03-04', to: '2026-03-10' }]);
    at = new Date(NOW.getTime() + 10_000);
    expect((await service.refresh()).status).toBe('recent');
    expect(store.state.calls).toHaveLength(1);
    at = new Date(NOW.getTime() + 46_000);
    expect((await service.refresh()).status).toBe('done');
    expect(store.state.calls).toHaveLength(2);
  });

  it('runs the nightly job over a rolling 35 day window', async () => {
    const { service, store } = setup();
    await service.nightly();
    expect(store.state.calls).toEqual([{ from: '2026-02-04', to: '2026-03-10' }]);
  });

  it('backfills from the first order on a fresh database', async () => {
    const source = makeSource();
    source.orders = [
      { businessDate: '2026-01-10', placedAt: new Date('2026-01-10T05:00:00Z'), grandTotal: 10 },
    ];
    const { service, store } = setup(source);
    await service.catchUp();
    expect(store.state.calls).toEqual([{ from: '2026-01-10', to: '2026-03-10' }]);
    expect(await store.dailyRows('2026-01-01', '2026-03-10')).toHaveLength(60);
  });

  it('only refreshes the window when the summaries are recent', async () => {
    const { service, store } = setup();
    await service.recompute({ from: '2026-03-01', to: '2026-03-09' });
    store.state.calls.length = 0;
    await service.catchUp();
    expect(store.state.calls).toEqual([{ from: '2026-02-04', to: '2026-03-10' }]);
  });

  it('fills a gap longer than the window after a long sleep', async () => {
    const { service, store } = setup();
    await service.recompute({ from: '2025-12-25', to: '2025-12-31' });
    store.state.calls.length = 0;
    await service.catchUp();
    expect(store.state.calls).toEqual([{ from: '2026-01-01', to: '2026-03-10' }]);
  });

  it('works through a long range in chunks of at most 92 days', async () => {
    const { service, store } = setup();
    await service.recompute({ from: '2025-08-23', to: '2026-03-10' });
    expect(store.state.calls).toEqual([
      { from: '2025-08-23', to: '2025-11-22' },
      { from: '2025-11-23', to: '2026-02-22' },
      { from: '2026-02-23', to: '2026-03-10' },
    ]);
  });

  it('records the last run and survives a failure', async () => {
    const { service, store } = setup();
    store.state.failWith = new Error('database down');
    await expect(service.recompute(RANGE)).rejects.toThrow('database down');
    const failed = await service.status();
    expect(failed.lastRun).toMatchObject({ kind: 'manual', ok: false });
    expect(JSON.stringify(failed.lastRun)).not.toContain('database down');
    store.state.failWith = null;
    expect((await service.recompute(RANGE)).status).toBe('done');
    expect((await service.status()).lastRun).toMatchObject({ ok: true, days: 3 });
  });
});

describe('concurrent recompute', () => {
  it('lets one run at a time and tells the other to wait', async () => {
    const { service, store } = setup();
    let release;
    store.state.gate = new Promise((resolve) => {
      release = resolve;
    });
    const first = service.recompute(RANGE);
    const second = await service.recompute(RANGE);
    expect(second).toEqual({ status: 'busy' });
    release();
    expect((await first).status).toBe('done');
    expect(store.state.calls).toHaveLength(1);
    store.state.gate = null;
    expect((await service.recompute(RANGE)).status).toBe('done');
  });

  it('reports busy when another process holds the database lock', async () => {
    const { service, store } = setup();
    store.state.lockedElsewhere = true;
    expect(await service.recompute(RANGE)).toEqual({ status: 'busy' });
    expect(await store.dailyRows('2026-03-01', '2026-03-10')).toEqual([]);
    store.state.lockedElsewhere = false;
    expect((await service.recompute(RANGE)).status).toBe('done');
  });
});
