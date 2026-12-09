import { Link } from 'react-router-dom';
import { PaymentBadge, StatusBadge } from './Badges';
import { formatPrice } from '../../lib/format';
import { formatDateTime, itemCount } from '../../lib/orderHistory';

export default function OrderRow({ order }) {
  const count = itemCount(order);
  return (
    <li>
      <Link
        to={`/history/${order.id}`}
        className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 transition-shadow hover:ring-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl font-bold">#{order.tokenNo}</span>
          <StatusBadge status={order.status} />
          <PaymentBadge order={order} />
          <span className="ml-auto text-base font-semibold">{formatPrice(order.grandTotal)}</span>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-600">
          <span className="font-medium text-stone-800">{order.customer?.name ?? 'Customer'}</span>
          <span>{formatDateTime(order.placedAt)}</span>
          <span>
            {count} {count === 1 ? 'item' : 'items'}
          </span>
        </p>
      </Link>
    </li>
  );
}