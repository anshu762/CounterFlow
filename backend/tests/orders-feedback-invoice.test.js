import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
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

// The real guards are tested in orders-admin-wiring.test.js. These only read a header.
const headerGuard = (header, role) => (req, _res, next) => {
  const id = req.get(header);
  if (!id) return next(new AppError('Please sign in to continue', 401, 'AUTH_REQUIRED'));
  req.auth = { userId: id, role };
  return next();
};

const codeOf = (res) => res.body?.error?.code;

const CAFE = {
  name: 'Test Cafe',
  phone: '+911234567890',
  email: null,
  address: '1 Main Road',
  city: 'Pune',
  state: 'MH',
  gstin: '27ABCDE1234F1Z5',
  defaultGstPercent: 5,
  pricesIncludeGst: false,
  avgPrepSlotMinutes: 4,
  acceptingOrders: true,
  businessHours: {},
  logoUrl: null,
  theme: null,
  billPrefix: 'TC-',
};

let keyCounter = 0;
const newKey = () => `fb-key-${++keyCounter}-abcdefgh`;

async function setup() {
  const menuStore = createMemoryMenuStore();
  const settingsStore = createMemorySettingsStore(CAFE);
  const store = createMemoryOrderStore();
  const now = () => new Date('2025-03-10T08:00:00.000Z');
  const engine = createOrderEngine({ store, menuStore, settingsStore, now });
  const service = createOrdersService({ engine, store, settingsStore, now });

  const app = express();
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

  async function place(customer = alice) {
    const res = await request(app)
      .post('/api/orders')
      .set('x-customer', customer)
      .send({ idempotencyKey: newKey(), items: [{ itemId: americano.id, quantity: 1 }] });
    expect(res.status).toBe(201);
    return res.body.order;
  }

  async function complete(orderId) {
    for (const status of ['accepted', 'preparing', 'ready', 'completed']) {
      const res = await request(app)
        .post(`/api/admin/orders/${orderId}/status`)
        .set('x-staff', staffId)
        .send({ status });
      expect(res.status).toBe(200);
    }
  }

  const rate = (orderId, customer, body) =>
    request(app).post(`/api/orders/${orderId}/feedback`).set('x-customer', customer).send(body);

  return { app, place, complete, rate };
}

const GOOD = { rating: 5, category: 'food', comment: 'Great coffee' };

