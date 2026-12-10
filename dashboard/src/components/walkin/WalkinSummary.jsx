import { useState } from 'react';
import { card } from '../history/styles';
import ErrorState from '../ui/ErrorState';
import { describeError } from '../../lib/errors';
import { formatPrice } from '../../lib/format';
import { useWalkinSummary } from '../../hooks/useWalkin';
import { businessDateToday, formatBillDate } from '../../lib/walkin';
import { inputClass, labelClass, tile } from './styles';

export default function WalkinSummary() {
  const [date, setDate] = useState(() => businessDateToday());
  const effective = date || businessDateToday();
  const query = useWalkinSummary(effective);
  const summary = query.data;

  let body;
  if (query.isPending) {
    body = (
      <div className="grid grid-cols-2 gap-3" aria-busy="true">
        <div className={`${tile} h-[84px] animate-pulse`} />
        <div className={`${tile} h-[84px] animate-pulse`} />
      </div>
    );
  } else if (query.isError && !summary) {
    body = (
      <ErrorState
        compact
        title="Could not load the walk-in numbers"
        message={describeError(query.error).message}
        onRetry={() => query.refetch()}
      />
    );
  } else {
    body = (
      <div className="grid grid-cols-2 gap-3">
        <div className={tile}>
          <p className="text-xs font-medium opacity-60">Bills</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{summary.bills}</p>
        </div>
        <div className={tile}>
          <p className="text-xs font-medium opacity-60">Total</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatPrice(summary.total)}</p>
        </div>
      </div>
    );
  }

  return (
    <section className={`${card} mb-4 p-5 lg:mb-6`} aria-labelledby="walkin-summary-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="walkin-summary-heading" className="text-base font-semibold">
            Walk-in bills on {formatBillDate(effective)}
          </h2>
          <p className="text-xs opacity-60">Counted by the date printed on the bill.</p>
        </div>
        <div>
          <label htmlFor="walkin-summary-date" className={labelClass}>
            Day
          </label>
          <input
            id="walkin-summary-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      {body}
    </section>
  );
}
