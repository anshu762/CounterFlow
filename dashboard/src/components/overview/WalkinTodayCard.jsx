import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Receipt } from 'lucide-react';
import ErrorState from '../ui/ErrorState';
import { useWalkinToday } from '../../hooks/useWalkinToday';
import { describeError } from '../../lib/errors';
import { formatPrice } from '../../lib/format';
import { formatDayLabel } from '../../lib/overview';
import { buildWalkinTile } from '../../lib/walkinToday';

const card = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200 sm:p-6';

function Skeleton() {
  return (
    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3" role="status">
      {[0, 1, 2].map((n) => (
        <div key={n} className="h-20 animate-pulse rounded-xl bg-stone-100" />
      ))}
      <span className="sr-only">Loading walk-in bills</span>
    </div>
  );
}

function Figure({ label, value }) {
  return (
    <div className="rounded-xl bg-stone-50 p-4">
      <dt className="text-sm text-stone-600">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-stone-900">{value}</dd>
    </div>
  );
}

export default function WalkinTodayCard({ index = 0 }) {
  const { date, query } = useWalkinToday();
  const tile = query.data ? buildWalkinTile(query.data, formatPrice) : null;
  const day = formatDayLabel(date);

  let body;
  if (query.isPending) {
    body = <Skeleton />;
  } else if (!tile) {
    body = (
      <ErrorState
        compact
        title="Could not load walk-in bills"
        message={describeError(query.error).message}
        onRetry={() => query.refetch()}
      />
    );
  } else if (tile.empty) {
    body = <p className="mt-5 text-sm text-stone-600">No walk-in bills entered for today yet.</p>;
  } else {
    body = (
      <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Bills" value={tile.billsLabel} />
        <Figure label="Total" value={tile.totalLabel} />
        <Figure label="Average bill" value={tile.averageLabel} />
      </dl>
    );
  }

  return (
    <motion.section
      aria-label="Walk-in bills today"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 * index, ease: 'easeOut' }}
      className={`${card} lg:col-span-3`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Receipt className="h-5 w-5 text-stone-500" aria-hidden="true" />
            Walk-in bills today
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {day ? `${day}. ` : ''}Paper bills entered by hand or from a photo. Not counted in the
            order sales.
          </p>
        </div>
        <Link
          to="/walkin"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          Open walk-in bills
        </Link>
      </div>
      {body}
    </motion.section>
  );
}