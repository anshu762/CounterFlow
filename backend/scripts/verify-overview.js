import dotenv from 'dotenv';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { createPgOverviewStore } = await import('../src/modules/overview/overview.store.js');
const { createOverviewService, STATUSES } =
  await import('../src/modules/overview/overview.service.js');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let failed = false;

function check(label, ok, detail = '') {
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}

try {
  const service = createOverviewService({ store: createPgOverviewStore(pool) });
  const summary = await service.today();
  console.log(JSON.stringify(summary, null, 2));

  const statusSum = STATUSES.reduce((sum, s) => sum + summary.orders.byStatus[s], 0);
  check('status counts add up to the total', statusSum === summary.orders.total);

  const { rows } = await pool.query(
    `SELECT (count(*))::int AS n FROM orders
     WHERE business_date = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
  );
  check(
    'total matches an independent count for today (India)',
    rows[0].n === summary.orders.total,
    `db=${rows[0].n} summary=${summary.orders.total}`,
  );

  check('collected is never more than sales', summary.sales.collected <= summary.sales.total);
  check(
    'active plus completed plus cancelled equals the total',
    summary.orders.active + summary.orders.completed + summary.orders.cancelled ===
      summary.orders.total,
  );
} catch (err) {
  failed = true;
  console.error('FAIL  verify-overview crashed:', err);
} finally {
  await pool.end();
}

process.exitCode = failed ? 1 : 0;
