import { card, fieldClass } from '../history/styles';
import Segmented from './Segmented';
import { GROUPS, PRESETS, formatRangeLabel } from '../../lib/analytics';

const PRESET_OPTIONS = PRESETS.map((p) => ({ value: p.id, label: p.label }));

export default function RangeBar({ filters, today, onPreset, onDates, onGroup }) {
  return (
    <section className={`${card} space-y-4`} aria-label="Period and grouping">
      <Segmented
        label="Period"
        value={filters.preset}
        options={PRESET_OPTIONS}
        onChange={onPreset}
      />
      {filters.preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
            From
            <input
              type="date"
              value={filters.from}
              max={today}
              onChange={(e) =>
                e.target.value && onDates({ from: e.target.value, to: filters.to }, 'from')
              }
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
            To
            <input
              type="date"
              value={filters.to}
              max={today}
              onChange={(e) =>
                e.target.value && onDates({ from: filters.from, to: e.target.value }, 'to')
              }
              className={fieldClass}
            />
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-700">
          <span className="font-semibold text-stone-900">
            {formatRangeLabel(filters.from, filters.to)}
          </span>{' '}
          ({filters.days} {filters.days === 1 ? 'day' : 'days'})
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-stone-700">Group by</span>
          <Segmented label="Group by" value={filters.group} options={GROUPS} onChange={onGroup} />
        </div>
      </div>
    </section>
  );
}
