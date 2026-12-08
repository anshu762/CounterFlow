import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/utils/errors.js';
import { createRequireActiveCustomer } from '../src/modules/orders/orders.guards.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';

function buildApp() {
  return createApp({
    orderStore: createMemoryOrderStore(),
    menuStore: createMemoryMenuStore(),
    settingsStore: createMemorySettingsStore(),
    isCustomerActive: async () => true,
  });
}

describe('order routes are mounted behind real auth', () => {
  const id = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';

  it('refuses requests with no token', async () => {
    const app = buildApp();
    expect((await request(app).get('/api/orders')).status).toBe(401);
    expect((await request(app).post('/api/orders').send({})).status).toBe(401);
    expect((await request(app).get(`/api/orders/${id}`)).status).toBe(401);
    expect((await request(app).post(`/api/orders/${id}/cancel`)).status).toBe(401);
  });

  it('refuses a made-up token', async () => {
    const res = await request(buildApp()).get('/api/orders').set('Authorization', 'Bearer junk');
    expect(res.status).toBe(401);
  });

  it('did not disturb the public menu', async () => {
    const res = await request(buildApp()).get('/api/menu');
    expect(res.status).toBe(200);
  });
});

describe('createRequireActiveCustomer', () => {
  const run = async (isActive) => {
    const next = vi.fn();
    await createRequireActiveCustomer(isActive)({ auth: { userId: 'c1' } }, {}, next);
    return next;
  };

  it('lets an active customer through', async () => {
    const next = await run(async () => true);
    expect(next).toHaveBeenCalledWith();
  });

  it('blocks a disabled or missing customer with 403', async () => {
    for (const result of [false, undefined]) {
      const next = await run(async () => result);
      const err = next.mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.status).toBe(403);
      expect(err.code).toBe('ACCOUNT_INACTIVE');
    }
  });

  it('passes a lookup failure on instead of letting the request through', async () => {
    const next = await run(async () => {
      throw new Error('db down');
    });
    expect(next.mock.calls[0][0].message).toBe('db down');
  });
});
