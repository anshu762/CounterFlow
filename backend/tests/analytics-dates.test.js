import { describe, expect, it } from 'vitest';
import {
  addDays,
  bucketStart,
  chunkRange,
  countDays,
  eachDay,
  isYmd,
  istHour,
  monthStart,
  weekStart,
} from '../src/modules/analytics/analytics.dates.js';

describe('isYmd', () => {
  it('accepts real dates only', () => {
    expect(isYmd('2026-03-02')).toBe(true);
    expect(isYmd('2028-02-29')).toBe(true);
    expect(isYmd('2026-02-29')).toBe(false);
    expect(isYmd('2026-02-30')).toBe(false);
    expect(isYmd('2026-13-01')).toBe(false);
    expect(isYmd('2026-3-2')).toBe(false);
    expect(isYmd('1999-12-31')).toBe(false);
    expect(isYmd(undefined)).toBe(false);
    expect(isYmd(20260302)).toBe(false);
  });
});

describe('day arithmetic', () => {
  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-10', -34)).toBe('2026-02-04');
  });
  it('counts and lists days inclusively', () => {
    expect(countDays('2026-03-02', '2026-03-02')).toBe(1);
    expect(countDays('2026-03-02', '2026-03-04')).toBe(3);
    expect(eachDay('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });
});

describe('buckets', () => {
  it('starts weeks on Monday and months on the 1st', () => {
    expect(weekStart('2026-03-02')).toBe('2026-03-02');
    expect(weekStart('2026-03-01')).toBe('2026-02-23');
    expect(weekStart('2026-03-08')).toBe('2026-03-02');
    expect(monthStart('2026-03-19')).toBe('2026-03-01');
    expect(bucketStart('2026-03-19', 'day')).toBe('2026-03-19');
    expect(bucketStart('2026-03-19', 'week')).toBe('2026-03-16');
    expect(bucketStart('2026-03-19', 'month')).toBe('2026-03-01');
  });
});

describe('istHour', () => {
  it('uses India time, not UTC', () => {
    expect(istHour(new Date('2026-03-02T04:30:00Z'))).toBe(10);
    expect(istHour('2026-03-03T18:40:00Z')).toBe(0);
    expect(istHour('2026-03-03T18:29:59Z')).toBe(23);
  });
  it('returns null for missing or invalid input', () => {
    expect(istHour(null)).toBeNull();
    expect(istHour(undefined)).toBeNull();
    expect(istHour('nope')).toBeNull();
  });
});

describe('chunkRange', () => {
  it('splits a range into consecutive pieces', () => {
    expect(chunkRange('2026-01-01', '2026-01-10', 4)).toEqual([
      { from: '2026-01-01', to: '2026-01-04' },
      { from: '2026-01-05', to: '2026-01-08' },
      { from: '2026-01-09', to: '2026-01-10' },
    ]);
    expect(chunkRange('2026-01-01', '2026-01-01', 92)).toEqual([
      { from: '2026-01-01', to: '2026-01-01' },
    ]);
  });
});
