import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info, RefreshCw, TrendingUp, TriangleAlert, Wrench } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import Spinner from '../components/ui/Spinner';
import { card } from '../components/history/styles';
import { outlineButton } from '../components/orders/styles';
import AnalyticsSkeleton from '../components/analytics/AnalyticsSkeleton';
import CategoriesCard from '../components/analytics/CategoriesCard';
import FeedbackInsights from '../components/analytics/FeedbackInsights';
import HourlyCard from '../components/analytics/HourlyCard';
import ItemsCard from '../components/analytics/ItemsCard';
import KpiGrid from '../components/analytics/KpiGrid';
import RangeBar from '../components/analytics/RangeBar';
import SplitCard from '../components/analytics/SplitCard';
import TrendCard from '../components/analytics/TrendCard';
import {
  useAnalyticsReport,
  useAnalyticsStatus,
  useRecomputeAnalytics,
  useRefreshAnalytics,
} from '../hooks/useAnalytics';
import { describeError } from '../lib/errors';
import { useSession } from '../lib/session';
import { toast } from '../lib/toast';
import { indiaToday } from '../lib/walkinToday';
import {
  coverageNotice,
  describeRun,
  filtersToSearch,
  formatRangeLabel,
  formatStamp,
  isEmptyReport,
  normaliseCustom,
  readAnalyticsFilters,
} from '../lib/analytics';

const NOTICE_TONE = {
  info: 'bg-white text-stone-700 ring-stone-200',
  warn: 'bg-amber-50 text-amber-900 ring-amber-200',
};

