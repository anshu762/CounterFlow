import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import Spinner from '../components/ui/Spinner';
import OrderRow from '../components/history/OrderRow';
import { chipBase, chipOff, chipOn, fieldClass } from '../components/history/styles';
import { useOrderHistory } from '../hooks/useOrderHistory';
import { describeError } from '../lib/errors';
import {
  DATE_MODES,
  SORT_OPTIONS,
  STATUS_FILTERS,
  buildHistoryParams,
  filtersToSearch,
  formatBusinessDate,
  mergePages,
  readFilters,
} from '../lib/orderHistory';

export default function OrderHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const { dateMode, pickedDate, status, sort } = filters;

  const update = (patch) => setSearchParams(filtersToSearch({ ...filters, ...patch }), { replace: true });

  const ready = buildHistoryParams(filters) !== null;
  const q = useOrderHistory(filters);
  const orders = useMemo(() => mergePages(q.data?.pages), [q.data]);
  const businessDate = q.data?.pages?.[0]?.businessDate ?? null;

  let scope = 'Choose a date to see its orders.';
  if (dateMode === 'all') scope = 'Showing orders from every date.';
  else if (dateMode === 'today') {
    scope = businessDate
      ? `Showing orders for ${formatBusinessDate(businessDate)}.`
      : 'Showing orders for today.';
  } else if (ready) scope = `Showing orders for ${formatBusinessDate(pickedDate)}.`;

  const actions = (
    <button
      type="button"
      onClick={() => q.refetch()}
      disabled={!ready || q.isFetching}
      className={`${chipBase} ${chipOff}`}
    >
      <RefreshCw size={16} aria-hidden="true" className={q.isFetching ? 'animate-spin' : ''} />
      Refresh
    </button>
  );

  let body;
  if (!ready) {
    body = (
      <p className="rounded-2xl bg-white p-6 text-sm text-stone-700 shadow-sm ring-1 ring-stone-200">
        Pick a date above to see its orders.
      </p>
    );
  } else if (q.isPending) {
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
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
          >
            <span>{describeError(q.error).message}</span>
            <button
              type="button"
              onClick={() => (q.isFetchNextPageError ? q.fetchNextPage() : q.refetch())}
              className={`${chipBase} ${chipOff}`}
            >
              Try again
            </button>
          </div>
        )}
        {orders.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-sm text-stone-700 shadow-sm ring-1 ring-stone-200">
            No orders match these filters.
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm text-stone-600">
              {orders.length} {orders.length === 1 ? 'order' : 'orders'} shown
              {q.hasNextPage ? ' so far' : ''}.
            </p>
            <ul className="space-y-3">
              {orders.map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
            </ul>
          </>
        )}
        {q.hasNextPage && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => q.fetchNextPage()}
              disabled={q.isFetchingNextPage}
              className={`${chipBase} ${chipOff}`}
            >
              {q.isFetchingNextPage && <Spinner className="h-4 w-4" />}
              Load more
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Order history" subtitle={scope} actions={actions} />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Date" className="flex flex-wrap gap-2">
          {DATE_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              aria-pressed={dateMode === mode.value}
              onClick={() => update({ dateMode: mode.value })}
              className={`${chipBase} ${dateMode === mode.value ? chipOn : chipOff}`}
            >
              {mode.label}
            </button>
          ))}
        </div>
        {dateMode === 'pick' && (
          <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
            Date
            <input
              type="date"
              value={pickedDate}
              onChange={(e) => update({ pickedDate: e.target.value })}
              className={fieldClass}
            />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
          Status
          <select
            value={status}
            onChange={(e) => update({ status: e.target.value })}
            className={fieldClass}
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
          Sort
          <select
            value={sort}
            onChange={(e) => update({ sort: e.target.value })}
            className={fieldClass}
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {body}
    </>
  );
}