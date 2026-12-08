import { fileURLToPath } from 'node:url';
import process, { stdout } from 'node:process';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';

// Loads backend/.env first, then imports code that reads it.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { pool, closeDb } = await import('../src/config/db.js');
const { createMenuStore } = await import('../src/modules/menu/menu.store.js');
const { createPgSettingsStore } = await import('../src/modules/settings/settings.store.js');
const { createPgOrderStore } = await import('../src/modules/orders/orders.store.js');
const { createOrderEngine } = await import('../src/modules/orders/orders.engine.js');
const { createOrdersService } = await import('../src/modules/orders/orders.service.js');

const PHONE = '+919000000097';
const FAKE_NOW = new Date('2001-02-03T08:00:00.000Z'); // business date 2001-02-03
const FAKE_DATE = '2001-02-03';

let passed = 0;
let failed = 0;
const say = (text) => stdout.write(`${text}\n`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    say(`PASS  ${name}`);
  } else {
    failed += 1;
    say(`FAIL  ${name}${detail ? ` (${detail})` : ''}`);
  }
}

async function errorCode(promise) {
  try {
    await promise;
    return null;
  } catch (err) {
    return err.code ?? err.message;
  }
}

// Waits for EVERY promise to finish, so nothing is still running when cleanup starts.
async function settleAll(promises) {
  const results = await Promise.allSettled(promises);
  return {
    values: results.filter((r) => r.status === 'fulfilled').map((r) => r.value),
    errors: results.filter((r) => r.status === 'rejected').map((r) => r.reason),
  };
}

const describeError = (err) => `${err?.code ? `${err.code}: ` : ''}${err?.message ?? err}`;

// Never throws, so it can never hide the real error. Finds the test customer by phone.
async function cleanup() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const who = 'select customer_id from customers where phone = $1';
      await pool.query(`delete from feedback where customer_id in (${who})`, [PHONE]);
      await pool.query(`delete from orders where customer_id in (${who})`, [PHONE]);
      await pool.query('delete from token_counters where business_date = $1::date', [FAKE_DATE]);
      await pool.query('delete from customers where phone = $1', [PHONE]);
      return true;
    } catch (err) {
      say(`cleanup attempt ${attempt} failed: ${err.message}`);
      await sleep(1000 * attempt);
    }
  }
  return false;
}

