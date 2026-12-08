import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';

// Loads backend/.env first, then imports code that reads it.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { pool, closeDb } = await import('../src/config/db.js');
const { createPgOrderStore } = await import('../src/modules/orders/orders.store.js');
const { createPgSettingsStore } = await import('../src/modules/settings/settings.store.js');
const { createMenuStore } = await import('../src/modules/menu/menu.store.js');
const { createOrderEngine } = await import('../src/modules/orders/orders.engine.js');
const { createOrdersService } = await import('../src/modules/orders/orders.service.js');
const { ACTOR } = await import('../src/modules/orders/orderStateMachine.js');

const PHONE = '+919000000096';
const now = () => new Date('2001-02-03T06:00:00.000Z');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let passed = 0;
let failed = 0;
function check(name, ok, extra = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name} ${extra}`);
  }
}

async function codeOf(fn) {
  try {
    await fn();
    return null;
  } catch (err) {
    return err?.code ?? String(err?.message);
  }
}

async function cleanup() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await pool.query(
        'delete from orders where customer_id in (select customer_id from customers where phone = $1)',
        [PHONE],
      );
      await pool.query('delete from customers where phone = $1', [PHONE]);
      return;
    } catch {
      await sleep(500);
    }
  }
  console.log('WARN  cleanup did not finish; delete the customer with phone', PHONE, 'by hand');
}

async function main() {
  const store = createPgOrderStore(pool);
  const settingsStore = createPgSettingsStore(pool);
  const menuStore = createMenuStore(pool);
  const engine = createOrderEngine({ store, menuStore, settingsStore, now });
  const service = createOrdersService({ engine, store, settingsStore, now });

  await cleanup();
  const created = await pool.query(
    `insert into customers (name, phone, password_hash)
     values ('Verify 2C2', $1, 'x') returning customer_id`,
    [PHONE],
  );
  const customerId = created.rows[0].customer_id;
  const otherId = randomUUID();
  const staffId = randomUUID();

  const items = await menuStore.listItems({ availableOnly: true });
  const candidates = [];
  for (const item of items) {
    const variants = await menuStore.listVariants({ itemId: item.id });
    if (variants.length === 0) candidates.push(item);
  }

  async function place(tag) {
    const key = `v2c2-${tag}-${Date.now()}`;
    for (const item of candidates) {
      try {
        const { order } = await engine.placeOrder({
          customerId,
          idempotencyKey: key,
          items: [{ itemId: item.id, quantity: 1 }],
        });
        return order;
      } catch (err) {
        if (err?.code !== 'ITEM_UNAVAILABLE') throw err;
      }
    }
    throw new Error('No orderable menu item found (is the cafe accepting orders?)');
  }

  async function complete(orderId) {
    let last;
    for (const to of ['accepted', 'preparing', 'ready', 'completed']) {
      last = await engine.changeStatus({
        orderId,
        to,
        actor: { type: ACTOR.ADMIN, id: staffId },
        reason: null,
      });
    }
    return last;
  }

  const a = await place('a');
  check('order is placed', a.status === 'placed');
  check('no feedback yet', (await store.getFeedback(a.id)) === null);

  const h1 = await store.getHistory(a.id);
  check(
    'history starts with placed',
    h1.length === 1 && h1[0].from === null && h1[0].to === 'placed',
  );

  const done = await complete(a.id);
  check('order walks to completed', done.status === 'completed');

  const h5 = await store.getHistory(a.id);
  check(
    'history has 5 rows in order',
    h5.map((h) => h.to).join(',') === 'placed,accepted,preparing,ready,completed',
    JSON.stringify(h5.map((h) => h.to)),
  );
  check(
    'history actors are right',
    h5[0].actorType === 'customer' &&
      h5.slice(1).every((h) => h.actorType === 'admin' && h.actorId === staffId) &&
      h5.every((h) => typeof h.at === 'string'),
  );

  const fb = await service.submitFeedback(customerId, a.id, {
    rating: 4,
    category: 'food',
    comment: 'Verified',
  });
  check(
    'feedback is saved',
    fb.rating === 4 && fb.category === 'food' && fb.comment === 'Verified' && fb.orderId === a.id,
    JSON.stringify(fb),
  );
  const back = await service.getCustomerFeedback(customerId, a.id);
  check('feedback reads back', back?.id === fb.id);

  check(
    'second feedback is refused',
    (await codeOf(() =>
      service.submitFeedback(customerId, a.id, { rating: 1, category: 'other', comment: null }),
    )) === 'FEEDBACK_EXISTS',
  );

  const b = await place('b');
  await complete(b.id);
  check(
    'feedback from the wrong customer is refused by the database',
    (await codeOf(() =>
      store.createFeedback({
        orderId: b.id,
        customerId: otherId,
        rating: 5,
        category: 'other',
        comment: null,
      }),
    )) === '23503',
  );
  const fbB = await service.submitFeedback(customerId, b.id, {
    rating: 5,
    category: 'service',
    comment: null,
  });
  check('feedback with no comment is saved', fbB.comment === null && fbB.rating === 5);

  const detail = await service.getStaffOrder(a.id);
  check(
    'staff detail has history and feedback',
    detail.history.length === 5 &&
      detail.feedback?.id === fb.id &&
      detail.customer?.id === customerId,
  );

  check(
    'another customer cannot rate it',
    (await codeOf(() =>
      service.submitFeedback(otherId, a.id, { rating: 1, category: 'other', comment: null }),
    )) === 'ORDER_NOT_FOUND',
  );

  const c = await place('c');
  check(
    'a placed order cannot be rated',
    (await codeOf(() =>
      service.submitFeedback(customerId, c.id, { rating: 5, category: 'food', comment: null }),
    )) === 'FEEDBACK_NOT_ALLOWED',
  );

  const { invoice } = await service.getInvoice(customerId, a.id);
  check(
    'invoice has cafe, line and totals',
    typeof invoice.cafe.name === 'string' &&
      invoice.cafe.name.length > 0 &&
      invoice.items.length === 1 &&
      invoice.totals.grandTotal === a.grandTotal &&
      invoice.bill.billNo === a.billNo,
    JSON.stringify(invoice.totals),
  );

  await service.cancelOrder(customerId, c.id, null);
  check(
    'a cancelled order has no invoice',
    (await codeOf(() => service.getInvoice(customerId, c.id))) === 'INVOICE_NOT_AVAILABLE',
  );
  check(
    'another customer cannot read the invoice',
    (await codeOf(() => service.getInvoice(otherId, a.id))) === 'ORDER_NOT_FOUND',
  );
}

try {
  await main();
} catch (err) {
  failed += 1;
  console.log('FAIL  script crashed:', err?.code ?? '', err?.message ?? err);
} finally {
  await cleanup();
  await closeDb();
}

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
