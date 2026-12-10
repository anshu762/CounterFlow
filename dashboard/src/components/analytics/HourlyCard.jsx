import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartCard, { ChartFrame, ChartLegend } from './ChartCard';
import ChartTooltip from './ChartTooltip';
import { AXIS_LINE, AXIS_TICK, COLORS } from './chartTheme';
import {
  buildHourlyData,
  formatCompactMoney,
  formatHourRange,
  formatInt,
  formatMoney,
  hourlySummary,
  trimIdleHours,
} from '../../lib/analytics';

const LEGEND = [
  { label: 'App orders', color: COLORS.app },
  { label: 'Walk-in bills', color: COLORS.walkin },
];
const TABLE_COLUMNS = [
  { key: 'hour', label: 'Hour' },
  { key: 'revenue', label: 'Revenue', align: 'right' },
  { key: 'tickets', label: 'Orders and bills', align: 'right' },
];

const tooltipRows = (r) => [
  { label: 'App orders', value: formatMoney(r.appRevenue), color: COLORS.app },
  { label: 'Walk-in bills', value: formatMoney(r.walkinRevenue), color: COLORS.walkin },
  { label: 'Total', value: formatMoney(r.revenue) },
  { label: 'Orders and bills', value: formatInt(r.tickets) },
];

export default function HourlyCard({ report, className = '' }) {
  const reduce = useReducedMotion();
  const data = useMemo(() => trimIdleHours(buildHourlyData(report)), [report]);
  const peak = report.hourly?.peak ?? null;
  const untimed = report.hourly?.untimedWalkin ?? { bills: 0, revenue: 0 };

  return (
    <ChartCard
      title="Busy hours"
      subtitle="Revenue by hour of the day (India time), added up over the whole period."
      className={className}
      actions={
        peak ? (
          <span className="inline-flex min-h-8 items-center rounded-full bg-gold-50 px-3 text-sm font-semibold text-gold-700 ring-1 ring-gold-200">
            Busiest: {formatHourRange(peak.hour)}
          </span>
        ) : null
      }
      table={{
        columns: TABLE_COLUMNS,
        rows: data.map((h) => ({
          key: h.hour,
          hour: h.title,
          revenue: formatMoney(h.revenue),
          tickets: formatInt(h.tickets),
        })),
      }}
    >
      <ChartLegend items={LEGEND} />
      <ChartFrame summary={hourlySummary(report)}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLORS.grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={AXIS_LINE}
              interval="preserveStartEnd"
              minTickGap={6}
            />
            <YAxis
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={58}
              tickFormatter={formatCompactMoney}
            />
            <Tooltip
              content={<ChartTooltip getTitle={(r) => r.title} getRows={tooltipRows} />}
              cursor={{ fill: COLORS.cursor }}
            />
            <Bar
              dataKey="appRevenue"
              stackId="hour"
              fill={COLORS.app}
              maxBarSize={32}
              isAnimationActive={!reduce}
            />
            <Bar
              dataKey="walkinRevenue"
              stackId="hour"
              fill={COLORS.walkin}
              maxBarSize={32}
              radius={[5, 5, 0, 0]}
              isAnimationActive={!reduce}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
      {untimed.bills > 0 && (
        <p className="mt-3 text-sm text-stone-600">
          {untimed.bills} walk-in {untimed.bills === 1 ? 'bill' : 'bills'} worth{' '}
          {formatMoney(untimed.revenue)} had no time on the receipt. They count in the totals but
          cannot be placed in an hour.
        </p>
      )}
    </ChartCard>
  );
}
