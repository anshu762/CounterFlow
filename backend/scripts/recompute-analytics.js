import dotenv from 'dotenv';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const { createPgAnalyticsStore } = await import('../src/modules/analytics/analytics.store.js');
const { createAnalyticsService } = await import('../src/modules/analytics/analytics.service.js');
const { addDays } = await import('../src/modules/analytics/analytics.dates.js');
const { businessDateOf } = await import('../src/utils/businessDate.js');

// node backend/scripts/recompute-analytics.js [--days 35] [--from YYYY-MM-DD --to YYYY-MM-DD]
const args = process.argv.slice(2);
const arg = (name) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const to = arg('to') ?? businessDateOf();
const from = arg('from') ?? addDays(to, -(Number(arg('days') ?? 35) - 1));

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
let failed = false;
function check(label, ok, detail = '') {
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}
const close = (a, b) => Math.abs(a - b) < 0.005;
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key]), 0);

try {
  const store = createPgAnalyticsStore(pool);
  const service = createAnalyticsService({ store });
  console.log(`Recomputing ${from} to ${to} ...`);
  const result = await service.recompute({ from, to });
  console.log(JSON.stringify(result));
  check('recompute finished', result.status === 'done');

  const daily = await store.dailyRows(from, to);
  const hourly = await store.hourlyRows(from, to);
  check('one daily row for every day', daily.length === result.days, `rows=${daily.length}`);

  const orders = (
    await pool.query(
      `SELECT count(*)::int AS n, coalesce(sum(grand_total), 0)::float8 AS revenue
         FROM orders WHERE status = 'completed' AND business_date BETWEEN $1::date AND $2::date`,
      [from, to],
    )
  ).rows[0];
  check('completed orders match', sum(daily, 'appOrders') === orders.n, `db=${orders.n}`);
  check('app revenue matches', close(sum(daily, 'appRevenue'), orders.revenue));

  const units = (
    await pool.query(
      `SELECT coalesce(sum(oi.quantity), 0)::int AS n
         FROM order_items oi JOIN orders o ON o.order_id = oi.order_id
        WHERE o.status = 'completed' AND o.business_date BETWEEN $1::date AND $2::date`,
      [from, to],
    )
  ).rows[0];
  check('items sold match', sum(daily, 'appItems') === units.n, `db=${units.n}`);

  const bills = (
    await pool.query(
      `SELECT count(*)::int AS n, coalesce(sum(grand_total), 0)::float8 AS revenue
         FROM walkin_bills WHERE bill_date BETWEEN $1::date AND $2::date`,
      [from, to],
    )
  ).rows[0];
  check('walk-in bills match', sum(daily, 'walkinBills') === bills.n, `db=${bills.n}`);
  check('walk-in revenue matches', close(sum(daily, 'walkinRevenue'), bills.revenue));

  check('every order has an hour', sum(hourly, 'appOrders') === sum(daily, 'appOrders'));
  check(
    'hourly revenue adds up to daily',
    close(sum(hourly, 'appRevenue'), sum(daily, 'appRevenue')),
  );

  const again = await service.recompute({ from, to });
  const daily2 = await store.dailyRows(from, to);
  check(
    'running it again changes nothing',
    again.status === 'done' &&
      JSON.stringify(daily.map(({ computedAt: _c, ...rest }) => rest)) ===
        JSON.stringify(daily2.map(({ computedAt: _c, ...rest }) => rest)),
  );

  const report = await service.report({ from, to, group: 'day' });
  console.log(
    JSON.stringify(
      { totals: report.totals, peak: report.hourly.peak, feedback: report.feedback.count },
      null,
      2,
    ),
  );
  check(
    'report revenue matches the daily rows',
    close(report.totals.revenue, orders.revenue + bills.revenue),
  );
} catch (err) {
  failed = true;
  console.error('FAIL  recompute-analytics crashed:', err);
} finally {
  await pool.end();
}
process.exitCode = failed ? 1 : 0;