describe('feedback', () => {
  it('refuses a rating while the order is not completed', async () => {
    const { place, rate } = await setup();
    const order = await place();
    const res = await rate(order.id, alice, GOOD);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('FEEDBACK_NOT_ALLOWED');
  });

  it('refuses a rating on a cancelled order', async () => {
    const { app, place, rate } = await setup();
    const order = await place();
    await request(app).post(`/api/orders/${order.id}/cancel`).set('x-customer', alice).send({});
    const res = await rate(order.id, alice, GOOD);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('FEEDBACK_NOT_ALLOWED');
  });

  it('saves a rating on a completed order and trims the comment', async () => {
    const { place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    const res = await rate(order.id, alice, { ...GOOD, comment: '  Great coffee  ' });
    expect(res.status).toBe(201);
    expect(res.body.feedback).toMatchObject({
      orderId: order.id,
      rating: 5,
      category: 'food',
      comment: 'Great coffee',
    });
  });

  it('stores a blank or missing comment as null', async () => {
    const { place, complete, rate } = await setup();
    const a = await place();
    const b = await place();
    await complete(a.id);
    await complete(b.id);
    const blank = await rate(a.id, alice, { rating: 3, category: 'service', comment: '   ' });
    const missing = await rate(b.id, alice, { rating: 4, category: 'billing' });
    expect(blank.status).toBe(201);
    expect(blank.body.feedback.comment).toBeNull();
    expect(missing.status).toBe(201);
    expect(missing.body.feedback.comment).toBeNull();
  });

  it('allows only one rating per order', async () => {
    const { place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    expect((await rate(order.id, alice, GOOD)).status).toBe(201);
    const again = await rate(order.id, alice, { ...GOOD, rating: 1 });
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('FEEDBACK_EXISTS');
  });

  it('does not let another customer rate or read the rating', async () => {
    const { app, place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    const post = await rate(order.id, bob, GOOD);
    expect(post.status).toBe(404);
    expect(codeOf(post)).toBe('ORDER_NOT_FOUND');
    await rate(order.id, alice, GOOD);
    const get = await request(app).get(`/api/orders/${order.id}/feedback`).set('x-customer', bob);
    expect(get.status).toBe(404);
    expect(codeOf(get)).toBe('ORDER_NOT_FOUND');
  });

  it('returns null before a rating and the rating after it', async () => {
    const { app, place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    const before = await request(app)
      .get(`/api/orders/${order.id}/feedback`)
      .set('x-customer', alice);
    expect(before.status).toBe(200);
    expect(before.body.feedback).toBeNull();
    await rate(order.id, alice, GOOD);
    const after = await request(app)
      .get(`/api/orders/${order.id}/feedback`)
      .set('x-customer', alice);
    expect(after.body.feedback.rating).toBe(5);
  });

  it.each([
    ['rating 0', { ...GOOD, rating: 0 }],
    ['rating 6', { ...GOOD, rating: 6 }],
    ['rating 3.5', { ...GOOD, rating: 3.5 }],
    ['rating as text', { ...GOOD, rating: '5' }],
    ['unknown category', { ...GOOD, category: 'parking' }],
    ['missing category', { rating: 5 }],
    ['comment over 300 characters', { ...GOOD, comment: 'x'.repeat(301) }],
    ['extra field', { ...GOOD, customerId: randomUUID() }],
  ])('rejects %s', async (_name, body) => {
    const { place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    const res = await rate(order.id, alice, body);
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('accepts a comment of exactly 300 characters', async () => {
    const { place, complete, rate } = await setup();
    const order = await place();
    await complete(order.id);
    const res = await rate(order.id, alice, { ...GOOD, comment: 'x'.repeat(300) });
    expect(res.status).toBe(201);
  });

  it('needs a signed-in customer', async () => {
    const { app, place } = await setup();
    const order = await place();
    const res = await request(app).post(`/api/orders/${order.id}/feedback`).send(GOOD);
    expect(res.status).toBe(401);
  });
});

describe('invoice', () => {
  it('returns cafe details, the line and matching totals for the owner of the order', async () => {
    const { app, place } = await setup();
    const order = await place();
    const res = await request(app).get(`/api/orders/${order.id}/invoice`).set('x-customer', alice);
    expect(res.status).toBe(200);
    const { invoice } = res.body;
    expect(invoice.cafe.name).toBe('Test Cafe');
    expect(invoice.cafe.gstin).toBe('27ABCDE1234F1Z5');
    expect(invoice.bill.billNumber).toBe(`TC-${order.billNo}`);
    expect(invoice.order.tokenNo).toBe(order.tokenNo);
    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0]).toMatchObject({ name: 'Americano', quantity: 1 });
    expect(invoice.totals.grandTotal).toBe(order.grandTotal);
    expect(invoice.gstSummary).toHaveLength(1);
    expect(invoice.gstSummary[0].totalGst).toBeCloseTo(order.gstTotal, 2);
  });

  it('does not show another customer an invoice', async () => {
    const { app, place } = await setup();
    const order = await place();
    const res = await request(app).get(`/api/orders/${order.id}/invoice`).set('x-customer', bob);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('ORDER_NOT_FOUND');
  });

  it('has no invoice for a cancelled order', async () => {
    const { app, place } = await setup();
    const order = await place();
    await request(app).post(`/api/orders/${order.id}/cancel`).set('x-customer', alice).send({});
    const res = await request(app).get(`/api/orders/${order.id}/invoice`).set('x-customer', alice);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVOICE_NOT_AVAILABLE');
  });

  it('needs a signed-in customer and a valid id', async () => {
    const { app, place } = await setup();
    const order = await place();
    expect((await request(app).get(`/api/orders/${order.id}/invoice`)).status).toBe(401);
    const bad = await request(app).get('/api/orders/not-a-uuid/invoice').set('x-customer', alice);
    expect(bad.status).toBe(400);
  });
});

describe('staff order detail', () => {
  it('includes the status history in order and the feedback', async () => {
    const { app, place, complete, rate } = await setup();
    const order = await place();
    const early = await request(app).get(`/api/admin/orders/${order.id}`).set('x-staff', staffId);
    expect(early.status).toBe(200);
    expect(early.body.order.feedback).toBeNull();
    expect(early.body.order.history).toHaveLength(1);

    await complete(order.id);
    await rate(order.id, alice, GOOD);
    const res = await request(app).get(`/api/admin/orders/${order.id}`).set('x-staff', staffId);
    const { history, feedback } = res.body.order;
    expect(history.map((h) => h.to)).toEqual([
      'placed',
      'accepted',
      'preparing',
      'ready',
      'completed',
    ]);
    expect(history[0]).toMatchObject({ from: null, actorType: 'customer', actorId: alice });
    expect(history[1]).toMatchObject({ from: 'placed', actorType: 'admin', actorId: staffId });
    expect(history.every((h) => typeof h.at === 'string')).toBe(true);
    expect(feedback).toMatchObject({ rating: 5, category: 'food' });
  });

  it('returns 404 for an order that does not exist', async () => {
    const { app } = await setup();
    const res = await request(app).get(`/api/admin/orders/${randomUUID()}`).set('x-staff', staffId);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('ORDER_NOT_FOUND');
  });
});
