export const STATUSES = ['placed', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'];
const ACTIVE = ['placed', 'accepted', 'preparing', 'ready'];

const INDIA_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// YYYY-MM-DD for the given instant, on the India calendar.
export function indiaDate(date = new Date()) {
  return INDIA_DAY.format(date);
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function count(value) {
  return Math.max(0, Math.trunc(num(value)));
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

export function summarizeDay({ businessDate, orders = {}, feedback = {}, generatedAt }) {
  const byStatus = {};
  for (const status of STATUSES) byStatus[status] = count(orders[status]);

  const total = count(orders.total);
  const active = ACTIVE.reduce((sum, status) => sum + byStatus[status], 0);
  const billable = Math.max(0, total - byStatus.cancelled);
  const sales = round2(orders.sales);
  const collected = round2(orders.collected);

  const prep = orders.prep_minutes;
  const prepMinutes =
    prep === null || prep === undefined || !Number.isFinite(Number(prep))
      ? null
      : Math.max(0, Math.round(Number(prep)));

  const ratings = count(feedback.count);
  const average = feedback.average;
  const hasAverage =
    ratings > 0 && average !== null && average !== undefined && Number.isFinite(Number(average));

  return {
    businessDate,
    orders: {
      total,
      active,
      completed: byStatus.completed,
      cancelled: byStatus.cancelled,
      byStatus,
    },
    sales: {
      total: sales,
      collected,
      pending: Math.max(0, round2(sales - collected)),
      averageOrder: billable > 0 ? round2(sales / billable) : null,
    },
    prepMinutes,
    feedback: { count: ratings, average: hasAverage ? round2(average) : null },
    generatedAt,
  };
}

export function createOverviewService({ store, now = () => new Date() }) {
  return {
    async today() {
      const at = now();
      const businessDate = indiaDate(at);
      const raw = await store.daySummary(businessDate);
      return summarizeDay({
        businessDate,
        orders: raw?.orders,
        feedback: raw?.feedback,
        generatedAt: at.toISOString(),
      });
    },
  };
}
