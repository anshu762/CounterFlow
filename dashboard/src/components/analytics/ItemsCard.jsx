import { useMemo, useState, useSyncExternalStore } from 'react';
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
import Segmented from './Segmented';
import { AXIS_LINE, AXIS_TICK, COLORS } from './chartTheme';
import {
  formatCompactMoney,
  formatMoney,
  formatQty,
  itemChartRows,
  itemsSummary,
  rankItems,
} from '../../lib/analytics';

const VIEWS = [
  { value: 'top', label: 'Best sellers' },
  { value: 'bottom', label: 'Least sold' },
];
const BY = [
  { value: 'revenue', label: 'By revenue' },
  { value: 'qty', label: 'By quantity' },
];
const LEGEND = [
  { label: 'App orders', color: COLORS.app },
  { label: 'Walk-in bills', color: COLORS.walkin },
];
const TABLE_COLUMNS = [
  { key: 'name', label: 'Item' },
  { key: 'category', label: 'Category' },
  { key: 'qty', label: 'Sold', align: 'right' },
  { key: 'revenue', label: 'Revenue', align: 'right' },
];

// Phones get a narrower name column and shorter names; everything else gets room to breathe.
const WIDE_QUERY = '(min-width: 640px)';
function subscribeWide(notify) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener('change', notify);
  return () => mq.removeEventListener('change', notify);
}
const readWide = () => window.matchMedia(WIDE_QUERY).matches;
const readWideOnServer = () => true;

// One line per name. Recharts would otherwise wrap long names into two ragged lines.
function NameTick({ x, y, payload }) {
  return (
    <text x={x} y={y} dy={4} textAnchor="end" {...AXIS_TICK}>
      {payload.value}
    </text>
  );
}

export default function ItemsCard({ report, className = '' }) {
  const reduce = useReducedMotion();
  const wide = useSyncExternalStore(subscribeWide, readWide, readWideOnServer);
  const [view, setView] = useState('top');
  const [by, setBy] = useState('revenue');
  const items = report.items;
  const labelMax = wide ? 26 : 15;
  const rows = useMemo(
    () => rankItems(items, { by, order: view === 'top' ? 'desc' : 'asc', limit: 8 }),
    [items, by, view],
  );
  const chartRows = useMemo(() => itemChartRows(rows, by, labelMax), [rows, by, labelMax]);
  const isQty = by === 'qty';
  const fmt = isQty ? formatQty : formatMoney;
  const tooltipRows = (r) => [
    { label: 'App orders', value: fmt(r.app), color: COLORS.app },
    { label: 'Walk-in bills', value: fmt(r.walkin), color: COLORS.walkin },
    { label: 'Total', value: r.totalLabel },
    { label: 'Category', value: r.category },
  ];

  return (
    <ChartCard
      title={view === 'top' ? 'Best sellers' : 'Least sold items'}
      subtitle={
        view === 'top'
          ? 'Your top items in this period.'
          : 'Items that sold the least. Items with no sales at all are not listed.'
      }
      className={className}
      table={{
        columns: TABLE_COLUMNS,
        rows: chartRows.map((r) => ({
          key: r.key,
          name: r.name,
          category: r.category,
          qty: r.qtyLabel,
          revenue: r.revenueLabel,
        })),
      }}
    >
      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        <Segmented label="Which items" value={view} options={VIEWS} onChange={setView} />
        <Segmented label="Rank by" value={by} options={BY} onChange={setBy} />
      </div>
      {chartRows.length === 0 ? (
        <p className="text-stone-600">No items sold in this period.</p>
      ) : (
        <>
          <ChartLegend items={LEGEND} />
          <ChartFrame
            summary={itemsSummary(rows, by)}
            height={Math.max(180, chartRows.length * 40 + 24)}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={chartRows}
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                barCategoryGap={8}
              >
                <CartesianGrid horizontal={false} stroke={COLORS.grid} strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={isQty ? formatQty : formatCompactMoney}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={wide ? 184 : 112}
                  tick={<NameTick />}
                  tickLine={false}
                  axisLine={AXIS_LINE}
                  interval={0}
                />
                <Tooltip
                  content={<ChartTooltip getTitle={(r) => r.name} getRows={tooltipRows} />}
                  cursor={{ fill: COLORS.cursor }}
                />
                <Bar
                  dataKey="app"
                  stackId="item"
                  fill={COLORS.app}
                  isAnimationActive={!reduce}
                />
                <Bar
                  dataKey="walkin"
                  stackId="item"
                  fill={COLORS.walkin}
                  radius={[0, 6, 6, 0]}
                  isAnimationActive={!reduce}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartFrame>
        </>
      )}
    </ChartCard>
  );
}