async function main() {
  if (!pool) throw new Error('DATABASE_URL is not set in backend/.env');

  const menuStore = createMenuStore(pool);
  const settingsStore = createPgSettingsStore(pool);
  const store = createPgOrderStore(pool);
  const engine = createOrderEngine({ store, menuStore, settingsStore, now: () => FAKE_NOW });
  const service = createOrdersService({ engine, store, now: () => FAKE_NOW });

  const settings = await settingsStore.get();
  if (!settings?.acceptingOrders) throw new Error('Turn "accepting orders" on first');

  if (!(await cleanup())) throw new Error('Could not clear leftovers from an earlier run');

  const owner = await pool.query(
    "select user_id from admin_users where role = 'owner' and is_active limit 1",
  );
  if (!owner.rows[0]) throw new Error('No active owner found');
  const adminId = owner.rows[0].user_id;

  const customerId = (
    await pool.query(
      `insert into customers (name, phone, password_hash) values ('Engine Check', $1, 'x')
       returning customer_id`,
      [PHONE],
    )
  ).rows[0].customer_id;

  const categories = new Set(
    (await menuStore.listCategories({ activeOnly: true })).map((c) => c.id),
  );
  const items = (await menuStore.listItems({ availableOnly: true })).filter((i) =>
    categories.has(i.categoryId),
  );
  const everyVariant = await menuStore.listVariants();
  const withSizes = new Set(everyVariant.map((v) => v.itemId));
  const plain = items.find((i) => !withSizes.has(i.id));
  const sizedVariant = (await menuStore.listVariants({ availableOnly: true })).find((v) =>
    items.some((i) => i.id === v.itemId),
  );
  if (!plain || !sizedVariant) throw new Error('Need one plain and one sized menu item');

  const lines = [
    { itemId: plain.id, quantity: 1 },
    { itemId: sizedVariant.itemId, variantId: sizedVariant.id, quantity: 2 },
  ];
  const place = (key, extra = {}) =>
    engine.placeOrder({ customerId, idempotencyKey: key, items: lines, ...extra });
  const admin = { type: 'admin', id: adminId };
  const customer = { type: 'customer', id: customerId };

  // 1. twenty orders at the same moment
  const runId = Date.now();
  const started = Date.now();
  const batch = await settleAll(
    Array.from({ length: 20 }, (_, i) => place(`live-${runId}-${i}-abcd`)),
  );
  say(`      (20 simultaneous orders took ${Date.now() - started} ms)`);
  check(
    'all 20 simultaneous orders were created',
    batch.errors.length === 0,
    batch.errors.length
      ? `${batch.errors.length} failed, first: ${describeError(batch.errors[0])}`
      : '',
  );
  if (batch.errors.length > 0) {
    throw new Error(`Step 1 failed - ${describeError(batch.errors[0])}`);
  }
  const results = batch.values;

  const tokens = results.map((r) => r.order.tokenNo).sort((a, b) => a - b);
  const bills = new Set(results.map((r) => r.order.billNo));
  check(
    '20 simultaneous orders get tokens 1 to 20',
    JSON.stringify(tokens) === JSON.stringify(Array.from({ length: 20 }, (_, i) => i + 1)),
    tokens.join(','),
  );
  check('20 simultaneous orders get 20 different bill numbers', bills.size === 20);
  const sample = results[0].order;
  check('business date is the Indian day', sample.businessDate === FAKE_DATE, sample.businessDate);
  check('order has both lines', sample.items.length === 2);
  check('totals add up', Math.abs(sample.subtotal + sample.gstTotal - sample.grandTotal) < 0.005);

  // 2. the same request sent twice at once
  const sameKey = `live-${runId}-same-abcd`;
  const twice = await settleAll([place(sameKey), place(sameKey)]);
  check(
    'both copies of a repeated request succeed',
    twice.errors.length === 0,
    twice.errors.length ? describeError(twice.errors[0]) : '',
  );
  if (twice.errors.length > 0) throw new Error(`Step 2 failed - ${describeError(twice.errors[0])}`);
  const [a, b] = twice.values;
  check('a repeated key returns the same order', a.order.id === b.order.id);
  check(
    'exactly one of the two is a replay',
    [a.replayed, b.replayed].filter(Boolean).length === 1,
  );
  const stored = await pool.query(
    'select count(*)::int as n from orders where customer_id = $1 and idempotency_key = $2',
    [customerId, sameKey],
  );
  check('only one row was stored for that key', stored.rows[0].n === 1);

  // 3. status workflow
  const first = results[0].order;
  let current = first;
  for (const to of ['accepted', 'preparing', 'ready', 'completed']) {
    current = await engine.changeStatus({ orderId: first.id, to, actor: admin });
  }
  check('order reached completed', current.status === 'completed' && current.completedAt !== null);
  const hist = await pool.query(
    'select count(*)::int as n from order_status_history where order_id = $1',
    [first.id],
  );
  check('five history rows were written', hist.rows[0].n === 5, String(hist.rows[0].n));

  // 4. customer cancel rules
  const second = results[1].order;
  const cancelled = await engine.changeStatus({
    orderId: second.id,
    to: 'cancelled',
    actor: customer,
  });
  check(
    'customer can cancel a placed order',
    cancelled.status === 'cancelled' && cancelled.cancelledBy === 'customer',
  );
  const third = results[2].order;
  await engine.changeStatus({ orderId: third.id, to: 'accepted', actor: admin });
  check(
    'customer cannot cancel after accepted',
    (await errorCode(
      engine.changeStatus({ orderId: third.id, to: 'cancelled', actor: customer }),
    )) === 'CANCEL_NOT_ALLOWED',
  );

  // 5. two staff accept the same order at once
  const fourth = results[3].order;
  const race = await settleAll([
    engine.changeStatus({ orderId: fourth.id, to: 'accepted', actor: admin }),
    engine.changeStatus({ orderId: fourth.id, to: 'accepted', actor: admin }),
  ]);
  check(
    'only one of two simultaneous accepts wins',
    race.values.length === 1 && race.errors.length === 1 && race.errors[0].code === 'ORDER_CHANGED',
    race.errors.map(describeError).join(' | '),
  );

  // 6. paid at the counter
  const paid = await engine.markPaid({ orderId: first.id, adminId });
  check('order can be marked paid', paid.paymentStatus === 'paid' && paid.paidAt !== null);
  check(
    'a cancelled order cannot be marked paid',
    (await errorCode(engine.markPaid({ orderId: second.id, adminId }))) === 'ORDER_CANCELLED',
  );

  // 7. ETA counts the open orders
  const open = await store.countOpenOrders(FAKE_DATE);
  check('open order count is sensible', open >= 16, String(open));
  // 8. reading orders back (what the order APIs use)
  const history = await service.listCustomerOrders(customerId, { limit: 5, offset: 0 });
  check(
    'customer history returns a page of 5 with more to come',
    history.orders.length === 5 && history.hasMore === true,
    `${history.orders.length}/${history.hasMore}`,
  );
  check(
    'customer history is newest first',
    history.orders.every((o, i, arr) => i === 0 || arr[i - 1].billNo > o.billNo),
  );
  const everything = await service.listCustomerOrders(customerId, { limit: 100, offset: 0 });
  check(
    'customer history has all 21 orders with their lines',
    everything.orders.length === 21 &&
      everything.hasMore === false &&
      everything.orders.every((o) => o.items.length === 2),
    String(everything.orders.length),
  );

  const today = await service.listStaffOrders({ limit: 100, offset: 0, sort: 'oldest' });
  check(
    'staff list defaults to the business date',
    today.businessDate === FAKE_DATE && today.orders.length === 21,
    `${today.businessDate}/${today.orders.length}`,
  );
  check(
    'staff list shows the customer',
    today.orders[0].customer?.name === 'Engine Check' && today.orders[0].customer?.phone === PHONE,
  );
  const onlyStatus = async (status) =>
    (await service.listStaffOrders({ limit: 100, offset: 0, status: [status] })).orders.length;
  check('status filter: 1 completed', (await onlyStatus('completed')) === 1);
  check('status filter: 1 cancelled', (await onlyStatus('cancelled')) === 1);
  check('status filter: 2 accepted', (await onlyStatus('accepted')) === 2);
  check(
    'a different date returns nothing, "all" returns everything',
    (await service.listStaffOrders({ limit: 100, offset: 0, date: '2001-02-04' })).orders.length ===
      0 &&
      (await service.listStaffOrders({ limit: 100, offset: 0, date: 'all' })).orders.length >= 21,
  );

  const mine = await service.getCustomerOrder(customerId, first.id);
  check('customer can read their own order', mine.id === first.id);
  check(
    'another customer cannot read it',
    (await errorCode(service.getCustomerOrder(randomUUID(), first.id))) === 'ORDER_NOT_FOUND',
  );
  const detail = await service.getStaffOrder(first.id);
  check('staff detail includes the customer', detail.customer?.phone === PHONE);
}

try {
  await main();
} catch (err) {
  failed += 1;
  say(`ERROR ${err.message}`);
} finally {
  if (pool) {
    const clean = await cleanup();
    if (!clean) {
      failed += 1;
      say('WARNING: test rows may be left in dev. Run the cleanup SQL by hand.');
    }
  }
  await closeDb().catch(() => {});
}

say(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
