import { describe, it, expect } from 'vitest';
import request from 'supertest';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { createCustomerOrdersRoutes } from '../src/modules/orders/orders.customer.routes.js';
import { errorHandler } from '../src/middleware/error.js';

const A = '44444444-4444-4444-8444-444444444444';
const B = '66666666-6666-4666-8666-666666666666';
const ORDER_ID = '77777777-7777-4777-8777-777777777777';

function buildApp(orderRateLimit) {
  const service = { getCustomerOrder: async (_customerId, id) => ({ id }) };
  const guard = (req, res, next) => {
    const id = req.get('x-customer');
    if (!id) {
      return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Sign in' } });
    }
    req.auth = { userId: id, role: 'customer' };
    return next();
  };
  const app = express();
  app.use(pinoHttp({ level: 'silent' }));
  app.use(express.json());
  app.use(
    '/orders',
    createCustomerOrdersRoutes({ service, guards: { customer: [guard] }, orderRateLimit }),
  );
  app.use(errorHandler);
  return app;
}

const place = (app, customer) => request(app).post('/orders').set('x-customer', customer).send({});

describe('order creation rate limit', () => {
  it('blocks the 11th attempt from the same customer', async () => {
    const app = buildApp();
    for (let i = 0; i < 10; i += 1) {
      const res = await place(app, A);
      expect(res.status).toBe(400);
    }
    const blocked = await place(app, A);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('does not affect another customer on the same IP', async () => {
    const app = buildApp();
    for (let i = 0; i < 11; i += 1) await place(app, A);
    const other = await place(app, B);
    expect(other.status).toBe(400);
  });

  it('does not limit reading orders', async () => {
    const app = buildApp({ limit: 1 });
    await place(app, A);
    expect((await place(app, A)).status).toBe(429);
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).get(`/orders/${ORDER_ID}`).set('x-customer', A);
      expect(res.status).toBe(200);
    }
  });

  it('can be configured', async () => {
    const app = buildApp({ limit: 2 });
    expect((await place(app, A)).status).toBe(400);
    expect((await place(app, A)).status).toBe(400);
    expect((await place(app, A)).status).toBe(429);
  });

  it('does not run before sign-in', async () => {
    const app = buildApp({ limit: 1 });
    const res = await request(app).post('/orders').send({});
    expect(res.status).toBe(401);
  });
});
