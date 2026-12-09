import { useMemo } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import Spinner from '../components/ui/Spinner';
import Switch from '../components/ui/Switch';
import BoardColumn from '../components/orders/BoardColumn';
import { useAcceptingOrders } from '../hooks/useAcceptingOrders';
import { useLiveOrders } from '../hooks/useLiveOrders';
import { useNewOrderAlerts } from '../hooks/useNewOrderAlerts';
import { setMuted, useChime } from '../lib/chime';
import { describeError } from '../lib/errors';
import { COLUMNS, POLL_MS, clockTime, groupByStatus } from '../lib/orderBoard';

export default function LiveOrdersPage() {
  const q = useLiveOrders();
  const orders = q.data?.orders;
  useNewOrderAlerts(orders);
  const accepting = useAcceptingOrders();
  const muted = useChime((s) => s.muted);
  const groups = useMemo(() => groupByStatus(orders), [orders]);

  const actions = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => setMuted(!muted)}
        aria-pressed={muted}
        aria-label={muted ? 'Turn order sound on' : 'Mute order sound'}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100"
      >
        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
        <span className="hidden sm:inline">{muted ? 'Sound off' : 'Sound on'}</span>
      </button>
      <div className="flex items-center">
        <span className="text-sm font-medium text-stone-800">
          {accepting.accepting ? 'Accepting orders' : 'Orders paused'}
        </span>
        <Switch
          checked={accepting.accepting}
          onChange={accepting.set}
          label="Accepting orders"
          disabled={!accepting.ready}
          busy={accepting.pending}
        />
      </div>
    </div>
  );

  let body;
  if (q.isPending) {
    body = (
      <div role="status" className="flex justify-center py-20 text-brand-600">
        <Spinner className="h-8 w-8" />
        <span className="sr-only">Loading orders</span>
      </div>
    );
  } else if (q.isError && !q.data) {
    body = (
      <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
        <ErrorState
          title="Could not load orders"
          message={describeError(q.error).message}
          onRetry={() => q.refetch()}
        />
      </div>
    );
  } else {
    body = (
      <>
        {q.isError && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
          >
            Cannot refresh right now. Showing the last orders we received. Trying again every{' '}
            {POLL_MS / 1000} seconds.
          </p>
        )}
        {accepting.ready && !accepting.accepting && (
          <p className="mb-4 rounded-xl bg-stone-100 p-3 text-sm font-medium text-stone-800 ring-1 ring-stone-300">
            Orders are paused. Customers can see the menu but cannot place new orders. Orders
            already below still need to be finished.
          </p>
        )}
        {q.data?.hasMore && (
          <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
            More than 100 active orders. Showing the oldest 100.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((column) => (
            <BoardColumn
              key={column.status}
              column={column}
              orders={groups[column.status]}
              nowMs={q.dataUpdatedAt}
            />
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Live orders"
        subtitle={
          q.data
            ? `Refreshes every ${POLL_MS / 1000} seconds. Last updated ${clockTime(q.dataUpdatedAt)}.`
            : 'New orders appear here as customers place them.'
        }
        actions={actions}
      />
      {body}
    </>
  );
}