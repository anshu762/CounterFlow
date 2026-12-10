import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler, notFound } from '../src/middleware/error.js';
import { createAnalytics } from '../src/modules/analytics/analytics.module.js';
import { NOW, RANGE, makeSource } from './helpers/analyticsFixtures.js';
import {
  bearer,
  customerId,
  inactiveId,
  makeAuthStore,
  ownerId,
  staffId,
} from './helpers/feedbackFixtures.js';
import { createMemoryAnalyticsStore } from './helpers/memoryAnalyticsStore.js';

// The real module with the real auth guards, on in-memory stores.
function setup() {
  const analyticsStore = createMemoryAnalyticsStore(makeSource());
  const { router, service } = createAnalytics({
    authStore: makeAuthStore(),
    analyticsStore,
    now: () => NOW,
  });
  const app = express();
  app.use(express.json());
  app.use('/api', router);
  app.use(notFound);
  app.use(errorHandler);
  return { app, service };
}
const asUser = (req, id, role) => req.set('Authorization', bearer(id, role));

describe('analytics permissions', () => {
  it('refuses anonymous requests', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/admin/analytics/report').query(RANGE)).status).toBe(401);
    expect((await request(app).get('/api/admin/analytics/status')).status).toBe(401);
    expect((await request(app).post('/api/admin/analytics/refresh')).status).toBe(401);
    expect((await request(app).post('/api/admin/analytics/recompute').send(RANGE)).status).toBe(
      401,
    );
  });

  it('refuses a customer token', async () => {
    const { app } = setup();
    const res = await asUser(
      request(app).get('/api/admin/analytics/report').query(RANGE),
      customerId,
      'customer',
    );
    expect(res.status).toBe(403);
  });

  it('refuses a deactivated staff account even with a valid token', async () => {
    const { app } = setup();
    const res = await asUser(
      request(app).get('/api/admin/analytics/report').query(RANGE),
      inactiveId,
      'staff',
    );
    expect(res.status).toBe(401);
  });

  it('lets staff read and refresh but not run the manual recompute', async () => {
    const { app } = setup();
    const read = await asUser(
      request(app).get('/api/admin/analytics/report').query(RANGE),
      staffId,
      'staff',
    );
    expect(read.status).toBe(200);
    const refresh = await asUser(
      request(app).post('/api/admin/analytics/refresh'),
      staffId,
      'staff',
    );
    expect(refresh.status).toBe(200);
    const recompute = await asUser(
      request(app).post('/api/admin/analytics/recompute').send(RANGE),
      staffId,
      'staff',
    );
    expect(recompute.status).toBe(403);
    expect(recompute.body.error.code).toBe('FORBIDDEN');
  });

  it('lets the owner recompute and then read the exact numbers', async () => {
    const { app } = setup();
    const recompute = await asUser(
      request(app).post('/api/admin/analytics/recompute').send(RANGE),
      ownerId,
      'owner',
    );
    expect(recompute.status).toBe(200);
    expect(recompute.body.recompute.status).toBe('done');
    const report = await asUser(
      request(app).get('/api/admin/analytics/report').query(RANGE),
      ownerId,
      'owner',
    );
    expect(report.status).toBe(200);
    expect(report.body.report.totals.revenue).toBe(710.75);
    expect(report.headers['cache-control']).toMatch(/no-store/);
    const status = await asUser(request(app).get('/api/admin/analytics/status'), ownerId, 'owner');
    expect(status.body.status).toMatchObject({ days: 3, firstDate: '2026-03-02' });
  });
});
