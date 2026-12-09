import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquare, RefreshCw, Star } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import Spinner from '../components/ui/Spinner';
import { card, chipBase, chipOff, chipOn, fieldClass } from '../components/history/styles';
import { outlineButton } from '../components/orders/styles';
import { useFeedbackList, useFeedbackSummary } from '../hooks/useFeedback';
import { describeError } from '../lib/errors';
import {
  CATEGORIES,
  RATING_VALUES,
  SORT_OPTIONS,
  feedbackCategoryLabel,
  filtersToSearch,
  formatAverage,
  formatFeedbackTime,
  hasActiveFilters,
  mergePages,
  percentOf,
  ratingLabel,
  readFeedbackFilters,
} from '../lib/feedback';

function Stars({ value, size = 16 }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={ratingLabel(value)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          aria-hidden="true"
          className={n <= value ? 'fill-amber-400 text-amber-500' : 'text-stone-300'}
        />
      ))}
    </span>
  );
}

function SummaryCard({ query }) {
  if (query.isPending) {
    return (
      <section className={card} role="status" aria-label="Rating summary">
        <div className="h-24 animate-pulse rounded-xl bg-stone-100" />
        <span className="sr-only">Loading</span>
      </section>
    );
  }
  if (query.isError) {
    return (
      <section className={card} aria-label="Rating summary">
        <ErrorState
          compact
          title="Could not load the summary"
          message={describeError(query.error).message}
          onRetry={() => query.refetch()}
        />
      </section>
    );
  }
  const s = query.data;
  if (s.total === 0) {
    return (
      <section className={card} aria-label="Rating summary">
        <p className="text-stone-600">
          No ratings yet. They appear here once customers rate their completed orders.
        </p>
      </section>
    );
  }
  return (
    <section
      className={`${card} grid gap-6 md:grid-cols-[auto_1fr_1fr] md:items-center`}
      aria-label="Rating summary"
    >
      <div className="text-center md:px-4">
        <p className="font-display text-5xl font-bold text-stone-900">{formatAverage(s.average)}</p>
        <div className="mt-2 flex justify-center">
          <Stars value={Math.round(s.average)} size={18} />
        </div>
        <p className="mt-1 text-sm text-stone-600">
          {s.total} {s.total === 1 ? 'rating' : 'ratings'}
        </p>
      </div>
      <ul className="space-y-1.5" aria-label="Ratings by stars">
        {s.distribution.map((d) => (
          <li key={d.rating} className="flex items-center gap-3 text-sm">
            <span className="w-12 shrink-0 text-stone-700">{d.rating} star</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-100">
              <div
                className="h-full rounded-full bg-amber-400"
                style={{ width: `${percentOf(d.count, s.total)}%` }}
              />
            </div>
            <span className="w-10 shrink-0 text-right tabular-nums text-stone-600">{d.count}</span>
          </li>
        ))}
      </ul>
      <ul className="space-y-1.5 text-sm" aria-label="Average by topic">
        {s.categories
          .filter((c) => c.count > 0)
          .map((c) => (
            <li key={c.category} className="flex items-center justify-between gap-3">
              <span className="text-stone-700">{feedbackCategoryLabel(c.category)}</span>
              <span className="font-medium text-stone-800">
                {formatAverage(c.average)}
                <span className="font-normal text-stone-500"> ({c.count})</span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}

function FeedbackCard({ item }) {
  return (
    <li className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Stars value={item.rating} />
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
            {feedbackCategoryLabel(item.category)}
          </span>
        </div>
        <time dateTime={item.createdAt} className="text-sm text-stone-600">
          {formatFeedbackTime(item.createdAt)}
        </time>
      </div>
      {item.comment ? (
        <p className="mt-3 whitespace-pre-line break-words text-stone-800">{item.comment}</p>
      ) : (
        <p className="mt-3 text-sm italic text-stone-500">No comment.</p>
      )}
      <p className="mt-3 text-sm text-stone-600">
        {item.customer.name}
        {' \u00b7 '}
        <Link
          to={`/history/${item.orderId}`}
          className="font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          Order #{item.order.tokenNo}
        </Link>
      </p>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="space-y-3">
      {[0, 1, 2].map((n) => (
        <div key={n} className="h-28 animate-pulse rounded-2xl bg-stone-100" />
      ))}
      <span className="sr-only">Loading feedback</span>
    </div>
  );
}

export default function FeedbackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readFeedbackFilters(searchParams), [searchParams]);
  const summaryQ = useFeedbackSummary();
  const listQ = useFeedbackList(filters);
  const pages = listQ.data?.pages;
  const items = useMemo(() => mergePages(pages), [pages]);

  const update = (patch) =>
    setSearchParams(filtersToSearch({ ...filters, ...patch }), { replace: true });
  const refresh = () => {
    summaryQ.refetch();
    listQ.refetch();
  };
  const fetching = summaryQ.isFetching || listQ.isFetching;
  const filtered = hasActiveFilters(filters);

  let body;
  if (listQ.isPending) {
    body = <ListSkeleton />;
  } else if (listQ.isError && items.length === 0) {
    body = (
      <div className={card}>
        <ErrorState
          title="Could not load feedback"
          message={describeError(listQ.error).message}
          onRetry={() => listQ.refetch()}
        />
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className={card}>
        <EmptyState
          icon={MessageSquare}
          title={filtered ? 'No feedback matches these filters.' : 'No feedback yet'}
          message={
            filtered
              ? 'Try a different rating or topic.'
              : 'Customers can rate an order once it is completed.'
          }
          action={
            filtered ? (
              <button
                type="button"
                onClick={() => update({ rating: '', category: '' })}
                className={outlineButton}
              >
                Clear filters
              </button>
            ) : null
          }
        />
      </div>
    );
  } else {
    body = (
      <>
        {listQ.isError && (
          <p
            role="alert"
            className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
          >
            Could not refresh the list.
            <button
              type="button"
              onClick={() => listQ.refetch()}
              className="font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </p>
        )}
        <ul className="space-y-3">
          {items.map((item) => (
            <FeedbackCard key={item.id} item={item} />
          ))}
        </ul>
        {listQ.hasNextPage && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => listQ.fetchNextPage()}
              disabled={listQ.isFetchingNextPage}
              className={outlineButton}
            >
              {listQ.isFetchingNextPage && <Spinner className="h-4 w-4" />}
              Load more
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Feedback"
        subtitle="What customers say about their orders."
        actions={
          <button type="button" onClick={refresh} disabled={fetching} className={outlineButton}>
            {fetching ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <RefreshCw size={16} aria-hidden="true" />
            )}
            Refresh
          </button>
        }
      />

      <div className="space-y-4">
        <SummaryCard query={summaryQ} />

        <section className={`${card} space-y-4`} aria-label="Filters">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by rating">
            <button
              type="button"
              aria-pressed={!filters.rating}
              onClick={() => update({ rating: '' })}
              className={`${chipBase} ${!filters.rating ? chipOn : chipOff}`}
            >
              All ratings
            </button>
            {RATING_VALUES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filters.rating === value}
                aria-label={`${value} star${value === '1' ? '' : 's'}`}
                onClick={() => update({ rating: value })}
                className={`${chipBase} ${filters.rating === value ? chipOn : chipOff}`}
              >
                {value}
                <Star size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <select
              aria-label="Topic"
              value={filters.category}
              onChange={(e) => update({ category: e.target.value })}
              className={fieldClass}
            >
              <option value="">All topics</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {feedbackCategoryLabel(c)}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort"
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value })}
              className={fieldClass}
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        {body}
      </div>
    </>
  );
}