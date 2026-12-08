import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { notFound, errorHandler } from '../src/middleware/error.js';
import { signAccessToken } from '../src/modules/auth/tokens.js';
import { createOrdersModule } from '../src/modules/orders/orders.module.js';
import { createMemoryAuthStore } from './helpers/memoryAuthStore.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';

const ownerId = randomUUID();
const staffUserId = randomUUID();
const inactiveId = randomUUID();
const customerId = randomUUID();

const admin = (id, role, isActive = true) => ({
  user_id: id,
  name: `User ${role}`,
  email: `${id}@example.com`,
  password_hash: 'x',
  role,
  is_active: isActive,
  last_login_at: null,
});

const bearer = (userId, role) => `Bearer ${signAccessToken({ userId, role }).token}`;
const codeOf = (res) => res.body?.error?.code;

const CAFE = {
  name: 'Test Cafe',
  phone: null,
  email: null,
  address: null,
  city: null,
  state: null,
  gstin: null,
  defaultGstPercent: 5,
  pricesIncludeGst: false,
  avgPrepSlotMinutes: 4,
  acceptingOrders: true,
  businessHours: {},
  logoUrl: null,
  theme: null,
  billPrefix: 'TC-',
};

async function setup() {
  const authStore = createMemoryAuthStore({
    users: [
      admin(ownerId, 'owner'),
      admin(staffUserId, 'staff'),
      admin(inactiveId, 'staff', false),
    ],
    customers: [
      {
        customer_id: customerId,
        name: 'Cust',
        phone: '+919000000001',
        email: null,
        password_hash: 'x',
        is_active: true,
      },
    ],
  });
  const menuStore = createMemoryMenuStore();
  const settingsStore = createMemorySettingsStore(CAFE);
  const orderStore = createMemoryOrderStore();

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createOrdersModule({
      authStore,
      orderStore,
      menuStore,
      settingsStore,
      isCustomerActive: async (id) => id === customerId,
    }),
  );
  app.use(notFound);
  app.use(errorHandler);

  const category = await menuStore.createCategory({ groupName: 'Beverages', name: 'Hot Coffee' });
  const item = await menuStore.createItem({
    categoryId: category.id,
    name: 'Americano',
    price: 145,
    gstPercent: 5,
    prepTimeMinutes: 6,
    isVeg: true,
    isAvailable: true,
  });
  return { app, item };
}

describe('staff order routes at /api/admin/orders', () => {
  it('rejects a request with no token', async () => {
    const { app } = await setup();
    const res = await request(app).get('/api/admin/orders');
    expect(res.status).toBe(401);
  });

  it('rejects a customer token', async () => {
    const { app } = await setup();
    const res = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', bearer(customerId, 'customer'));
    expect(res.status).toBe(403);
  });

  it('rejects a staff account that was deactivated, even with a valid token', async () => {
    const { app } = await setup();
    const res = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', bearer(inactiveId, 'staff'));
    expect(res.status).toBe(401);
  });

  it('lets staff and the owner list orders', async () => {
    const { app } = await setup();
    for (const [id, role] of [
      [staffUserId, 'staff'],
      [ownerId, 'owner'],
    ]) {
      const res = await request(app)
        .get('/api/admin/orders')
        .set('Authorization', bearer(id, role));
      expect(res.status).toBe(200);
      expect(res.body.orders).toEqual([]);
      expect(typeof res.body.businessDate).toBe('string');
    }
  });

  it('rejects a staff token on the customer order routes', async () => {
    const { app } = await setup();
    const res = await request(app)
      .get('/api/orders')
      .set('Authorization', bearer(staffUserId, 'staff'));
    expect(res.status).toBe(403);
  });

  it('runs an order from the customer to staff and back', async () => {
    const { app, item } = await setup();
    const customerAuth = bearer(customerId, 'customer');
    const staffAuth = bearer(staffUserId, 'staff');

    const placed = await request(app)
      .post('/api/orders')
      .set('Authorization', customerAuth)
      .send({ idempotencyKey: 'wiring-key-0001', items: [{ itemId: item.id, quantity: 2 }] });
    expect(placed.status).toBe(201);
    const orderId = placed.body.order.id;

    const list = await request(app).get('/api/admin/orders').set('Authorization', staffAuth);
    expect(list.body.orders.map((o) => o.id)).toContain(orderId);

    const accepted = await request(app)
      .post(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', staffAuth)
      .send({ status: 'accepted' });
    expect(accepted.status).toBe(200);

    const seen = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', customerAuth);
    expect(seen.body.order.status).toBe('accepted');

    const cancel = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', customerAuth)
      .send({});
    expect(cancel.status).toBe(409);
    expect(codeOf(cancel)).toBe('CANCEL_NOT_ALLOWED');

    const detail = await request(app)
      .get(`/api/admin/orders/${orderId}`)
      .set('Authorization', staffAuth);
    expect(detail.body.order.history.map((h) => h.to)).toEqual(['placed', 'accepted']);
    expect(detail.body.order.history[1].actorId).toBe(staffUserId);
  });
});
