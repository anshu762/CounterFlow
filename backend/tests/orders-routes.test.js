import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { randomUUID } from 'node:crypto';
import { AppError } from '../src/utils/errors.js';
import { notFound, errorHandler } from '../src/middleware/error.js';
import { createOrderEngine } from '../src/modules/orders/orders.engine.js';
import { createOrdersService } from '../src/modules/orders/orders.service.js';
import { createCustomerOrdersRoutes } from '../src/modules/orders/orders.customer.routes.js';
import { createStaffOrdersRoutes } from '../src/modules/orders/orders.staff.routes.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';

const alice = randomUUID();
const bob = randomUUID();
const staffId = randomUUID();

// The real guards are tested elsewhere. These only read a header, so the routes are tested alone.
const headerGuard = (header, role) => (req, _res, next) => {
  const id = req.get(header);
  if (!id) return next(new AppError('Please sign in to continue', 401, 'AUTH_REQUIRED'));
  req.auth = { userId: id, role };
  return next();
};

const codeOf = (res) => res.body?.error?.code ?? res.body?.code;

let keyCounter = 0;
const newKey = () => `route-key-${++keyCounter}-abcdefgh`;

async function setup(settings) {
  const menuStore = createMemoryMenuStore();
  const settingsStore = createMemorySettingsStore(settings);
  const store = createMemoryOrderStore();
  const clock = { current: new Date('2025-03-10T08:00:00.000Z') };
  const now = () => clock.current;
  const engine = createOrderEngine({ store, menuStore, settingsStore, now });
  const service = createOrdersService({ engine, store, now });

  const app = express();
  app.use(pinoHttp({ logger: pino({ level: 'silent' }) }));
  app.use(express.json());
  app.use(
    '/api/orders',
    createCustomerOrdersRoutes({
      service,
      guards: { customer: [headerGuard('x-customer', 'customer')] },
    }),
  );
  app.use(
    '/api/admin/orders',
    createStaffOrdersRoutes({ service, guards: { staff: [headerGuard('x-staff', 'staff')] } }),
  );
  app.use(notFound);
  app.use(errorHandler);

  const category = await menuStore.createCategory({ groupName: 'Beverages', name: 'Hot Coffee' });
  const americano = await menuStore.createItem({
    categoryId: category.id,
    name: 'Americano',
    price: 145,
    gstPercent: 5,
    prepTimeMinutes: 6,
    isVeg: true,
    isAvailable: true,
  });
  const pizza = await menuStore.createItem({
    categoryId: category.id,
    name: 'Margherita',
    price: 295,
    gstPercent: 5,
    prepTimeMinutes: 20,
    isVeg: true,
    isAvailable: true,
  });
  await menuStore.createVariant(pizza.id, { label: 'Large', price: 495 });

  const s = { app, store, clock, menuStore, settingsStore, americano, pizza };
  s.coffee = (quantity = 1) => [{ itemId: americano.id, quantity }];
  s.place = (who, items = s.coffee(), idempotencyKey = newKey()) =>
    request(app).post('/api/orders').set('x-customer', who).send({ idempotencyKey, items });
  s.placeId = async (who) => (await s.place(who)).body.order.id;
  s.staff = (method, path) =>
    request(app)[method](`/api/admin/orders${path}`).set('x-staff', staffId);
  s.mine = (method, path, who = alice) =>
    request(app)[method](`/api/orders${path}`).set('x-customer', who);
  return s;
}

describe('POST /api/orders', () => {
  it('needs a signed-in customer', async () => {
    const s = await setup();
    const res = await request(s.app).post('/api/orders').send({});
    expect(res.status).toBe(401);
  });

  it('creates an order for the signed-in customer', async () => {
    const s = await setup();
    const res = await s.place(alice);
    expect(res.status).toBe(201);
    expect(res.body.replayed).toBe(false);
    expect(res.body.order).toMatchObject({
      status: 'placed',
      customerId: alice,
      tokenNo: 1,
      billNo: 1,
      grandTotal: 152.25,
      etaMinutes: 6,
    });
    expect(res.body.order.items).toHaveLength(1);
  });

  it('does not let a customer order as someone else or set a price', async () => {
    const s = await setup();
    const asOther = await request(s.app)
      .post('/api/orders')
      .set('x-customer', alice)
      .send({ customerId: bob, idempotencyKey: newKey(), items: s.coffee() });
    expect(asOther.status).toBe(400);
    const withPrice = await s.place(alice, [{ itemId: s.americano.id, quantity: 1, price: 1 }]);
    expect(withPrice.status).toBe(400);
    expect(s.store.all()).toHaveLength(0);
  });

  it('rejects an empty or invalid body', async () => {
    const s = await setup();
    const empty = await request(s.app).post('/api/orders').set('x-customer', alice).send({});
    expect(empty.status).toBe(400);
    const zero = await s.place(alice, [{ itemId: s.americano.id, quantity: 0 }]);
    expect(zero.status).toBe(400);
  });

  it('returns the same order with 200 when the key is repeated', async () => {
    const s = await setup();
    const key = newKey();
    const first = await s.place(alice, s.coffee(), key);
    const second = await s.place(alice, s.coffee(), key);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.replayed).toBe(true);
    expect(second.body.order.id).toBe(first.body.order.id);
    expect(s.store.all()).toHaveLength(1);
  });

  it('refuses when the cafe is closed', async () => {
    const s = await setup({ acceptingOrders: false });
    const res = await s.place(alice);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CAFE_CLOSED');
  });

  it('refuses an unavailable item and asks for a size', async () => {
    const s = await setup();
    const needSize = await s.place(alice, [{ itemId: s.pizza.id, quantity: 1 }]);
    expect(needSize.status).toBe(400);
    expect(codeOf(needSize)).toBe('VARIANT_REQUIRED');
    await s.menuStore.updateItem(s.americano.id, { isAvailable: false });
    const gone = await s.place(alice);
    expect(gone.status).toBe(409);
    expect(codeOf(gone)).toBe('ITEM_UNAVAILABLE');
  });
});

