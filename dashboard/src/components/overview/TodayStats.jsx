import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import ErrorState from '../ui/ErrorState';
import { card } from '../history/styles';
import { useTodaySummary } from '../../hooks/useTodaySummary';
import { describeError } from '../../lib/errors';
import { formatPrice } from '../../lib/format';
import { buildStats, formatDayLabel, formatUpdated } from '../../lib/overview';

const TILE = 'block rounded-xl bg-black/5 p-3';

function Tile({ stat }) {
  const body = (
    <>
      <p className="text-xs font-medium opacity-60">{stat.label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</p>
      <p className="mt-0.5 truncate text-xs opacity-60">{stat.hint}</p>
    </>
  );
  if (stat.to) {
    return (
      <Link to={stat.to} className={`${TILE} transition-colors hover:bg-black/10`}>
        {body}
      </Link>
    );
  }
  return <div className={TILE}>{body}</div>;
}

function Skeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-busy="true">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className={`${TILE} h-[84px] animate-pulse`} />
      ))}
    </div>
  );
}

export default function TodayStats() {
  const query = useTodaySummary();
  const summary = query.data;
  const stats = useMemo(() => (summary ? buildStats(summary, formatPrice) : []), [summary]);

  let body;
  if (query.isPending) {
    body = <Skeleton />;
  } else if (query.isError && !summary) {
    body = (
      <ErrorState
        compact
        title="Could not load today's numbers"
        message={describeError(query.error).message}
        onRetry={() => query.refetch()}
      />
    );
  } else {
    body = (
      <>
        {query.isError ? (
          <p role="status" className="mb-3 text-sm font-medium text-amber-700">
            Cannot refresh right now. Showing the last numbers received.
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <Tile key={stat.key} stat={stat} />
          ))}
        </div>
      </>
    );
  }

  return (
    <section className={`${card} mb-4 p-5 lg:mb-6`} aria-labelledby="today-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="today-heading" className="text-base font-semibold">
            Today 
            {summary ? (
              <span className="ml-2 text-sm font-normal opacity-60">
                {formatDayLabel(summary.businessDate)}
              </span>
            ) : null}
          </h2>
          <p className="text-xs opacity-60">Live numbers. They refresh every 15 seconds.</p>
        </div>
        <div className="flex items-center gap-2 text-xs opacity-70">
          <span>{summary ? formatUpdated(summary.generatedAt) : ''}</span>
          <button
            type="button"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh today's numbers"
            className="rounded-lg border border-slate-300 p-1.5 hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={query.isFetching ? 'animate-spin' : ''}
            />
          </button>
        </div>
      </div>
      {body}
    </section>
  );
}