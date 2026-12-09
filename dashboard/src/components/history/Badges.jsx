import { isPaid } from '../../lib/orderBoard';
import { statusLabel } from '../../lib/orderHistory';

const base = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold';

const STATUS_CLASS = {
  placed: 'bg-sky-100 text-sky-900',
  accepted: 'bg-indigo-100 text-indigo-900',
  preparing: 'bg-amber-100 text-amber-900',
  ready: 'bg-emerald-100 text-emerald-900',
  completed: 'bg-stone-200 text-stone-800',
  cancelled: 'bg-red-100 text-red-900',
};

export function StatusBadge({ status }) {
  return (
    <span className={`${base} ${STATUS_CLASS[status] ?? 'bg-stone-200 text-stone-800'}`}>
      {statusLabel(status)}
    </span>
  );
}

// A cancelled order that was never paid needs no payment badge.
export function PaymentBadge({ order }) {
  const paid = isPaid(order);
  const cancelled = order.status === 'cancelled';
  if (!paid && cancelled) return null;
  const label = paid ? (cancelled ? 'Paid - refund due' : 'Paid') : 'Unpaid';
  const tone = paid ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900';
  return <span className={`${base} ${tone}`}>{label}</span>;
}