describe('reading orders', () => {
  it('returns your own order and never caches it', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const res = await s.mine('get', `/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.order.id).toBe(id);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it("hides another customer's order and unknown orders", async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const other = await s.mine('get', `/${id}`, bob);
    expect(other.status).toBe(404);
    expect(codeOf(other)).toBe('ORDER_NOT_FOUND');
    expect((await s.mine('get', `/${randomUUID()}`)).status).toBe(404);
    expect((await s.mine('get', '/not-a-uuid')).status).toBe(400);
  });

  it('needs sign-in for every route', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    expect((await request(s.app).get('/api/orders')).status).toBe(401);
    expect((await request(s.app).get(`/api/orders/${id}`)).status).toBe(401);
    expect((await request(s.app).post(`/api/orders/${id}/cancel`)).status).toBe(401);
  });

  it('lists only your orders, newest first, with paging', async () => {
    const s = await setup();
    for (let i = 0; i < 5; i += 1) {
      await s.place(alice);
      await s.place(bob);
    }
    const page1 = await s.mine('get', '?limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body).toMatchObject({ limit: 2, offset: 0, hasMore: true });
    expect(page1.body.orders).toHaveLength(2);
    expect(page1.body.orders.every((o) => o.customerId === alice)).toBe(true);
    expect(page1.body.orders[0].billNo).toBeGreaterThan(page1.body.orders[1].billNo);

    const last = await s.mine('get', '?limit=2&offset=4');
    expect(last.body.orders).toHaveLength(1);
    expect(last.body.hasMore).toBe(false);

    const none = await s.mine('get', '', randomUUID());
    expect(none.body.orders).toEqual([]);
  });

  it('rejects a bad page size', async () => {
    const s = await setup();
    expect((await s.mine('get', '?limit=0')).status).toBe(400);
    expect((await s.mine('get', '?limit=101')).status).toBe(400);
    expect((await s.mine('get', '?offset=-1')).status).toBe(400);
  });
});

describe('POST /api/orders/:id/cancel', () => {
  it('lets a customer cancel their own placed order, with no body', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const res = await s.mine('post', `/${id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({ status: 'cancelled', cancelledBy: 'customer' });
  });

  it('keeps an optional reason', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const res = await s.mine('post', `/${id}/cancel`).send({ reason: ' Changed my mind ' });
    expect(res.body.order.cancelReason).toBe('Changed my mind');
  });

  it('refuses after the cafe accepted the order', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    await s.staff('post', `/${id}/status`).send({ status: 'accepted' });
    const res = await s.mine('post', `/${id}/cancel`);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CANCEL_NOT_ALLOWED');
  });

  it("hides another customer's order and rejects a too-long reason", async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    expect((await s.mine('post', `/${id}/cancel`, bob)).status).toBe(404);
    const long = await s.mine('post', `/${id}/cancel`).send({ reason: 'x'.repeat(201) });
    expect(long.status).toBe(400);
  });

  it('shows the customer why staff cancelled', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    await s.staff('post', `/${id}/status`).send({ status: 'cancelled', reason: 'Out of milk' });
    const res = await s.mine('get', `/${id}`);
    expect(res.body.order).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'admin',
      cancelReason: 'Out of milk',
    });
  });
});

