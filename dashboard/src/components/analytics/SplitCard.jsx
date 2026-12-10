import { useMemo, useState } from 'react';
import ChartCard from './ChartCard';
import Segmented from './Segmented';
import { COLORS } from './chartTheme';
import { buildSplit } from '../../lib/analytics';

const METRICS = [
  { value: 'revenue', label: 'Revenue' },
  { value: 'count', label: 'Orders' },
];
const SEGMENT_COLOR = { app: COLORS.app, walkin: COLORS.walkin };

export default function SplitCard({ report, className = '' }) {
  const [metric, setMetric] = useState('revenue');
  const split = useMemo(() => buildSplit(report, metric), [report, metric]);

  return (
    <ChartCard
      title="App vs walk-in"
      subtitle="Where the sales come from."
      className={className}
      actions={<Segmented label="Show" value={metric} options={METRICS} onChange={setMetric} />}
    >
      {split.empty ? (
        <p className="text-stone-600">Nothing to compare in this period.</p>
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row xl:flex-col">
          <div className="relative h-44 w-44 shrink-0">
            <svg viewBox="0 0 42 42" className="h-full w-full" aria-hidden="true">
              <circle
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                stroke="var(--color-stone-100)"
                strokeWidth="6"
              />
              {split.segments.map((s) => (
                <circle
                  key={s.id}
                  cx="21"
                  cy="21"
                  r="15.9155"
                  fill="none"
                  stroke={SEGMENT_COLOR[s.id]}
                  strokeWidth="6"
                  strokeDasharray={`${s.dash} ${100 - s.dash}`}
                  strokeDashoffset={s.offset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-xl font-bold tabular-nums text-stone-900">
                {split.centerLabel}
              </span>
              <span className="text-xs text-stone-600">
                {metric === 'revenue' ? 'revenue' : 'orders and bills'}
              </span>
            </div>
          </div>
          <ul className="w-full min-w-0 space-y-3 sm:flex-1 xl:flex-none" aria-label="App and walk-in split">
            {split.segments.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 whitespace-nowrap text-stone-800">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-sm"
                    style={{ background: SEGMENT_COLOR[s.id] }}
                  />
                  {s.label}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums text-stone-900">
                    {s.display}
                  </span>
                  <span className="block text-sm text-stone-600">{s.shareLabel}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-sm text-stone-600">
        A walk-in bill counts once it is saved. App orders count once they are completed.
      </p>
    </ChartCard>
  );
}
