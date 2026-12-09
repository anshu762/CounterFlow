// Pure helpers for the live orders board (no React, easy to test).
export const BOARD_STATUSES = ['placed', 'accepted', 'preparing', 'ready'];
export const ACTIVE_STATUS_QUERY = BOARD_STATUSES.join(',');
export const POLL_MS = 5000;
export const REASON_MAX = 200;

export const COLUMNS = [
  { status: 'placed', title: 'New' },
  { status: 'accepted', title: 'Accepted' },
  { status: 'preparing', title: 'Preparing' },
  { status: 'ready', title: 'Ready' },
];

// One step forward along the backend state machine.
export const NEXT_ACTION = {
  placed: { to: 'accepted', label: 'Accept' },
  accepted: { to: 'preparing', label: 'Start preparing' },
  preparing: { to: 'ready', label: 'Mark ready' },
  ready: { to: 'completed', label: 'Hand over' },
};

const CANCELLABLE = ['placed', 'accepted', 'preparing'];
export const canCancel = (status) => CANCELLABLE.includes(status);

const LATE_CHECKED = ['placed', 'accepted', 'preparing'];

const PHRASE = {
  accepted: 'accepted',
  preparing: 'being prepared',
  ready: 'ready for pickup',
  completed: 'completed',
  cancelled: 'cancelled',
};
export const statusPhrase = (status) => PHRASE[status] ?? status;

export const isPaid = (order) => order?.paymentStatus === 'paid';

export function groupByStatus(orders) {
  const groups = Object.fromEntries(BOARD_STATUSES.map((s) => [s, []]));
  for (const order of orders ?? []) {
    if (Object.hasOwn(groups, order.status)) groups[order.status].push(order);
  }
  return groups;
}

// prevSeen === null means "first load": remember everything, alert about nothing.
export function findNewPlaced(prevSeen, orders) {
  const nextSeen = new Set(prevSeen ?? []);
  const fresh = [];
  for (const order of orders ?? []) {
    if (prevSeen !== null && order.status === 'placed' && !prevSeen.has(order.id)) {
      fresh.push(order);
    }
    nextSeen.add(order.id);
  }
  return { fresh, nextSeen };
}

// Applies an order returned by /status or /pay to the cached list.
// Never adds an order (the poll does that, so the new-order alert still works).
export function mergeOrder(data, order) {
  if (!data || !Array.isArray(data.orders) || !order) return data;
  if (!BOARD_STATUSES.includes(order.status)) {
    return { ...data, orders: data.orders.filter((o) => o.id !== order.id) };
  }
  const prev = data.orders.find((o) => o.id === order.id);
  if (!prev) return data;
  const merged = { ...order, customer: order.customer ?? prev.customer ?? null };
  return { ...data, orders: data.orders.map((o) => (o.id === order.id ? merged : o)) };
}

export function itemLine(line) {
  const variant = line.variantLabel ? ` (${line.variantLabel})` : '';
  return `${line.quantity}\u00d7 ${line.name}${variant}`;
}

export function waitMinutes(order, nowMs) {
  const placed = Date.parse(order?.placedAt);
  if (Number.isNaN(placed)) return 0;
  return Math.max(0, Math.floor((nowMs - placed) / 60000));
}

export function isLate(order, nowMs) {
  if (!LATE_CHECKED.includes(order?.status)) return false;
  const eta = Date.parse(order?.estimatedReadyAt);
  return !Number.isNaN(eta) && nowMs > eta;
}

export function clockTime(value) {
  if (value === null || value === undefined || value === '') return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// Returns an error message, or null when the reason is fine.
export function cancelReasonError(text) {
  const clean = String(text ?? '').trim();
  if (!clean) return 'Enter a reason for cancelling.';
  if (clean.length > REASON_MAX) return `The reason must be ${REASON_MAX} characters or fewer.`;
  return null;
}