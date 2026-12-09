// Pure helpers for the order history page and the order detail page (no React, easy to test).

export const HISTORY_PAGE_SIZE = 25;

export const DATE_MODES = [
  { value: 'today', label: 'Today' },
  { value: 'all', label: 'All dates' },
  { value: 'pick', label: 'Pick a date' },
];

export const STATUS_FILTERS = [
  { value: 'all', label: 'All statuses' },
  { value: 'placed', label: 'New' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready', label: 'Ready' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

const STATUS_LABEL = {
  placed: 'New',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STEP_LABEL = {
  placed: 'Order placed',
  accepted: 'Accepted',
  preparing: 'Preparing started',
  ready: 'Marked ready',
  completed: 'Handed over',
  cancelled: 'Cancelled',
};

const ACTOR_LABEL = { customer: 'customer', admin: 'staff', system: 'system' };

const CATEGORY_LABEL = {
  food: 'Food',
  service: 'Service',
  wait_time: 'Wait time',
  billing: 'Billing',
  other: 'Other',
};

export const statusLabel = (status) => STATUS_LABEL[status] ?? String(status ?? '');
export const actorLabel = (type) => ACTOR_LABEL[type] ?? 'unknown';
export const categoryLabel = (category) => CATEGORY_LABEL[category] ?? String(category ?? '');

export function isValidDateText(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

// Returns the query params for GET /api/admin/orders (without offset),
// or null when the filters are not complete yet (a picked date that is missing or invalid).
export function buildHistoryParams({ dateMode, pickedDate, status, sort }) {
  const params = { sort: sort === 'oldest' ? 'oldest' : 'newest', limit: HISTORY_PAGE_SIZE };
  if (dateMode === 'all') {
    params.date = 'all';
  } else if (dateMode === 'pick') {
    if (!isValidDateText(pickedDate)) return null;
    params.date = pickedDate;
  }
  if (status && status !== 'all') params.status = status;
  return params;
}

// Joins loaded pages. New orders arriving while someone pages can repeat a row, so drop repeats.
export function mergePages(pages) {
  const seen = new Set();
  const out = [];
  for (const page of pages ?? []) {
    for (const order of page?.orders ?? []) {
      if (!seen.has(order.id)) {
        seen.add(order.id);
        out.push(order);
      }
    }
  }
  return out;
}

export function nextOffset(lastPage) {
  if (!lastPage?.hasMore) return undefined;
  return lastPage.offset + lastPage.orders.length;
}

// Filters live in the address bar so Back from an order returns to the same list.
export function readFilters(params) {
  const date = params.get('date');
  const status = params.get('status');
  return {
    dateMode: DATE_MODES.some((m) => m.value === date) ? date : 'today',
    pickedDate: params.get('on') ?? '',
    status: STATUS_FILTERS.some((s) => s.value === status) ? status : 'all',
    sort: params.get('sort') === 'oldest' ? 'oldest' : 'newest',
  };
}

export function filtersToSearch({ dateMode, pickedDate, status, sort }) {
  const out = {};
  if (dateMode && dateMode !== 'today') out.date = dateMode;
  if (dateMode === 'pick' && pickedDate) out.on = pickedDate;
  if (status && status !== 'all') out.status = status;
  if (sort === 'oldest') out.sort = 'oldest';
  return out;
}

export function timeline(history) {
  return (Array.isArray(history) ? history : []).map((entry, index) => ({
    key: `${index}-${entry.to}`,
    label: STEP_LABEL[entry.to] ?? String(entry.to ?? ''),
    who: actorLabel(entry.actorType),
    at: entry.at ?? null,
    reason: entry.reason ?? null,
  }));
}

export function itemCount(order) {
  return (order?.items ?? []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
}

export function formatDateTime(value) {
  if (value === null || value === undefined || value === '') return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// text is a business date such as 2025-01-15.
export function formatBusinessDate(text) {
  if (!isValidDateText(text)) return '';
  return new Date(`${text}T00:00:00Z`).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}