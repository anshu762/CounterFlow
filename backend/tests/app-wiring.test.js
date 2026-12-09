import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';
import { createMemoryFeedbackStore } from './helpers/memoryFeedbackStore.js';
import {
  CAFE,
  FEEDBACK_ROWS,
  bearer,
  customerId,
  inactiveId,
  makeAuthStore,
  ownerId,
  staffId,
} from './helpers/feedbackFixtures.js';

// Goes through the real createApp, so a module mounted without its auth store is caught here.
const makeApp = () =>
  createApp({
    authStore: makeAuthStore(),
    menuStore: createMemoryMenuStore(),
    settingsStore: createMemorySettingsStore(CAFE),
    orderStore: createMemoryOrderStore(),
    feedbackStore: createMemoryFeedbackStore(FEEDBACK_ROWS),
    isCustomerActive: async (id) => id === customerId,
  });

const as = (app, path, auth) => request(app).get(path).set('Authorization', auth);

describe('createApp wiring for staff routes', () => {
  it('lets staff list orders (was a TypeError when the orders module had no auth store)', async () => {
    const res = await as(makeApp(), '/api/admin/orders', bearer(staffId, 'staff'));
    expect(res.status).toBe(200);
    expect(res.body.orders).toEqual([]);
  });

  it('lets the owner list orders', async () => {
    const res = await as(makeApp(), '/api/admin/orders', bearer(ownerId, 'owner'));
    expect(res.status).toBe(200);
  });

  it('refuses anonymous requests on orders and feedback', async () => {
    const app = makeApp();
    expect((await request(app).get('/api/admin/orders')).status).toBe(401);
    expect((await request(app).get('/api/admin/feedback')).status).toBe(401);
  });

  it('refuses a customer token on staff routes', async () => {
    const app = makeApp();
    const auth = bearer(customerId, 'customer');
    expect((await as(app, '/api/admin/orders', auth)).status).toBe(403);
    expect((await as(app, '/api/admin/feedback', auth)).status).toBe(403);
  });

  it('serves feedback and its summary to staff', async () => {
    const app = makeApp();
    const auth = bearer(staffId, 'staff');
    const list = await as(app, '/api/admin/feedback', auth);
    expect(list.status).toBe(200);
    expect(list.body.feedback).toHaveLength(5);
    const summary = await as(app, '/api/admin/feedback/summary', auth);
    expect(summary.status).toBe(200);
    expect(summary.body.total).toBe(5);
  });

  it('refuses a deactivated staff account on orders', async () => {
    const res = await as(makeApp(), '/api/admin/orders', bearer(inactiveId, 'staff'));
    expect(res.status).toBe(401);
  });
});
