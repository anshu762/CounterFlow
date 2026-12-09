import { describe, it, expect } from 'vitest';
import {
  HISTORY_PAGE_SIZE,
  buildHistoryParams,
  categoryLabel,
  filtersToSearch,
  formatBusinessDate,
  formatDateTime,
  isValidDateText,
  itemCount,
  mergePages,
  nextOffset,
  readFilters,
  statusLabel,
  timeline,
} from '../src/lib/orderHistory.js';

describe('isValidDateText', () => {
  it('accepts real calendar dates', () => {
    expect(isValidDateText('2025-01-15')).toBe(true);
    expect(isValidDateText('2024-02-29')).toBe(true);
  });

  it('rejects impossible dates and wrong formats', () => {
    for (const bad of ['2025-02-30', '2025-13-01', '15-01-2025', '2025-1-5', '', null, undefined]) {
      expect(isValidDateText(bad)).toBe(false);
    }
  });
});

describe('buildHistoryParams', () => {
  it('leaves out date and status for the default view', () => {
    const params = buildHistoryParams({
      dateMode: 'today',
      pickedDate: '',
      status: 'all',
      sort: 'newest',
    });
    expect(params).toEqual({ sort: 'newest', limit: HISTORY_PAGE_SIZE });
  });

  it('asks for every date', () => {
    const params = buildHistoryParams({ dateMode: 'all', pickedDate: '', status: 'all', sort: 'newest' });
    expect(params.date).toBe('all');
  });

  it('uses a picked date', () => {
    const params = buildHistoryParams({
      dateMode: 'pick',
      pickedDate: '2025-01-15',
      status: 'all',
      sort: 'newest',
    });
    expect(params.date).toBe('2025-01-15');
  });

  it('returns null while a picked date is missing or invalid', () => {
    for (const pickedDate of ['', '2025-02-30']) {
      expect(buildHistoryParams({ dateMode: 'pick', pickedDate, status: 'all', sort: 'newest' })).toBeNull();
    }
  });

  it('passes a status filter and falls back to newest', () => {
    const params = buildHistoryParams({
      dateMode: 'today',
      pickedDate: '',
      status: 'completed',
      sort: 'whatever',
    });
    expect(params.status).toBe('completed');
    expect(params.sort).toBe('newest');
  });
});

describe('mergePages', () => {
  it('joins pages and drops repeated orders', () => {
    const pages = [{ orders: [{ id: 'a' }, { id: 'b' }] }, { orders: [{ id: 'b' }, { id: 'c' }] }];
    expect(mergePages(pages).map((o) => o.id)).toEqual(['a', 'b', 'c']);
  });

  it('copes with missing data', () => {
    expect(mergePages(undefined)).toEqual([]);
    expect(mergePages([undefined, {}])).toEqual([]);
  });
});

describe('nextOffset', () => {
  it('stops when there is no more', () => {
    expect(nextOffset({ hasMore: false, offset: 0, orders: [{}] })).toBeUndefined();
    expect(nextOffset(undefined)).toBeUndefined();
  });

  it('continues after the rows already loaded', () => {
    expect(nextOffset({ hasMore: true, offset: 25, orders: new Array(25).fill({}) })).toBe(50);
  });
});

describe('filters in the address bar', () => {
  it('uses the defaults for an empty address', () => {
    expect(readFilters(new URLSearchParams(''))).toEqual({
      dateMode: 'today',
      pickedDate: '',
      status: 'all',
      sort: 'newest',
    });
  });

  it('reads the filters', () => {
    const f = readFilters(new URLSearchParams('date=pick&on=2025-01-15&status=cancelled&sort=oldest'));
    expect(f).toEqual({
      dateMode: 'pick',
      pickedDate: '2025-01-15',
      status: 'cancelled',
      sort: 'oldest',
    });
  });

  it('ignores unknown values', () => {
    const f = readFilters(new URLSearchParams('date=nope&status=nope&sort=nope'));
    expect(f.dateMode).toBe('today');
    expect(f.status).toBe('all');
    expect(f.sort).toBe('newest');
  });

  it('writes only the values that differ from the defaults', () => {
    expect(
      filtersToSearch({ dateMode: 'today', pickedDate: '', status: 'all', sort: 'newest' }),
    ).toEqual({});
    expect(
      filtersToSearch({ dateMode: 'pick', pickedDate: '2025-01-15', status: 'ready', sort: 'oldest' }),
    ).toEqual({ date: 'pick', on: '2025-01-15', status: 'ready', sort: 'oldest' });
  });

  it('round-trips through the address bar', () => {
    const filters = { dateMode: 'all', pickedDate: '', status: 'completed', sort: 'oldest' };
    const back = readFilters(new URLSearchParams(filtersToSearch(filters)));
    expect(back).toEqual(filters);
  });
});

describe('timeline', () => {
  it('turns history rows into labelled steps', () => {
    const steps = timeline([
      { from: null, to: 'placed', actorType: 'customer', reason: null, at: '2025-01-15T05:00:00.000Z' },
      { from: 'placed', to: 'cancelled', actorType: 'admin', reason: 'Out of milk', at: '2025-01-15T05:05:00.000Z' },
    ]);
    expect(steps.map((s) => s.label)).toEqual(['Order placed', 'Cancelled']);
    expect(steps.map((s) => s.who)).toEqual(['customer', 'staff']);
    expect(steps[1].reason).toBe('Out of milk');
  });

  it('copes with a missing history', () => {
    expect(timeline(undefined)).toEqual([]);
  });
});

describe('labels and formatting', () => {
  it('labels statuses and feedback categories', () => {
    expect(statusLabel('placed')).toBe('New');
    expect(statusLabel('weird')).toBe('weird');
    expect(categoryLabel('wait_time')).toBe('Wait time');
  });

  it('counts the quantity across lines', () => {
    expect(itemCount({ items: [{ quantity: 2 }, { quantity: 3 }] })).toBe(5);
    expect(itemCount({})).toBe(0);
  });

  it('formats nothing for a missing or invalid time', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime('not a date')).toBe('');
  });

  it('formats a valid time in Indian time', () => {
    const text = formatDateTime('2025-01-15T05:00:00.000Z');
    expect(text).toContain('15');
    expect(text).toContain('Jan');
  });

  it('formats a business date', () => {
    const text = formatBusinessDate('2025-01-15');
    expect(text).toContain('15');
    expect(text).toContain('Jan');
    expect(text).toContain('2025');
    expect(formatBusinessDate('bad')).toBe('');
  });
});