function Notice({ tone = 'info', icon: Icon, children }) {
  return (
    <p
      role={tone === 'warn' ? 'status' : undefined}
      className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm ring-1 ${NOTICE_TONE[tone]}`}
    >
      <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function DataTools({ filters, today, status, busy, onRecompute }) {
  const run = describeRun(status?.lastRun, today);
  return (
    <section className={`${card} space-y-3`} aria-label="Data tools">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"
        >
          <Wrench size={18} />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-stone-900">Data tools</h2>
          <p className="mt-0.5 text-sm text-stone-600">
            These figures come from summary tables that rebuild every night and whenever someone
            opens this page. If they look wrong after you edited old orders or bills, rebuild the
            period shown. It is safe to run again.
          </p>
        </div>
      </div>
      {run && (
        <p className={`text-sm ${run.ok ? 'text-stone-600' : 'font-medium text-red-700'}`}>
          Last automatic run: {run.text}
        </p>
      )}
      <button type="button" onClick={onRecompute} disabled={busy} className={outlineButton}>
        {busy ? <Spinner className="h-4 w-4" /> : <Wrench size={16} aria-hidden="true" />}
        Recompute {formatRangeLabel(filters.from, filters.to)}
      </button>
      {busy && (
        <p role="status" className="text-sm text-stone-600">
          Working. Long periods can take a minute, so keep this page open.
        </p>
      )}
    </section>
  );
}

function Dashboard({ report, stale }) {
  return (
    <div
      className={`space-y-4 transition-opacity ${stale ? 'opacity-60' : ''}`}
      aria-busy={stale}
    >
      <KpiGrid report={report} />
      <TrendCard report={report} />
      <div className="grid gap-4 xl:grid-cols-3">
        <HourlyCard report={report} className="xl:col-span-2" />
        <SplitCard report={report} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <ItemsCard report={report} className="xl:col-span-2 xl:self-start" />
        <CategoriesCard report={report} className="xl:self-start" />
      </div>
      <FeedbackInsights report={report} />
    </div>
  );
}

export default function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isOwner = useSession((s) => s.role) === 'owner';
  const today = indiaToday();
  const filters = useMemo(() => readAnalyticsFilters(searchParams, today), [searchParams, today]);

  const reportQ = useAnalyticsReport(filters);
  const statusQ = useAnalyticsStatus(isOwner);
  const refresh = useRefreshAnalytics();
  const recompute = useRecomputeAnalytics();

  // Opening the page brings the last 7 days up to date once. The server skips it if it just
  // ran, and a failure here is silent: the page still shows the stored figures.
  const { mutate: refreshQuietly } = refresh;
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    refreshQuietly();
  }, [refreshQuietly]);

  const update = (next) => setSearchParams(filtersToSearch(next), { replace: true });
  const choosePreset = (id) => update({ preset: id, from: filters.from, to: filters.to });
  const chooseDates = (range, changed) => {
    const next = normaliseCustom(range, changed, today);
    if (next) {
      update({ preset: 'custom', ...next, groupExplicit: filters.groupExplicit });
    }
  };
  const chooseGroup = (group) => update({ ...filters, groupExplicit: group });

  async function handleRefresh() {
    try {
      const result = await refresh.mutateAsync();
      if (result?.status === 'recent') {
        toast.info('Already up to date. The figures were refreshed less than a minute ago.');
      } else if (result?.status === 'busy') {
        toast.info('A refresh is already running. Try again in a moment.');
      } else {
        toast.success('Figures refreshed.');
      }
      if (result?.status !== 'done') reportQ.refetch();
    } catch (err) {
      toast.error(describeError(err).message);
    }
  }

  async function handleRecompute() {
    try {
      const result = await recompute.mutateAsync({ from: filters.from, to: filters.to });
      if (result?.status === 'busy') toast.info('A rebuild is already running. Try again soon.');
      else toast.success(`Rebuilt ${result?.days ?? filters.days} days of figures.`);
    } catch (err) {
      toast.error(describeError(err).message);
    }
  }

  const report = reportQ.data;
  const warning = report ? coverageNotice(report) : null;
  const stamp = report ? formatStamp(report.coverage?.lastComputedAt, today) : '';

  let body;
  if (reportQ.isPending) {
    body = <AnalyticsSkeleton />;
  } else if (!report) {
    body = (
      <div className={card}>
        <ErrorState
          title="Could not load analytics"
          message={describeError(reportQ.error).message}
          onRetry={() => reportQ.refetch()}
        />
      </div>
    );
  } else if (isEmptyReport(report)) {
    body = (
      <div className={card}>
        <EmptyState
          icon={TrendingUp}
          title="No sales in this period"
          message="Completed app orders and saved walk-in bills show up here. Try a longer period."
        />
      </div>
    );
  } else {
    body = <Dashboard report={report} stale={reportQ.isPlaceholderData} />;
  }

  return (
    <>
      <PageHeader
        title="Analytics"
        subtitle="How the cafe is doing across app orders and walk-in bills."
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refresh.isPending}
            className={outlineButton}
          >
            {refresh.isPending ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <RefreshCw size={16} aria-hidden="true" />
            )}
            Refresh
          </button>
        }
      />
      <div className="space-y-4">
        <RangeBar
          filters={filters}
          today={today}
          onPreset={choosePreset}
          onDates={chooseDates}
          onGroup={chooseGroup}
        />
        <div className="space-y-2">
          <Notice icon={Info}>
            Counts completed app orders and every saved walk-in bill. The Overview page counts all
            live orders, so today&apos;s number there can be higher.
            {stamp && ` Figures updated ${stamp}.`}
            {reportQ.isFetching && !reportQ.isPending && (
              <span className="ml-2 inline-flex align-middle">
                <Spinner className="h-4 w-4" />
                <span className="sr-only">Updating</span>
              </span>
            )}
          </Notice>
          {warning && (
            <Notice tone="warn" icon={TriangleAlert}>
              {warning}{' '}
              {isOwner
                ? 'Use Recompute at the bottom of this page to rebuild them.'
                : 'Try Refresh, or ask the owner to rebuild them.'}
            </Notice>
          )}
        </div>
        {body}
        {isOwner && (
          <DataTools
            filters={filters}
            today={today}
            status={statusQ.data}
            busy={recompute.isPending}
            onRecompute={handleRecompute}
          />
        )}
      </div>
    </>
  );
}
