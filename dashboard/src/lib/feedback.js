export const FEEDBACK_PAGE_SIZE = 20;

export const CATEGORIES = ['food', 'service', 'wait_time', 'billing', 'other'];

const CATEGORY_LABELS = {
  food: 'Food',
  service: 'Service',
  wait_time: 'Wait time',
  billing: 'Billing',
  other: 'Other',
};

export const feedbackCategoryLabel = (category) => CATEGORY_LABELS[category] ?? 'Other';

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'lowest', label: 'Lowest rating first' },
  { value: 'highest', label: 'Highest rating first' },
];

export const RATING_VALUES = ['5', '4', '3', '2', '1'];

export const ratingLabel = (n) => `${n} out of 5`;

// Filters live in the address bar so a reload or a shared link keeps them.
export function readFeedbackFilters(params) {
  const rating = params.get('rating') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? '';
  return {
    rating: RATING_VALUES.includes(rating) ? rating : '',
    category: CATEGORIES.includes(category) ? category : '',
    sort: SORT_OPTIONS.some((o) => o.value === sort) ? sort : 'newest',
  };
}

export function filtersToSearch(filters) {
  const params = new URLSearchParams();
  if (filters.rating) params.set('rating', filters.rating);
  if (filters.category) params.set('category', filters.category);
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  return params;
}

export const hasActiveFilters = (filters) => Boolean(filters.rating || filters.category);

export function buildFeedbackParams(filters) {
  const params = { sort: filters.sort || 'newest', limit: FEEDBACK_PAGE_SIZE };
  if (filters.rating) params.rating = Number(filters.rating);
  if (filters.category) params.category = filters.category;
  return params;
}

// New ratings can arrive between "Load more" clicks and shift the offsets, so drop repeats.
export function mergePages(pages) {
  const seen = new Set();
  const out = [];
  for (const page of pages ?? []) {
    for (const item of page.feedback ?? []) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    }
  }
  return out;
}

export function nextOffset(lastPage) {
  if (!lastPage?.hasMore) return undefined;
  return lastPage.offset + lastPage.feedback.length;
}

export function percentOf(count, total) {
  if (!total) return 0;
  return Math.round((count / total) * 100);
}

export function formatAverage(average) {
  return typeof average === 'number' && Number.isFinite(average) ? average.toFixed(1) : '-';
}

let formatter;
export function formatFeedbackTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  formatter ??= new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return formatter.format(date);
}