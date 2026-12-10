import { useId, useMemo, useState } from 'react';
import ChartCard from './ChartCard';
import { buildCategories, formatMoney, formatQty } from '../../lib/analytics';

const TOP = 8;

export default function CategoriesCard({ report, className = '' }) {
  const listId = useId();
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => buildCategories(report), [report]);
  const canFold = rows.length > TOP + 1;
  const visible = showAll || !canFold ? rows : rows.slice(0, TOP);

  return (
    <ChartCard
      title="Sales by category"
      subtitle={
        canFold && !showAll
          ? `Share of revenue. Showing the top ${TOP} of ${rows.length}.`
          : 'Share of revenue.'
      }
      className={className}
    >
      {rows.length === 0 ? (
        <p className="text-stone-600">No category sales in this period.</p>
      ) : (
        <>
          <ul id={listId} className="space-y-4">
            {visible.map((r) => (
              <li key={r.category}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium text-stone-800">{r.category}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-stone-900">
                    {r.shareLabel}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-stone-100"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-brand-600"
                    style={{ width: `${r.width}%` }}
                  />
                </div>
                <p className="mt-1 text-sm text-stone-600">
                  {formatMoney(r.revenue)} &middot; {formatQty(r.qty)} sold &middot; {r.items}{' '}
                  {r.items === 1 ? 'item' : 'items'}
                </p>
              </li>
            ))}
          </ul>
          {canFold && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              aria-controls={listId}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg px-1 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              {showAll ? `Show top ${TOP} only` : `Show all ${rows.length} categories`}
            </button>
          )}
        </>
      )}
    </ChartCard>
  );
}
