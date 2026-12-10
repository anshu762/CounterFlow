import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Star } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartCard, { ChartFrame } from './ChartCard';
import ChartTooltip from './ChartTooltip';
import { AXIS_LINE, AXIS_TICK, COLORS } from './chartTheme';
import { feedbackCategoryLabel } from '../../lib/feedback';
import {
  buildFeedbackTrend,
  buildStarRows,
  describeRatingChange,
  formatShare,
  formatStars,
} from '../../lib/analytics';

const TONE = {
  up: 'bg-emerald-50 text-emerald-800',
  down: 'bg-red-50 text-red-800',
  flat: 'bg-stone-100 text-stone-700',
};

const SUBHEAD = 'mb-2 text-sm font-medium text-stone-700';

function StarRow({ value }) {
  const filled = Math.round(value);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${formatStars(value)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={20}
          aria-hidden="true"
          className={n <= filled ? 'fill-amber-400 text-amber-500' : 'text-stone-300'}
        />
      ))}
    </span>
  );
}

const trendTitle = (r) => r.label;
const trendRows = (r) => [
  { label: 'Average rating', value: r.average === null ? '-' : formatStars(r.average) },
  { label: 'Ratings', value: String(r.count) },
];

export default function FeedbackInsights({ report, className = '' }) {
  const reduce = useReducedMotion();
  const fb = useMemo(() => report.feedback ?? { count: 0, average: null }, [report.feedback]);
  const trend = useMemo(() => buildFeedbackTrend(report), [report]);
  const rows = useMemo(() => buildStarRows(fb), [fb]);
  const topics = (fb.categories ?? []).filter((c) => c.count > 0);
  const change = describeRatingChange(fb.average, fb.previous?.average);
  const summary =
    fb.count > 0
      ? `Average rating ${formatStars(fb.average)} out of 5 from ${fb.count} ratings.`
      : 'No ratings in this period.';

  return (
    <ChartCard
      title="Customer ratings"
      subtitle="Ratings come from online orders only. Walk-in bills do not collect feedback."
      className={className}
      table={
        fb.count > 0
          ? {
              columns: [
                { key: 'period', label: 'Period' },
                { key: 'average', label: 'Average', align: 'right' },
                { key: 'count', label: 'Ratings', align: 'right' },
              ],
              rows: trend.map((t) => ({
                key: t.key,
                period: t.label,
                average: t.average === null ? '-' : formatStars(t.average),
                count: String(t.count),
              })),
            }
          : null
      }
    >
      {fb.count === 0 ? (
        <p className="text-stone-600">
          No ratings in this period. Customers can rate an order once it is completed.
        </p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start xl:grid-cols-[auto_1fr_1fr]">
          <div className="text-center md:px-4">
            <p className="font-display text-5xl font-bold text-stone-900">
              {formatStars(fb.average)}
            </p>
            <div className="mt-2 flex justify-center">
              <StarRow value={fb.average} />
            </div>
            <p className="mt-1 text-sm text-stone-600">
              {fb.count} {fb.count === 1 ? 'rating' : 'ratings'}
            </p>
            {change.kind !== 'none' && (
              <p
                className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[change.kind]}`}
              >
                {change.label}
                <span className="sr-only"> stars compared with the previous period</span>
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className={SUBHEAD}>Average rating over time</p>
            <ChartFrame summary={summary} height={200}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid vertical={false} stroke={COLORS.grid} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={AXIS_LINE}
                    interval="preserveStartEnd"
                    minTickGap={16}
                    tickMargin={8}
                  />
                  <YAxis
                    domain={[0.5, 5.5]}
                    ticks={[1, 2, 3, 4, 5]}
                    allowDecimals={false}
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    width={28}
                  />
                  <Tooltip
                    content={<ChartTooltip getTitle={trendTitle} getRows={trendRows} />}
                    cursor={{ stroke: COLORS.grid }}
                  />
                  <Line
                    type="monotone"
                    dataKey="average"
                    stroke={COLORS.rating}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: COLORS.rating, stroke: COLORS.rating }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                    isAnimationActive={!reduce}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartFrame>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 md:col-span-2 xl:col-span-1 xl:grid-cols-1">
            <div>
              <p aria-hidden="true" className={SUBHEAD}>
                Ratings by stars
              </p>
              <ul className="space-y-1.5" aria-label="Ratings by stars">
                {rows.map((r) => (
                  <li key={r.rating} className="flex items-center gap-3 text-sm">
                    <span className="w-12 shrink-0 text-stone-700">{r.rating} star</span>
                    <div
                      className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-100"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${r.share * 100}%` }}
                      />
                    </div>
                    <span className="w-24 shrink-0 text-right tabular-nums text-stone-600">
                      {r.count} ({formatShare(r.share)})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {topics.length > 0 && (
              <div>
                <p aria-hidden="true" className={SUBHEAD}>
                  Average by topic
                </p>
                <ul className="space-y-1.5 text-sm" aria-label="Average by topic">
                  {topics.map((c) => (
                    <li key={c.category} className="flex items-center justify-between gap-3">
                      <span className="text-stone-700">{feedbackCategoryLabel(c.category)}</span>
                      <span className="font-medium text-stone-800">
                        {formatStars(c.average)}
                        <span className="font-normal text-stone-500"> ({c.count})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </ChartCard>
  );
}
