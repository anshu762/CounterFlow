/* global process, console */
// Checks the 5A analytics tables on the dev database. Everything is rolled back.
//   node database/scripts/verify-analytics.cjs
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { Client } = require('pg');

const TABLES = [
  'daily_sales_summary',
  'hourly_sales_summary',
  'item_sales_summary',
  'feedback_summary',
];
const DAY = '2000-01-01';
const DAY2 = '2000-01-02';

let passed = 0;
let failed = 0;

function record(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` (${detail})` : ''}`);
  }
}

async function step(client, name, fn) {
  await client.query('savepoint sp');
  try {
    const value = await fn();
    await client.query('release savepoint sp');
    record(name, true);
    return value;
  } catch (err) {
    await client.query('rollback to savepoint sp');
    await client.query('release savepoint sp');
    record(name, false, err.message);
    return null;
  }
}

async function rejects(client, name, code, fn) {
  await client.query('savepoint sp');
  let got = 'no error';
  try {
    await fn();
  } catch (err) {
    got = err.code ?? err.message;
  }
  await client.query('rollback to savepoint sp');
  await client.query('release savepoint sp');
  record(name, got === code, `expected ${code}, got ${got}`);
}

async function insert(client, table, row) {
  const cols = Object.keys(row);
  const names = cols.map((c) => `"${c}"`).join(', ');
  const marks = cols.map((_, i) => `$${i + 1}`).join(', ');
  const sql = `insert into ${table} (${names}) values (${marks}) returning *`;
  const result = await client.query(
    sql,
    cols.map((c) => row[c]),
  );
  return result.rows[0];
}

async function exists(client, table) {
  const { rows } = await client.query('select to_regclass($1) as t', [`public.${table}`]);
  return rows[0].t !== null;
}

async function main() {
  const here = path.dirname(require.main.filename);
  const envPath = path.join(here, '..', '..', 'backend', '.env');
  const url = dotenv.parse(fs.readFileSync(envPath)).DATABASE_URL_DIRECT;
  if (!url) throw new Error('DATABASE_URL_DIRECT is missing in backend/.env');

  const client = new Client({ connectionString: url });
  await client.connect();
  const host = (url.match(/@([^/:?]+)/) || [])[1] || 'unknown host';
  console.log(`Database: ${host} (everything is rolled back)\n`);

  try {
    await client.query('begin');

    for (const table of TABLES) {
      record(`table ${table} exists`, await exists(client, table));
    }
    const migration = await client.query(
      "select name from pgmigrations where name like '%analytics_summaries'",
    );
    record('migration "analytics_summaries" recorded', migration.rows.length === 1);

    // ---- daily
    const daily = await step(client, 'daily row insert fills the defaults', () =>
      insert(client, 'daily_sales_summary', { summary_date: DAY }),
    );
    record(
      'daily defaults are zero and the peak hours are empty',
      Boolean(daily) &&
        Number(daily.app_revenue) === 0 &&
        daily.app_orders === 0 &&
        daily.app_items === 0 &&
        Number(daily.walkin_revenue) === 0 &&
        daily.walkin_bills === 0 &&
        Number(daily.walkin_items) === 0 &&
        daily.peak_hour === null &&
        daily.app_peak_hour === null &&
        daily.walkin_peak_hour === null &&
        daily.computed_at instanceof Date,
    );
    await rejects(client, 'a second row for the same day is rejected', '23505', () =>
      insert(client, 'daily_sales_summary', { summary_date: DAY }),
    );
    await rejects(client, 'peak hour 24 is rejected', '23514', () =>
      insert(client, 'daily_sales_summary', { summary_date: '2000-02-01', peak_hour: 24 }),
    );
    await rejects(client, 'peak hour -1 is rejected', '23514', () =>
      insert(client, 'daily_sales_summary', { summary_date: '2000-02-01', peak_hour: -1 }),
    );
    await rejects(client, 'app peak hour 24 is rejected', '23514', () =>
      insert(client, 'daily_sales_summary', { summary_date: '2000-02-01', app_peak_hour: 24 }),
    );
    await rejects(client, 'walk-in peak hour 99 is rejected', '23514', () =>
      insert(client, 'daily_sales_summary', { summary_date: '2000-02-01', walkin_peak_hour: 99 }),
    );
    const rounded = await step(client, 'peak hour 0 and 23 are allowed, money is rounded', () =>
      insert(client, 'daily_sales_summary', {
        summary_date: DAY2,
        peak_hour: 0,
        app_peak_hour: 23,
        app_revenue: 1234.567,
        walkin_items: 2.5,
      }),
    );
    record(
      'money keeps 2 decimals and walk-in items keep 3',
      Boolean(rounded) &&
        Number(rounded.app_revenue) === 1234.57 &&
        Number(rounded.walkin_items) === 2.5,
    );

    // ---- hourly
    await step(client, 'hourly row insert', () =>
      insert(client, 'hourly_sales_summary', {
        summary_date: DAY,
        hour_of_day: 9,
        app_revenue: 120.5,
        app_orders: 2,
      }),
    );
    await rejects(client, 'the same day and hour twice is rejected', '23505', () =>
      insert(client, 'hourly_sales_summary', { summary_date: DAY, hour_of_day: 9 }),
    );
    await step(client, 'the same hour on another day is allowed', () =>
      insert(client, 'hourly_sales_summary', { summary_date: DAY2, hour_of_day: 9 }),
    );
    await rejects(client, 'hour 24 is rejected', '23514', () =>
      insert(client, 'hourly_sales_summary', { summary_date: DAY, hour_of_day: 24 }),
    );
    await rejects(client, 'hour -1 is rejected', '23514', () =>
      insert(client, 'hourly_sales_summary', { summary_date: DAY, hour_of_day: -1 }),
    );

    // ---- items
    const item = await step(client, 'item row insert fills the defaults', () =>
      insert(client, 'item_sales_summary', {
        summary_date: DAY,
        item_key: 'm:test-item',
        name: 'Test item',
        app_qty: 2,
        app_revenue: 100,
      }),
    );
    record(
      'item category defaults to Uncategorised and walk-in figures to zero',
      Boolean(item) &&
        item.category === 'Uncategorised' &&
        Number(item.walkin_qty) === 0 &&
        Number(item.walkin_revenue) === 0,
    );
    await rejects(client, 'the same day and item key twice is rejected', '23505', () =>
      insert(client, 'item_sales_summary', {
        summary_date: DAY,
        item_key: 'm:test-item',
        name: 'Test item',
      }),
    );
    await rejects(client, 'an item without a name is rejected', '23502', () =>
      insert(client, 'item_sales_summary', { summary_date: DAY, item_key: 'n:nameless' }),
    );
    const fractional = await step(client, 'a fractional walk-in quantity is allowed', () =>
      insert(client, 'item_sales_summary', {
        summary_date: DAY,
        item_key: 'n:loose tea',
        name: 'Loose tea',
        walkin_qty: 1.5,
        walkin_revenue: 75,
      }),
    );
    record(
      'walk-in quantity keeps 3 decimals',
      Boolean(fractional) && Number(fractional.walkin_qty) === 1.5,
    );

    // ---- feedback
    const fb = await step(client, 'feedback row insert fills the defaults', () =>
      insert(client, 'feedback_summary', {
        summary_date: DAY,
        category: 'food',
        ratings_count: 3,
        rating_sum: 12,
        star4: 3,
      }),
    );
    record(
      'unused star counts default to zero',
      Boolean(fb) && fb.star1 === 0 && fb.star2 === 0 && fb.star3 === 0 && fb.star5 === 0,
    );
    await rejects(client, 'an unknown feedback topic is rejected', '23514', () =>
      insert(client, 'feedback_summary', { summary_date: DAY, category: 'taste' }),
    );
    await rejects(client, 'the same day and topic twice is rejected', '23505', () =>
      insert(client, 'feedback_summary', { summary_date: DAY, category: 'food' }),
    );
    await step(client, 'another topic on the same day is allowed', () =>
      insert(client, 'feedback_summary', { summary_date: DAY, category: 'wait_time' }),
    );

    // ---- the migration file itself: Down then Up, inside this transaction
    const file = path.join(here, '..', 'migrations', '1790000080000_analytics_summaries.sql');
    const sql = fs.readFileSync(file, 'utf8');
    const cut = sql.indexOf('-- Down Migration');
    if (cut < 0) throw new Error('The migration has no "-- Down Migration" marker');
    const up = sql.slice(0, cut);
    const down = sql.slice(cut);
    await step(client, 'Down removes the four tables and Up brings them back', async () => {
      await client.query(down);
      for (const table of TABLES) {
        if (await exists(client, table)) throw new Error(`${table} still exists after Down`);
      }
      await client.query(up);
      for (const table of TABLES) {
        if (!(await exists(client, table))) throw new Error(`${table} missing after Up`);
      }
    });
  } finally {
    await client.query('rollback').catch(() => {});
    await client.end().catch(() => {});
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Verify failed: ${err.message}`);
  process.exitCode = 1;
});
