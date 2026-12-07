import { describe, it, expect } from 'vitest';
import { businessDateOf } from '../src/utils/businessDate.js';

describe('businessDateOf (Asia/Kolkata)', () => {
  it('uses the Indian calendar day, not UTC', () => {
    // 18:29:59 UTC is 23:59:59 in India
    expect(businessDateOf(new Date('2025-01-01T18:29:59Z'))).toBe('2025-01-01');
    // 18:30:00 UTC is midnight in India, so the next day
    expect(businessDateOf(new Date('2025-01-01T18:30:00Z'))).toBe('2025-01-02');
  });

  it('handles the end of a year', () => {
    expect(businessDateOf(new Date('2025-12-31T20:00:00Z'))).toBe('2026-01-01');
  });

  it('returns YYYY-MM-DD', () => {
    expect(businessDateOf(new Date('2025-03-10T08:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