describe('staff: list and detail', () => {
  it('needs sign-in', async () => {
    const s = await setup();
    expect((await request(s.app).get('/api/admin/orders')).status).toBe(401);
  });

  it("lists today's orders with the customer's name and phone", async () => {
    const s = await setup();
    s.store.setCustomer(alice, { name: 'Alice', phone: '+919000000001' });
    await s.place(alice);
    const res = await s.staff('get', '');
    expect(res.status).toBe(200);
    expect(res.body.businessDate).toBe('2025-03-10');
    expect(res.body.orders).toHaveLength(1);
    expect(res.body.orders[0].customer).toEqual({
      id: alice,
      name: 'Alice',
      phone: '+919000000001',
    });
  });

  it('filters by date', async () => {
    const s = await setup();
    await s.place(alice);
    s.clock.current = new Date('2025-03-11T08:00:00.000Z');
    await s.place(alice);
    const today = await s.staff('get', '');
    expect(today.body.orders).toHaveLength(1);
    expect(today.body.orders[0].businessDate).toBe('2025-03-11');
    const old = await s.staff('get', '?date=2025-03-10');
    expect(old.body.orders).toHaveLength(1);
    expect(old.body.orders[0].businessDate).toBe('2025-03-10');
    const all = await s.staff('get', '?date=all');
    expect(all.body.orders).toHaveLength(2);
    expect(all.body.businessDate).toBeNull();
  });

  it('filters by status and sorts', async () => {
    const s = await setup();
    const first = await s.placeId(alice);
    await s.place(bob);
    await s.staff('post', `/${first}/status`).send({ status: 'accepted' });

    const accepted = await s.staff('get', '?status=accepted');
    expect(accepted.body.orders.map((o) => o.id)).toEqual([first]);
    const both = await s.staff('get', '?status=placed,accepted&sort=oldest');
    expect(both.body.orders).toHaveLength(2);
    expect(both.body.orders[0].billNo).toBeLessThan(both.body.orders[1].billNo);
    const newest = await s.staff('get', '?sort=newest');
    expect(newest.body.orders[0].billNo).toBeGreaterThan(newest.body.orders[1].billNo);
  });

  it('rejects a bad status, date or sort', async () => {
    const s = await setup();
    expect((await s.staff('get', '?status=banana')).status).toBe(400);
    expect((await s.staff('get', '?status=placed,banana')).status).toBe(400);
    expect((await s.staff('get', '?date=2025-02-31')).status).toBe(400);
    expect((await s.staff('get', '?date=yesterday')).status).toBe(400);
    expect((await s.staff('get', '?sort=random')).status).toBe(400);
  });

  it('returns one order with its customer, or 404', async () => {
    const s = await setup();
    s.store.setCustomer(alice, { name: 'Alice', phone: '+919000000001' });
    const id = await s.placeId(alice);
    const res = await s.staff('get', `/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.order.customer.name).toBe('Alice');
    expect((await s.staff('get', `/${randomUUID()}`)).status).toBe(404);
    expect((await s.staff('get', '/nope')).status).toBe(400);
  });
});

describe('staff: change status and mark paid', () => {
  it('walks an order through the workflow', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    for (const status of ['accepted', 'preparing', 'ready', 'completed']) {
      const res = await s.staff('post', `/${id}/status`).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe(status);
    }
  });

  it('refuses a skipped step', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const res = await s.staff('post', `/${id}/status`).send({ status: 'ready' });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVALID_TRANSITION');
  });

  it('needs a reason to cancel', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const none = await s.staff('post', `/${id}/status`).send({ status: 'cancelled' });
    expect(none.status).toBe(400);
    expect(codeOf(none)).toBe('REASON_REQUIRED');
    const blank = await s
      .staff('post', `/${id}/status`)
      .send({ status: 'cancelled', reason: '  ' });
    expect(blank.status).toBe(400);
    const ok = await s
      .staff('post', `/${id}/status`)
      .send({ status: 'cancelled', reason: ' Closing early ' });
    expect(ok.status).toBe(200);
    expect(ok.body.order).toMatchObject({ cancelReason: 'Closing early', cancelledBy: 'admin' });
  });

  it('rejects a bad body and unknown orders', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    expect((await s.staff('post', `/${id}/status`).send({ status: 'banana' })).status).toBe(400);
    expect((await s.staff('post', `/${id}/status`).send({})).status).toBe(400);
    expect(
      (await s.staff('post', `/${id}/status`).send({ status: 'accepted', extra: 1 })).status,
    ).toBe(400);
    expect(
      (await s.staff('post', `/${randomUUID()}/status`).send({ status: 'accepted' })).status,
    ).toBe(404);
    expect((await s.staff('post', '/nope/status').send({ status: 'accepted' })).status).toBe(400);
  });

  it('marks an order paid once and keeps the first time', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    const first = await s.staff('post', `/${id}/pay`);
    expect(first.status).toBe(200);
    expect(first.body.order.paymentStatus).toBe('paid');
    s.clock.current = new Date('2025-03-10T09:00:00.000Z');
    const again = await s.staff('post', `/${id}/pay`);
    expect(again.body.order.paidAt).toBe(first.body.order.paidAt);
  });

  it('refuses to mark a cancelled or unknown order paid', async () => {
    const s = await setup();
    const id = await s.placeId(alice);
    await s.mine('post', `/${id}/cancel`);
    const cancelled = await s.staff('post', `/${id}/pay`);
    expect(cancelled.status).toBe(409);
    expect(codeOf(cancelled)).toBe('ORDER_CANCELLED');
    expect((await s.staff('post', `/${randomUUID()}/pay`)).status).toBe(404);
  });
});
