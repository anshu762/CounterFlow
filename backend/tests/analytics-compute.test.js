import { describe, expect, it } from 'vitest';
import {
  buildSummaries,
  hourOfTime,
  normalizeName,
  pickPeakHour,
} from '../src/modules/analytics/analytics.compute.js';
import { RANGE, makeSource } from './helpers/analyticsFixtures.js';

const build = (extra = {}) => buildSummaries({ ...RANGE, ...makeSource(), ...extra });

describe('buildSummaries: daily rows', () => {
  it('totals each day exactly and fills empty days with zeros', () => {
    const { daily } = build();
    expect(daily.map((d) => d.date)).toEqual(['2026-03-02', '2026-03-03', '2026-03-04']);
    expect(daily[0]).toEqual({
      date: '2026-03-02',
      appRevenue: 450.75,
      appOrders: 3,
      appItems: 4,
      walkinRevenue: 180,
      walkinBills: 2,
      walkinItems: 3,
      peakHour: 10,
      appPeakHour: 10,
      walkinPeakHour: 10,
    });
    expect(daily[1]).toEqual({
      date: '2026-03-03',
      appRevenue: 0,
      appOrders: 0,
      appItems: 0,
      walkinRevenue: 0,
      walkinBills: 0,
      walkinItems: 0,
      peakHour: null,
      appPeakHour: null,
      walkinPeakHour: null,
    });
  });

  it('puts an order placed at 00:10 IST on its business day, in hour 0', () => {
    const { daily, hourly } = build();
    expect(daily[2]).toMatchObject({
      date: '2026-03-04',
      appRevenue: 80,
      appOrders: 1,
      peakHour: 0,
      appPeakHour: 0,
      walkinPeakHour: null,
    });
    expect(hourly.find((h) => h.date === '2026-03-04').hour).toBe(0);
  });

  it('ignores rows outside the range', () => {
    const source = makeSource();
    source.orders.push({
      businessDate: '2026-03-05',
      placedAt: new Date('2026-03-05T05:00:00Z'),
      grandTotal: 999,
    });
    source.walkinBills.push({ billDate: '2026-03-01', billTime: '09:00:00', grandTotal: 999 });
    const { daily } = buildSummaries({ ...RANGE, ...source });
    expect(daily.reduce((sum, d) => sum + d.appRevenue + d.walkinRevenue, 0)).toBe(710.75);
  });

  it('gives the same answer every time (safe to re-run)', () => {
    expect(build()).toEqual(build());
  });
});

describe('buildSummaries: hourly rows', () => {
  it('lists only hours with sales, in IST, walk-ins by their bill time', () => {
    expect(build().hourly).toEqual([
      {
        date: '2026-03-02',
        hour: 10,
        appRevenue: 300.5,
        appOrders: 2,
        walkinRevenue: 120,
        walkinBills: 1,
      },
      {
        date: '2026-03-02',
        hour: 14,
        appRevenue: 150.25,
        appOrders: 1,
        walkinRevenue: 0,
        walkinBills: 0,
      },
      {
        date: '2026-03-04',
        hour: 0,
        appRevenue: 80,
        appOrders: 1,
        walkinRevenue: 0,
        walkinBills: 0,
      },
    ]);
  });
});

describe('buildSummaries: items', () => {
  it('merges app and walk-in sales of the same menu item and keeps unknown walk-in items apart', () => {
    const rows = build().items.filter((i) => i.date === '2026-03-02');
    expect(rows).toEqual([
      {
        date: '2026-03-02',
        itemKey: 'm:m1',
        name: 'Americano',
        category: 'Hot Coffee',
        appQty: 3,
        appRevenue: 300,
        walkinQty: 2,
        walkinRevenue: 120,
      },
      {
        date: '2026-03-02',
        itemKey: 'm:m2',
        name: 'Samosa',
        category: 'Snacks',
        appQty: 1,
        appRevenue: 50.75,
        walkinQty: 0,
        walkinRevenue: 0,
      },
      {
        date: '2026-03-02',
        itemKey: 'n:brownie special',
        name: 'Brownie Special',
        category: 'Uncategorised',
        appQty: 0,
        appRevenue: 0,
        walkinQty: 1,
        walkinRevenue: 60,
      },
    ]);
  });
});

describe('buildSummaries: feedback', () => {
  it('groups ratings by day and topic with a star histogram', () => {
    expect(build().feedback).toEqual([
      { date: '2026-03-02', category: 'food', count: 2, ratingSum: 9, stars: [0, 0, 0, 1, 1] },
      { date: '2026-03-02', category: 'wait_time', count: 1, ratingSum: 2, stars: [0, 1, 0, 0, 0] },
    ]);
  });

  it('files unknown topics under other and skips impossible ratings', () => {
    const source = makeSource();
    source.feedback.push(
      { businessDate: '2026-03-03', rating: 3, category: 'weird' },
      { businessDate: '2026-03-03', rating: 9, category: 'food' },
      { businessDate: '2026-03-03', rating: 0, category: 'food' },
    );
    const { feedback } = buildSummaries({ ...RANGE, ...source });
    expect(feedback.filter((f) => f.date === '2026-03-03')).toEqual([
      { date: '2026-03-03', category: 'other', count: 1, ratingSum: 3, stars: [0, 0, 1, 0, 0] },
    ]);
  });
});

describe('helpers', () => {
  it('breaks peak-hour ties by tickets, then by the earlier hour', () => {
    expect(
      pickPeakHour([
        { hour: 3, paise: 500, count: 1 },
        { hour: 5, paise: 500, count: 2 },
        { hour: 7, paise: 500, count: 2 },
      ]),
    ).toBe(5);
    expect(pickPeakHour([])).toBeNull();
    expect(pickPeakHour([{ hour: 4, paise: 0, count: 0 }])).toBeNull();
    expect(pickPeakHour([{ hour: 0, paise: 100, count: 1 }])).toBe(0);
  });
  it('reads the hour of a bill time and normalises names', () => {
    expect(hourOfTime('10:20:00')).toBe(10);
    expect(hourOfTime('0:05')).toBe(0);
    expect(hourOfTime('24:00:00')).toBeNull();
    expect(hourOfTime(null)).toBeNull();
    expect(normalizeName('  Cold   COFFEE ')).toBe('cold coffee');
  });
});
