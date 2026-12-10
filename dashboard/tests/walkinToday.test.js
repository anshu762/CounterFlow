import { describe, expect, it } from 'vitest';
import { buildWalkinTile, indiaToday } from '../src/lib/walkinToday.js';

const money = (n) => `Rs ${n}`;

describe('indiaToday', () => {
  it('uses the India calendar, not UTC', () => {
    expect(indiaToday(new Date('2026-03-01T18:29:59Z'))).toBe('2026-03-01');
    expect(indiaToday(new Date('2026-03-01T18:30:00Z'))).toBe('2026-03-02');
  });
});

describe('buildWalkinTile', () => {
  it('shows an empty state for no bills', () => {
    const tile = buildWalkinTile({ date: '2026-03-01', bills: 0, total: 0 }, money);
    expect(tile.empty).toBe(true);
    expect(tile.billsLabel).toBe('0');
    expect(tile.averageLabel).toBe('-');
  });

  it('computes bills, total and average', () => {
    const tile = buildWalkinTile({ bills: 3, total: 1000 }, money);
    expect(tile.empty).toBe(false);
    expect(tile.billsLabel).toBe('3');
    expect(tile.totalLabel).toBe('Rs 1000');
    expect(tile.averageLabel).toBe('Rs 333.33');
  });

  it('accepts numbers sent as strings', () => {
    const tile = buildWalkinTile({ bills: '2', total: '450.50' }, money);
    expect(tile.billsLabel).toBe('2');
    expect(tile.totalLabel).toBe('Rs 450.5');
  });

  it('survives missing or bad data', () => {
    expect(buildWalkinTile(undefined, money).empty).toBe(true);
    expect(buildWalkinTile({ bills: 'x', total: 'y' }, money).empty).toBe(true);
    expect(buildWalkinTile({ bills: -4, total: -9 }, money).totalLabel).toBe('Rs 0');
  });
});