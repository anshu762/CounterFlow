import { describe, it, expect } from 'vitest';
import {
  FEEDBACK_PAGE_SIZE,
  buildFeedbackParams,
  feedbackCategoryLabel,
  filtersToSearch,
  formatAverage,
  formatFeedbackTime,
  hasActiveFilters,
  mergePages,
  nextOffset,
  percentOf,
  readFeedbackFilters,
} from '../src/lib/feedback.js';

const search = (text) => new URLSearchParams(text);

describe('readFeedbackFilters', () => {
  it('uses the defaults when the address has no filters', () => {
    expect(readFeedbackFilters(search(''))).toEqual({ rating: '', category: '', sort: 'newest' });
  });

  it('reads valid filters', () => {
    expect(readFeedbackFilters(search('rating=2&category=billing&sort=lowest'))).toEqual({
      rating: '2',
      category: 'billing',
      sort: 'lowest',
    });
  });

  it('ignores values it does not know', () => {
    expect(readFeedbackFilters(search('rating=9&category=nope&sort=random'))).toEqual({
      rating: '',
      category: '',
      sort: 'newest',
    });
  });
});

describe('filtersToSearch', () => {
  it('writes nothing for the defaults', () => {
    expect(filtersToSearch({ rating: '', category: '', sort: 'newest' }).toString()).toBe('');
  });

  it('writes only the active filters', () => {
    const text = filtersToSearch({ rating: '1', category: '', sort: 'oldest' }).toString();
    expect(text).toBe('rating=1&sort=oldest');
  });

  it('round-trips through readFeedbackFilters', () => {
    const filters = { rating: '4', category: 'wait_time', sort: 'highest' };
    expect(readFeedbackFilters(filtersToSearch(filters))).toEqual(filters);
  });
});

describe('hasActiveFilters', () => {
  it('is true only for a rating or topic filter, not for sorting', () => {
    expect(hasActiveFilters({ rating: '', category: '', sort: 'oldest' })).toBe(false);
    expect(hasActiveFilters({ rating: '3', category: '', sort: 'newest' })).toBe(true);
    expect(hasActiveFilters({ rating: '', category: 'food', sort: 'newest' })).toBe(true);
  });
});

describe('buildFeedbackParams', () => {
  it('sends only sort and the page size by default', () => {
    expect(buildFeedbackParams({ rating: '', category: '', sort: 'newest' })).toEqual({
      sort: 'newest',
      limit: FEEDBACK_PAGE_SIZE,
    });
  });

  it('sends the rating as a number', () => {
    expect(buildFeedbackParams({ rating: '5', category: 'food', sort: 'lowest' })).toEqual({
      sort: 'lowest',
      limit: FEEDBACK_PAGE_SIZE,
      rating: 5,
      category: 'food',
    });
  });
});

describe('mergePages', () => {
  it('joins pages in order and drops repeated ids', () => {
    const pages = [
      { feedback: [{ id: 'a' }, { id: 'b' }] },
      { feedback: [{ id: 'b' }, { id: 'c' }] },
    ];
    expect(mergePages(pages).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('copes with no pages yet', () => {
    expect(mergePages(undefined)).toEqual([]);
  });
});

describe('nextOffset', () => {
  it('stops when there is no more', () => {
    expect(nextOffset({ hasMore: false, offset: 0, feedback: [{}] })).toBeUndefined();
  });

  it('continues after the rows already loaded', () => {
    expect(nextOffset({ hasMore: true, offset: 20, feedback: new Array(20).fill({}) })).toBe(40);
  });
});

describe('percentOf', () => {
  it('rounds and guards against a zero total', () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5, 5)).toBe(100);
    expect(percentOf(0, 0)).toBe(0);
  });
});

describe('formatAverage', () => {
  it('shows one decimal, or a dash when there is none', () => {
    expect(formatAverage(3.4)).toBe('3.4');
    expect(formatAverage(5)).toBe('5.0');
    expect(formatAverage(null)).toBe('-');
    expect(formatAverage(undefined)).toBe('-');
  });
});

describe('feedbackCategoryLabel', () => {
  it('names known topics and falls back to Other', () => {
    expect(feedbackCategoryLabel('wait_time')).toBe('Wait time');
    expect(feedbackCategoryLabel('zzz')).toBe('Other');
  });
});

describe('formatFeedbackTime', () => {
  it('formats a real time and returns an empty string for junk', () => {
    expect(formatFeedbackTime('2025-01-01T12:00:00.000Z')).toMatch(/\d/);
    expect(formatFeedbackTime('not a date')).toBe('');
    expect(formatFeedbackTime(null)).toBe('');
  });
});