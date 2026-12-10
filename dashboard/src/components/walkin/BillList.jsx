import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { card } from '../history/styles';
import ErrorState from '../ui/ErrorState';
import { describeError } from '../../lib/errors';
import { formatPrice } from '../../lib/format';
import { useWalkinBills } from '../../hooks/useWalkin';
import { LIST_MAX, LIST_STEP, PAYMENT_LABELS, formatBillDate, formatMoney } from '../../lib/walkin';
import { TextField } from './FormField';
import { primaryButton, secondaryButton } from './styles';

const NO_FILTERS = { from: '', to: '', q: '' };

function subtitle(bill) {
  const count = Number(bill.itemCount);
  return [
    bill.tableNo ? `Table ${bill.tableNo}` : null,
    bill.serverName ? `Served by ${bill.serverName}` : null,
    bill.paymentMethod ? (PAYMENT_LABELS[bill.paymentMethod] ?? bill.paymentMethod) : null,
    Number.isFinite(count) && count > 0 ? `${count} ${count === 1 ? 'item' : 'items'}` : null,
  ]
    .filter(Boolean)
    .join(' - ');
}

export default function BillList() {
  const [typed, setTyped] = useState(NO_FILTERS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [limit, setLimit] = useState(LIST_STEP);
  const [rangeError, setRangeError] = useState(null);
  const query = useWalkinBills(filters, limit);

  const bills = query.data?.bills ?? [];
  const filtered = filters.from !== '' || filters.to !== '' || filters.q !== '';

  function onApply(event) {
    event.preventDefault();
    if (typed.from && typed.to && typed.from > typed.to) {
      setRangeError('The From date must not be after the To date.');
      return;
    }
    setRangeError(null);
    setFilters({ from: typed.from, to: typed.to, q: typed.q.trim() });
    setLimit(LIST_STEP);
  }

  function onClear() {
    setTyped(NO_FILTERS);
    setFilters(NO_FILTERS);
    setRangeError(null);
    setLimit(LIST_STEP);
  }

  const typedField = (name) => ({
    id: `walkin-filter-${name}`,
    value: typed[name],
    onChange: (event) => setTyped((current) => ({ ...current, [name]: event.target.value })),
  });

  let body;
  if (query.isPending) {
    body = (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-[60px] animate-pulse rounded-xl bg-black/5" />
        ))}
      </div>
    );
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        compact
        title="Could not load the walk-in bills"
        message={describeError(query.error).message}
        onRetry={() => query.refetch()}
      />
    );
  } else if (bills.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <Receipt size={32} aria-hidden="true" className="opacity-40" />
        <p className="font-medium">{filtered ? 'No bills match these filters.' : 'No walk-in bills yet.'}</p>
        <p className="text-sm opacity-70">
          {filtered ? 'Change the dates or the search.' : 'Add the first one from a photo above.'}
        </p>
      </div>
    );
  } else {
    body = (
      <>
        <ul className="space-y-3">
          {bills.map((bill) => (
            <li key={bill.id}>
              <Link
                to={`/walkin/${bill.id}`}
                className="flex min-h-[60px] items-center justify-between gap-3 rounded-xl bg-black/5 p-3 hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    Bill {bill.billNo}
                    <span className="ml-2 text-sm font-normal opacity-60">{formatBillDate(bill.billDate)}</span>
                  </p>
                  <p className="truncate text-xs opacity-70">{subtitle(bill)}</p>
                </div>
                <p className="shrink-0 text-lg font-semibold tabular-nums">
                  {formatMoney(bill.grandTotal, formatPrice)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
        {query.data?.hasMore && limit < LIST_MAX ? (
          <button
            type="button"
            onClick={() => setLimit((current) => Math.min(current + LIST_STEP, LIST_MAX))}
            disabled={query.isFetching}
            className={`${secondaryButton} mt-4`}
          >
            {query.isFetching ? 'Loading...' : 'Show more'}
          </button>
        ) : null}
        {query.data?.hasMore && limit >= LIST_MAX ? (
          <p className="mt-4 text-sm opacity-70">
            Showing the latest {LIST_MAX} bills. Narrow the dates to see older ones.
          </p>
        ) : null}
      </>
    );
  }

  return (
    <section className={`${card} p-5`} aria-labelledby="walkin-list-heading">
      <h2 id="walkin-list-heading" className="mb-4 text-base font-semibold">
        Saved bills
      </h2>
      <form onSubmit={onApply} className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" noValidate>
        <TextField label="From" type="date" {...typedField('from')} />
        <TextField label="To" type="date" {...typedField('to')} />
        <TextField
          label="Search"
          {...typedField('q')}
          placeholder="Bill no, table or staff"
          autoComplete="off"
        />
        <div className="flex items-end gap-2">
          <button type="submit" className={primaryButton}>
            Apply
          </button>
          <button type="button" onClick={onClear} className={secondaryButton}>
            Clear
          </button>
        </div>
      </form>
      {rangeError ? (
        <p role="alert" className="mb-3 text-sm font-medium text-red-700">
          {rangeError}
        </p>
      ) : null}
      {body}
    </section>
  );
}
