import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  Area,
  AreaChart,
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
  buildTrendData,
  formatCompactMoney,
  formatInt,
  formatMoney,
  trendKind,
  trendSummary,
} from '../../lib/analytics';

const UNIT = { day: 'day', week: 'week', month: 'month' };
const LEGEND = [
  { label: 'App orders', color: COLORS.app },
  { label: 'Walk-in bills', color: COLORS.walkin },
];
const TABLE_COLUMNS = [
  { key: 'period', label: 'Period' },
  { key: 'revenue', label: 'Revenue', align: 'right' },
  { key: 'app', label: 'App', align: 'right' },
  { key: 'walkin', label: 'Walk-in', align: 'right' },
  { key: 'tickets', label: 'Orders and bills', align: 'right' },
];

const tooltipRows = (r) => [
  { label: 'App orders', value: formatMoney(r.appRevenue), color: COLORS.app },
  { label: 'Walk-in bills', value: formatMoney(r.walkinRevenue), color: COLORS.walkin },
  { label: 'Total', value: formatMoney(r.revenue) },
  { label: 'Orders and bills', value: formatInt(r.tickets) },
];

export default function TrendCard({ report }) {
  const reduce = useReducedMotion();
  const group = report.range?.group ?? 'day';
  const data = useMemo(() => buildTrendData(report), [report]);
  const kind = trendKind(data.length);
  const margin = { top: 8, right: 8, left: 0, bottom: 0 };
  const tooltip = <ChartTooltip getTitle={(r) => r.title} getRows={tooltipRows} />;

  const axes = [
    <CartesianGrid key="grid" vertical={false} stroke={COLORS.grid} strokeDasharray="3 3" />,
    <XAxis
      key="x"
      dataKey="label"
      tick={AXIS_TICK}
      tickLine={false}
      axisLine={AXIS_LINE}
      interval="preserveStartEnd"
      minTickGap={16}
    />,
    <YAxis
      key="y"
      tick={AXIS_TICK}
      tickLine={false}
      axisLine={false}
      width={58}
      tickFormatter={formatCompactMoney}
    />,
  ];

  return (
    <ChartCard
      title="Revenue trend"
      subtitle={`Revenue per ${UNIT[group] ?? 'day'}, app orders and walk-in bills stacked.`}
      table={{
        columns: TABLE_COLUMNS,
        rows: data.map((d) => ({
          key: d.key,
          period: d.title,
          revenue: formatMoney(d.revenue),
          app: formatMoney(d.appRevenue),
          walkin: formatMoney(d.walkinRevenue),
          tickets: formatInt(d.tickets),
        })),
      }}
    >
      <ChartLegend items={LEGEND} />
      <ChartFrame summary={trendSummary(data, group)}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === 'bar' ? (
            <BarChart data={data} margin={margin}>
              {axes}
              <Tooltip content={tooltip} cursor={{ fill: COLORS.cursor }} />
              <Bar
                dataKey="appRevenue"
                stackId="rev"
                fill={COLORS.app}
                maxBarSize={56}
                isAnimationActive={!reduce}
              />
              <Bar
                dataKey="walkinRevenue"
                stackId="rev"
                fill={COLORS.walkin}
                maxBarSize={56}
                radius={[6, 6, 0, 0]}
                isAnimationActive={!reduce}
              />
            </BarChart>
          ) : (
            <AreaChart data={data} margin={margin}>
              <defs>
                <linearGradient id="cf-trend-app" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" style={{ stopColor: COLORS.app, stopOpacity: 0.7 }} />
                  <stop offset="95%" style={{ stopColor: COLORS.app, stopOpacity: 0.08 }} />
                </linearGradient>
                <linearGradient id="cf-trend-walkin" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" style={{ stopColor: COLORS.walkin, stopOpacity: 0.7 }} />
                  <stop offset="95%" style={{ stopColor: COLORS.walkin, stopOpacity: 0.08 }} />
                </linearGradient>
              </defs>
              {axes}
              <Tooltip content={tooltip} />
              <Area
                type="monotone"
                dataKey="appRevenue"
                stackId="rev"
                stroke={COLORS.app}
                strokeWidth={2}
                fill="url(#cf-trend-app)"
                isAnimationActive={!reduce}
              />
              <Area
                type="monotone"
                dataKey="walkinRevenue"
                stackId="rev"
                stroke={COLORS.walkin}
                strokeWidth={2}
                fill="url(#cf-trend-walkin)"
                isAnimationActive={!reduce}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </ChartFrame>
    </ChartCard>
  );
}
