/* global process, console */
// Fills the DEVELOPMENT database with believable demo data for the Analytics page.
//   node database/scripts/seed-analytics-demo.cjs                add (or refresh) the demo data
//   node database/scripts/seed-analytics-demo.cjs --days=90      cover the last 90 days (7..366, default 60)
//   node database/scripts/seed-analytics-demo.cjs --remove       delete everything this script added
// It refuses to run when NODE_ENV is production. Demo rows are tagged:
//   orders   -> belong to the customer "Demo Analytics" (phone +919000000090)
//   walk-in  -> bill_no starts with "DEMO-"
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const dotenv = require('dotenv');
const { Client } = require('pg');

const DEMO_PHONE = '+919000000090';
const DEMO_NAME = 'Demo Analytics';
const BILL_PREFIX = 'DEMO-';
const BILL_NO_START = 900000000;
const IST_OFFSET_MS = 330 * 60 * 1000;

// Hour of day -> how busy it is. Two peaks: lunch and early evening.
const HOUR_WEIGHTS = {
  8: 2,
  9: 4,
  10: 6,
  11: 8,
  12: 11,
  13: 13,
  14: 9,
  15: 6,
  16: 8,
  17: 11,
  18: 14,
  19: 12,
  20: 8,
  21: 4,
};
const HOURS = Object.keys(HOUR_WEIGHTS).map(Number);
const WEEKDAY_FACTOR = [1.25, 0.85, 0.9, 0.9, 1.0, 1.2, 1.4]; // Sunday .. Saturday
const LINE_WEIGHTS = [
  [1, 45],
  [2, 35],
  [3, 15],
  [4, 5],
];
const QTY_WEIGHTS = [
  [1, 70],
  [2, 22],
  [3, 8],
];
const CATEGORY_WEIGHTS = [
  ['food', 50],
  ['service', 20],
  ['wait_time', 15],
  ['billing', 5],
  ['other', 10],
];
const PAYMENT_WEIGHTS = [
  ['upi', 50],
  ['cash', 35],
  ['card', 15],
];
const COMMENTS = {
  5: ['Loved it, will be back!', 'Fresh food and quick service.', 'Best coffee around.'],
  4: ['Really good, a little crowded.', 'Tasty food and fair prices.'],
  3: ['Okay overall.', 'Average, could be quicker.'],
  2: ['Waited too long for my order.', 'Not as hot as I expected.'],
  1: ['My order was wrong and cold.'],
};
// Walk-in only items: not on the menu, so they show up as "Uncategorised".
const EXTRAS = [
  ['House Special Combo', 22000],
  ['Birthday Cake Slice', 14000],
  ['Seasonal Mocktail', 13000],
];

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20260101);

function pickWeighted(entries) {
  const total = entries.reduce((sum, entry) => sum + entry[1], 0);
  let r = rand() * total;
  for (const [value, weight] of entries) {
    r -= weight;
    if (r < 0) return value;
  }
  return entries[entries.length - 1][0];
}

const pad = (n) => String(n).padStart(2, '0');
const money = (paise) => (paise / 100).toFixed(2);

function istInstant(ymd, hour, minute) {
  return new Date(`${ymd}T${pad(hour)}:${pad(minute)}:00+05:30`);
}

function istParts(date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return { ymd: shifted.toISOString().slice(0, 10), hour: shifted.getUTCHours() };
}

