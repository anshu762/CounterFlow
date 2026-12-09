import { describe, expect, it } from 'vitest';
import {
  buildStats,
  formatDayLabel,
  formatMinutes,
  formatRating,
  formatUpdated,
} from '../src/lib/overview';

const SUMMARY = {
  businessDate: '2026-03-06',
  orders: {
    total: 10,
    active: 4,
    completed: 5,
    cancelled: 1,
    byStatus: { placed: 2, accepted: 1, preparing: 1, ready: 0, completed: 5, cancelled: 1 },
  },
  sales: { total: 1234.5, collected: 1000, pending: 234.5, averageOrder: 137.17 },
  prepMinutes: 7,
  feedback: { count: 3, average: 4.33 },
  generatedAt: '2026-03-06T11:05:00.000Z',
};

const money = (n) => `Rs ${n}`;

describe('formatMinutes', () => {
  it('formats minutes and hours, and dashes a missing value', () => {
    expect(formatMinutes(null)).toBe('-');
    expect(formatMinutes(undefined)).toBe('-');
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(135)).toBe('2 h 15 min');
  });
});

describe('formatRating', () => {
  it('shows one decimal, or a dash with no ratings', () => {
    expect(formatRating({ count: 0, average: null })).toBe('-');
    expect(formatRating(undefined)).toBe('-');
    expect(formatRating({ count: 1, average: 5 })).toBe('5.0 / 5');
    expect(formatRating({ count: 3, average: 4.33 })).toBe('4.3 / 5');
  });
});

describe('buildStats', () => {
  it('builds the eight tiles in order', () => {
    const stats = buildStats(SUMMARY, money);
    expect(stats.map((s) => s.key)).toEqual([
      'orders',
      'active',
      'sales',
      'pending',
      'average',
      'prep',
      'cancelled',
      'rating',
    ]);
    const byKey = Object.fromEntries(stats.map((s) => [s.key, s]));
    expect(byKey.orders.value).toBe('10');
    expect(byKey.orders.hint).toBe('5 completed');
    expect(byKey.active.value).toBe('4');
    expect(byKey.active.hint).toBe('2 waiting to be accepted');
    expect(byKey.sales.value).toBe('Rs 1234.5');
    expect(byKey.sales.hint).toBe('Rs 1000 collected');
    expect(byKey.pending.value).toBe('Rs 234.5');
    expect(byKey.average.value).toBe('Rs 137.17');
    expect(byKey.prep.value).toBe('7 min');
    expect(byKey.cancelled.value).toBe('1');
    expect(byKey.rating.value).toBe('4.3 / 5');
    expect(byKey.rating.hint).toBe('3 reviews');
    expect(byKey.orders.to).toBe('/history');
    expect(byKey.active.to).toBe('/orders');
    expect(byKey.rating.to).toBe('/feedback');
    expect(byKey.sales.to).toBeUndefined();
  });

  it('shows dashes and friendly hints on a quiet day', () => {
    const quiet = {
      ...SUMMARY,
      orders: {
        total: 0,
        active: 0,
        completed: 0,
        cancelled: 0,
        byStatus: { placed: 0, accepted: 0, preparing: 0, ready: 0, completed: 0, cancelled: 0 },
      },
      sales: { total: 0, collected: 0, pending: 0, averageOrder: null },
      prepMinutes: null,
      feedback: { count: 0, average: null },
    };
    const byKey = Object.fromEntries(buildStats(quiet, money).map((s) => [s.key, s]));
    expect(byKey.active.hint).toBe('Nothing waiting');
    expect(byKey.average.value).toBe('-');
    expect(byKey.prep.value).toBe('-');
    expect(byKey.rating.value).toBe('-');
    expect(byKey.rating.hint).toBe('No ratings yet');
  });

  it('uses the singular for one review', () => {
    const one = { ...SUMMARY, feedback: { count: 1, average: 5 } };
    const rating = buildStats(one, money).find((s) => s.key === 'rating');
    expect(rating.hint).toBe('1 review');
  });
});

describe('formatUpdated and formatDayLabel', () => {
  it('formats the update time in India time and ignores bad input', () => {
    expect(formatUpdated('')).toBe('');
    expect(formatUpdated('nope')).toBe('');
    expect(formatUpdated('2026-03-06T11:05:00.000Z')).toMatch(/^Updated 4:35/);
  });
  it('labels the business day and ignores bad input', () => {
    const label = formatDayLabel('2026-03-06');
    expect(label).toMatch(/6/);
    expect(label).toMatch(/Mar/);
    expect(formatDayLabel('nope')).toBe('');
    expect(formatDayLabel(undefined)).toBe('');
  });
});