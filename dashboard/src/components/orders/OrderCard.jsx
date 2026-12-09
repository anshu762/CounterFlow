import { useState } from 'react';
import { Clock, Phone } from 'lucide-react';
import Spinner from '../ui/Spinner';
import CancelOrderDialog from './CancelOrderDialog';
import { dangerOutlineButton, outlineButton, primaryButton } from './styles';
import { useOrderAction } from '../../hooks/useOrderAction';
import { describeError } from '../../lib/errors';
import { useFreshOrders } from '../../lib/freshOrders';
import { formatPrice } from '../../lib/format';
import {
  NEXT_ACTION,
  canCancel,
  clockTime,
  isLate,
  isPaid,
  itemLine,
  waitMinutes,
} from '../../lib/orderBoard';

export default function OrderCard({ order, nowMs }) {
  const [cancelling, setCancelling] = useState(false);
  const action = useOrderAction();
  const isFresh = useFreshOrders((s) => Boolean(s.ids[order.id]));
  const next = NEXT_ACTION[order.status];
  const busy = action.isPending;
  const vars = action.variables;
  const pendingNext = busy && vars?.kind === 'status' && vars?.status === next?.to;
  const pendingPay = busy && vars?.kind === 'pay';
  const paid = isPaid(order);
  const late = isLate(order, nowMs);
  const showNew = isFresh && order.status === 'placed';
  const mins = waitMinutes(order, nowMs);
  const eta = order.status === 'ready' ? '' : clockTime(order.estimatedReadyAt);

  function openCancel() {
    action.reset();
    setCancelling(true);
  }

  return (
    <article
      aria-label={`Order ${order.tokenNo}`}
      className={`rounded-2xl bg-white p-4 shadow-sm ${
        showNew ? 'ring-2 ring-brand-500 shadow-lg' : 'ring-1 ring-stone-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-display text-2xl font-bold">#{order.tokenNo}</span>
          {showNew && (
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
              NEW
            </span>
          )}
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            paid ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
          }`}
        >
          {paid ? 'Paid' : 'Unpaid'}
        </span>
      </div>

      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-600">
        <Clock size={14} aria-hidden="true" />
        <span>{mins === 0 ? 'Just now' : `${mins} min ago`}</span>
        {eta && <span>Ready by {eta}</span>}
        {late && <span className="font-semibold text-red-700">Late</span>}
      </p>

      {order.customer && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-stone-800">
          <span className="font-medium">{order.customer.name}</span>
          {order.customer.phone && (
            <a
              href={`tel:${order.customer.phone}`}
              className="inline-flex items-center gap-1 text-brand-700 hover:underline"
            >
              <Phone size={14} aria-hidden="true" />
              {order.customer.phone}
            </a>
          )}
        </p>
      )}

      <ul className="mt-3 space-y-1 border-t border-stone-200 pt-3 text-sm">
        {order.items.map((line) => (
          <li key={line.id}>
            <span className="font-medium text-stone-900">{itemLine(line)}</span>
            {line.note && <p className="text-xs italic text-stone-600">Note: {line.note}</p>}
          </li>
        ))}
      </ul>

      <p className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-sm">
        <span className="text-stone-600">Total</span>
        <span className="font-semibold">{formatPrice(order.grandTotal)}</span>
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {next && (
          <button
            type="button"
            disabled={busy}
            onClick={() => action.mutate({ id: order.id, kind: 'status', status: next.to })}
            className={primaryButton}
          >
            {pendingNext && <Spinner className="h-4 w-4" />}
            {next.label}
          </button>
        )}
        {!paid && (
          <button
            type="button"
            disabled={busy}
            onClick={() => action.mutate({ id: order.id, kind: 'pay' })}
            className={outlineButton}
          >
            {pendingPay && <Spinner className="h-4 w-4" />}
            Mark paid
          </button>
        )}
        {canCancel(order.status) && (
          <button type="button" disabled={busy} onClick={openCancel} className={dangerOutlineButton}>
            Cancel
          </button>
        )}
      </div>

      {cancelling && (
        <CancelOrderDialog
          order={order}
          pending={busy}
          error={action.isError ? describeError(action.error).message : null}
          onConfirm={(reason) =>
            action.mutate(
              { id: order.id, kind: 'status', status: 'cancelled', reason },
              { onSuccess: () => setCancelling(false) },
            )
          }
          onClose={() => setCancelling(false)}
        />
      )}
    </article>
  );
}