function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function weekday(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

async function insertMany(client, table, rows) {
  if (rows.length === 0) return 0;
  const cols = Object.keys(rows[0]);
  const names = cols.map((c) => `"${c}"`).join(', ');
  const perStatement = Math.max(1, Math.floor(60000 / cols.length));
  for (let i = 0; i < rows.length; i += perStatement) {
    const params = [];
    const groups = rows.slice(i, i + perStatement).map((row) => {
      const marks = cols.map((c) => {
        params.push(row[c]);
        return `$${params.length}`;
      });
      return `(${marks.join(', ')})`;
    });
    await client.query(`insert into ${table} (${names}) values ${groups.join(', ')}`, params);
  }
  return rows.length;
}

async function removeDemo(client) {
  const customer = await client.query('select customer_id from customers where phone = $1', [
    DEMO_PHONE,
  ]);
  let orders = 0;
  if (customer.rows.length > 0) {
    const id = customer.rows[0].customer_id;
    // Order lines, history and feedback go with the order.
    orders = (await client.query('delete from orders where customer_id = $1', [id])).rowCount;
    await client.query('delete from customers where customer_id = $1', [id]);
  }
  const bills = await client.query('delete from walkin_bills where bill_no like $1', [
    `${BILL_PREFIX}%`,
  ]);
  return { orders, bills: bills.rowCount };
}

async function loadMenu(client) {
  const { rows } = await client.query(
    'select * from menu_items where deleted_at is null order by item_id',
  );
  const usable = rows.filter((row) => Number(row.price) > 0);
  if (usable.length < 5) {
    throw new Error('The menu has fewer than 5 items. Seed the menu first: npm run db:menu:seed');
  }
  const wanted = Math.min(18, usable.length);
  const step = usable.length / wanted;
  return Array.from({ length: wanted }, (_, i) => usable[Math.floor(i * step)]).map((row) => ({
    id: row.item_id,
    name: row.name,
    pricePaise: Math.round(Number(row.price) * 100),
    gst: Math.min(28, Math.max(0, Number(row.gst_percent ?? 5))),
    isVeg: row.is_veg ?? true,
    prep: Number(row.prep_time_minutes) > 0 ? Number(row.prep_time_minutes) : 10,
  }));
}

function printNext(days) {
  console.log('\nNext: refresh the summary tables so the dashboard sees the change:');
  console.log(`  node backend/scripts/recompute-analytics.js --days ${days}`);
}

async function main() {
  const args = process.argv.slice(2);
  const remove = args.includes('--remove');
  const daysArg = args.find((a) => a.startsWith('--days='));
  const days = daysArg ? Number(daysArg.split('=')[1]) : 60;
  if (!Number.isInteger(days) || days < 7 || days > 366) {
    throw new Error('--days must be a whole number from 7 to 366');
  }

  const here = path.dirname(require.main.filename);
  const envPath = path.join(here, '..', '..', 'backend', '.env');
  const fileEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
  const nodeEnv = process.env.NODE_ENV || fileEnv.NODE_ENV || 'development';
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run: NODE_ENV is production. This is for the dev database only.');
  }
  const url = fileEnv.DATABASE_URL_DIRECT || process.env.DATABASE_URL_DIRECT;
  if (!url) throw new Error('DATABASE_URL_DIRECT is missing in backend/.env');

  const client = new Client({ connectionString: url });
  await client.connect();
  const host = (url.match(/@([^/:?]+)/) || [])[1] || 'unknown host';
  console.log(`Database: ${host}`);

  try {
    await client.query('begin');
    const removed = await removeDemo(client);

    if (remove) {
      await client.query('commit');
      console.log(`Removed ${removed.orders} demo orders and ${removed.bills} demo walk-in bills.`);
      printNext(days);
      return;
    }

    const menu = await loadMenu(client);
    const popularity = menu.map((_, i) => [i, 1 / Math.pow(i + 1, 0.9)]);

    const { ymd: today, hour: nowHour } = istParts(new Date());
    const dayList = Array.from({ length: days }, (_, i) => addDays(today, i - (days - 1)));

    const customer = await client.query(
      'insert into customers (name, phone, password_hash) values ($1, $2, $3) returning customer_id',
      [DEMO_NAME, DEMO_PHONE, 'x'],
    );
    const customerId = customer.rows[0].customer_id;

    // Numbers must not clash with real orders.
    const tokens = new Map();
    const tokenRows = await client.query(
      'select business_date::text as d, max(token_no)::int as m from orders where business_date between $1 and $2 group by business_date',
      [dayList[0], today],
    );
    for (const row of tokenRows.rows) tokens.set(row.d, row.m);
    const billRow = await client.query(
      'select coalesce(max(bill_no), 0) as m from orders where bill_no >= $1',
      [BILL_NO_START],
    );
    let nextBill = Math.max(BILL_NO_START, Number(billRow.rows[0].m)) + 1;

    const completedOrders = [];
    const cancelledOrders = [];
    const orderLines = [];
    const feedbackRows = [];
    const bills = [];
    const billLines = [];
    const now = new Date();

    const linesFor = (count) => {
      const used = new Set();
      const lines = [];
      for (let tries = 0; lines.length < count && tries < 40; tries += 1) {
        const idx = pickWeighted(popularity);
        if (used.has(idx)) continue;
        used.add(idx);
        lines.push({ item: menu[idx], qty: pickWeighted(QTY_WEIGHTS) });
      }
      if (lines.length === 0) lines.push({ item: menu[0], qty: 1 });
      return lines;
    };

    const billLinesFor = (count) => {
      const used = new Set();
      const lines = [];
      for (let tries = 0; lines.length < count && tries < 40; tries += 1) {
        let name;
        let pricePaise;
        if (rand() < 0.2) {
          [name, pricePaise] = EXTRAS[Math.floor(rand() * EXTRAS.length)];
        } else {
          const item = menu[pickWeighted(popularity)];
          name = item.name;
          pricePaise = item.pricePaise;
        }
        if (used.has(name)) continue;
        used.add(name);
        lines.push({ name, pricePaise, qty: pickWeighted(QTY_WEIGHTS) });
      }
      if (lines.length === 0)
        lines.push({ name: menu[0].name, pricePaise: menu[0].pricePaise, qty: 1 });
      return lines;
    };

    for (let index = 0; index < dayList.length; index += 1) {
      const ymd = dayList[index];
      const hours = ymd === today ? HOURS.filter((h) => h < nowHour) : HOURS;
      if (hours.length === 0) continue;
      const hourEntries = hours.map((h) => [h, HOUR_WEIGHTS[h]]);
      const share =
        hours.reduce((sum, h) => sum + HOUR_WEIGHTS[h], 0) /
        HOURS.reduce((sum, h) => sum + HOUR_WEIGHTS[h], 0);
      const factor = WEEKDAY_FACTOR[weekday(ymd)];
      const progress = days > 1 ? index / (days - 1) : 1;
      const growth = 0.8 + 0.4 * progress;
      const orderCount = Math.round(16 * factor * growth * (0.8 + 0.4 * rand()) * share);
      const billCount = Math.round(9 * factor * growth * (0.75 + 0.5 * rand()) * share);
      let token = tokens.get(ymd) ?? 0;

      for (let n = 0; n < orderCount; n += 1) {
        const orderId = randomUUID();
        const hour = pickWeighted(hourEntries);
        const placed = istInstant(ymd, hour, Math.floor(rand() * 40));
        const lines = linesFor(pickWeighted(LINE_WEIGHTS));
        let subP = 0;
        let gstP = 0;
        for (const { item, qty } of lines) {
          const lineSub = item.pricePaise * qty;
          const lineGst = Math.round((lineSub * item.gst) / 100);
          subP += lineSub;
          gstP += lineGst;
          orderLines.push({
            order_id: orderId,
            item_id: item.id,
            name: item.name,
            unit_price: money(item.pricePaise),
            gst_percent: item.gst,
            is_veg: item.isVeg,
            prep_time_minutes: item.prep,
            quantity: qty,
            line_subtotal: money(lineSub),
            line_gst: money(lineGst),
            line_total: money(lineSub + lineGst),
          });
        }
        token += 1;
        const base = {
          order_id: orderId,
          customer_id: customerId,
          business_date: ymd,
          token_no: token,
          bill_no: nextBill,
          subtotal: money(subP),
          gst_total: money(gstP),
          grand_total: money(subP + gstP),
          eta_minutes: 15,
          estimated_ready_at: new Date(placed.getTime() + 15 * 60000).toISOString(),
          placed_at: placed.toISOString(),
        };
        nextBill += 1;

        if (rand() < 0.06) {
          cancelledOrders.push({
            ...base,
            status: 'cancelled',
            cancelled_at: new Date(placed.getTime() + 4 * 60000).toISOString(),
            cancelled_by: 'customer',
            cancel_reason: 'Changed my mind',
          });
          continue;
        }

        const completed = new Date(placed.getTime() + 14 * 60000);
        completedOrders.push({
          ...base,
          status: 'completed',
          payment_status: 'paid',
          paid_at: completed.toISOString(),
          completed_at: completed.toISOString(),
        });

        if (rand() < 0.35) {
          const p = progress;
          const rating = pickWeighted([
            [5, 36 + 10 * p],
            [4, 32],
            [3, 16],
            [2, 10 - 4 * p],
            [1, 6 - 3 * p],
          ]);
          const wanted = completed.getTime() + (5 + Math.floor(rand() * 35)) * 60000;
          const options = COMMENTS[rating];
          feedbackRows.push({
            order_id: orderId,
            customer_id: customerId,
            rating,
            category: pickWeighted(CATEGORY_WEIGHTS),
            comment: rand() < 0.35 ? options[Math.floor(rand() * options.length)] : null,
            created_at: new Date(Math.min(wanted, now.getTime())).toISOString(),
          });
        }
      }

      for (let n = 0; n < billCount; n += 1) {
        const billId = randomUUID();
        const hour = pickWeighted(hourEntries);
        const minute = Math.floor(rand() * 60);
        const lines = billLinesFor(pickWeighted(LINE_WEIGHTS));
        let subP = 0;
        lines.forEach((line, i) => {
          const amount = line.pricePaise * line.qty;
          subP += amount;
          billLines.push({
            bill_id: billId,
            line_no: i + 1,
            name: line.name,
            quantity: line.qty,
            unit_price: money(line.pricePaise),
            amount: money(amount),
          });
        });
        const tax = Math.round((subP * 5) / 100);
        bills.push({
          bill_id: billId,
          bill_no: `${BILL_PREFIX}${ymd.replace(/-/g, '')}-${String(n + 1).padStart(3, '0')}`,
          bill_date: ymd,
          bill_time: rand() < 0.12 ? null : `${pad(hour)}:${pad(minute)}:00`,
          table_no: `T${1 + Math.floor(rand() * 12)}`,
          server_name: ['Ravi', 'Meena', 'Arjun'][Math.floor(rand() * 3)],
          payment_method: pickWeighted(PAYMENT_WEIGHTS),
          subtotal: money(subP),
          tax_rate: 5,
          tax: money(tax),
          grand_total: money(subP + tax),
        });
      }
      tokens.set(ymd, token);
    }

    await insertMany(client, 'orders', completedOrders);
    await insertMany(client, 'orders', cancelledOrders);
    await insertMany(client, 'order_items', orderLines);
    await insertMany(client, 'feedback', feedbackRows);
    await insertMany(client, 'walkin_bills', bills);
    await insertMany(client, 'walkin_bill_items', billLines);
    await client.query('commit');

    console.log(
      `Added ${completedOrders.length} completed and ${cancelledOrders.length} cancelled app orders ` +
        `(${orderLines.length} lines), ${feedbackRows.length} ratings and ${bills.length} walk-in bills ` +
        `(${billLines.length} lines) over ${days} days.`,
    );
    console.log('They also show on Order history, Walk-in bills and the Overview page.');
    console.log('Remove them any time with: npm run db:analytics:demo:remove');
    printNext(days);
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(`Demo data failed: ${err.message}`);
  process.exitCode = 1;
});
