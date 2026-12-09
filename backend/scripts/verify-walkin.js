import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { default: pg } = await import('pg');
const { createPgWalkinStore } = await import('../src/modules/walkin/walkin.store.js');
const { createWalkinService } = await import('../src/modules/walkin/walkin.service.js');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set in backend/.env');
  process.exit(1);
}
const local = /localhost|127\.0\.0\.1/.test(url);
const pool = new pg.Pool({
  connectionString: url,
  max: 2,
  ssl: local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: false },
});

const results = [];
function check(name, ok, detail = '') {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`);
}

const billNo = `VERIFY-${Date.now()}`;

async function cleanup() {
  try {
    await pool.query("delete from walkin_bills where bill_no like 'VERIFY-%'");
  } catch (err) {
    console.error('cleanup failed:', err.message);
  }
}

try {
  const table = await pool.query("select to_regclass('public.walkin_bills') as t");
  if (!table.rows[0].t) {
    console.error('walkin_bills does not exist. Run: npm run migrate:up');
    process.exit(1);
  }

  const service = createWalkinService({ store: createPgWalkinStore(pool) });
  const payload = {
    billNo,
    billDate: '2026-09-14',
    billTime: '14:05',
    tableNo: '58',
    serverName: 'VERIFY',
    paymentMethod: 'cash',
    items: [
      { name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 },
      { name: 'Tandoori Butter Roti', quantity: 4, unitPrice: 0, amount: 0 },
    ],
    subtotal: 905,
    tax: 45,
    grandTotal: 950,
  };

  const saved = await service.saveBill(payload);
  check(
    'save returns an id and 2 lines',
    Boolean(saved.id) && saved.items.length === 2,
    JSON.stringify(saved),
  );
  check('bill date stays a plain string', saved.billDate === '2026-09-14', String(saved.billDate));
  check('bill time is HH:MM', saved.billTime === '14:05', String(saved.billTime));
  check(
    'money comes back as numbers',
    saved.grandTotal === 950 && saved.tax === 45 && saved.items[0].unitPrice === 905,
  );
  check(
    'no warnings for a consistent bill',
    saved.warnings.length === 0,
    JSON.stringify(saved.warnings),
  );

  let duplicateCode = null;
  try {
    await service.saveBill(payload);
  } catch (err) {
    duplicateCode = err.code;
  }
  check(
    'duplicate is refused with DUPLICATE_BILL',
    duplicateCode === 'DUPLICATE_BILL',
    String(duplicateCode),
  );

  const found = await service.getBill(saved.id);
  check('get returns the same bill', found.billNo === billNo && found.items.length === 2);

  const listed = await service.listBills({ q: billNo });
  check(
    'list finds it by bill number',
    listed.bills.length === 1 && listed.bills[0].itemCount === 2,
  );

  const summary = await service.summaryForDate('2026-09-14');
  check('summary counts it', summary.bills >= 1 && summary.total >= 950, JSON.stringify(summary));

  await service.deleteBill(saved.id);
  let afterDelete = null;
  try {
    await service.getBill(saved.id);
  } catch (err) {
    afterDelete = err.code;
  }
  check('delete removes it', afterDelete === 'BILL_NOT_FOUND', String(afterDelete));
  const orphans = await pool.query(
    'select count(*)::int as n from walkin_bill_items where bill_id = $1',
    [saved.id],
  );
  check('delete removes its lines too', orphans.rows[0].n === 0);
} catch (err) {
  check('script ran without an error', false, err.stack || err.message);
} finally {
  await cleanup();
  await pool.end();
}

const failed = results.filter((ok) => !ok).length;
console.log(
  failed === 0
    ? `\nAll ${results.length} checks passed.`
    : `\n${failed} of ${results.length} checks FAILED.`,
);
process.exit(failed === 0 ? 0 : 1);
