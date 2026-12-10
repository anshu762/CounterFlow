import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { bearer, makeAuthStore, ownerId, staffId } from './helpers/feedbackFixtures.js';

const RANGE = { from: '2026-01-05', to: '2026-01-07' };

const header = (userId, role) => {
  const value = bearer(userId, role);
  return value.startsWith('Bearer ') ? value : `Bearer ${value}`;
};

function makeStore() {
  const calls = [];
  return {
    calls,
    async dailyRows() {
      return [];
    },
    async hourlyRows() {
      return [];
    },
    async itemRows() {
      return [];
    },
    async feedbackRows() {
      return [];
    },
    async status() {
      return { firstDate: null, lastDate: null, days: 0, lastComputedAt: null };
    },
    async earliestSourceDate() {
      return null;
    },
    async recompute(range) {
      calls.push(range);
      return { ok: true, counts: { daily: 3, hourly: 0, items: 0, feedback: 0 } };
    },
  };
}

function makeApp() {
  const store = makeStore();
  const app = createApp({ authStore: makeAuthStore(), analyticsStore: store });
  return { app, store };
}

describe('analytics is mounted in createApp', () => {
  it('refuses anonymous requests', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/admin/analytics/report').query(RANGE);
    expect(res.status).toBe(401);
  });

  it('lets staff read the report, and never caches it', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .get('/api/admin/analytics/report')
      .query(RANGE)
      .set('Authorization', header(staffId, 'staff'));
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.report.range).toMatchObject({ ...RANGE, days: 3, group: 'day' });
    expect(res.body.report.totals.revenue).toBe(0);
    expect(res.body.report.coverage.missingDays).toBe(3);
  });

  it('answers the status route for staff', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .get('/api/admin/analytics/status')
      .set('Authorization', header(staffId, 'staff'));
    expect(res.status).toBe(200);
    expect(res.body.status.days).toBe(0);
    expect(res.body.status.lastRun).toBeNull();
  });

  it('keeps recompute for the owner', async () => {
    const { app, store } = makeApp();
    const asStaff = await request(app)
      .post('/api/admin/analytics/recompute')
      .set('Authorization', header(staffId, 'staff'))
      .send(RANGE);
    expect(asStaff.status).toBe(403);
    expect(store.calls).toHaveLength(0);

    const asOwner = await request(app)
      .post('/api/admin/analytics/recompute')
      .set('Authorization', header(ownerId, 'owner'))
      .send(RANGE);
    expect(asOwner.status).toBe(200);
    expect(asOwner.body.recompute.status).toBe('done');
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]).toMatchObject(RANGE);
  });

  it('shares one service between the routes and the scheduled jobs', async () => {
    const { app } = makeApp();
    const service = app.locals.analyticsService;
    expect(typeof service.nightly).toBe('function');
    expect(typeof service.catchUp).toBe('function');

    await request(app)
      .post('/api/admin/analytics/recompute')
      .set('Authorization', header(ownerId, 'owner'))
      .send(RANGE);
    const status = await service.status();
    expect(status.lastRun).toMatchObject({ kind: 'manual', ok: true, ...RANGE });
  });
});
