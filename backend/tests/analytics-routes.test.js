import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler, notFound } from '../src/middleware/error.js';
import { createAnalyticsRoutes } from '../src/modules/analytics/analytics.routes.js';

const pass = (_req, _res, next) => next();
const deny = (_req, res) => res.status(403).json({ denied: true });

function appWith(service, guards = { staff: [pass], owner: [pass] }) {
  const app = express();
  app.use(express.json());
  app.use('/analytics', createAnalyticsRoutes({ service, guards }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
const makeService = () => ({
  report: vi.fn().mockResolvedValue({ range: {} }),
  status: vi.fn().mockResolvedValue({ days: 0 }),
  refresh: vi.fn().mockResolvedValue({ status: 'done' }),
  recompute: vi.fn().mockResolvedValue({ status: 'done', days: 3 }),
});
const GOOD = { from: '2026-03-02', to: '2026-03-04' };

describe('GET /report', () => {
  it('passes the parsed query to the service, defaults the grouping and is not cacheable', async () => {
    const service = makeService();
    const res = await request(appWith(service)).get('/analytics/report').query(GOOD);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ report: { range: {} } });
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(service.report).toHaveBeenCalledWith({ ...GOOD, group: 'day' });
  });

  it('accepts week and month grouping', async () => {
    const service = makeService();
    await request(appWith(service))
      .get('/analytics/report')
      .query({ ...GOOD, group: 'week' });
    expect(service.report).toHaveBeenCalledWith({ ...GOOD, group: 'week' });
  });

  it('rejects bad input with a 400 and never reaches the service', async () => {
    const service = makeService();
    const app = appWith(service);
    const bad = [
      {},
      { from: '2026-03-02' },
      { from: 'x', to: '2026-03-04' },
      { from: '2026-02-30', to: '2026-03-04' },
      { from: '2026-03-04', to: '2026-03-02' },
      { from: '2025-01-01', to: '2026-03-04' },
      { ...GOOD, group: 'year' },
    ];
    for (const query of bad) {
      const res = await request(app).get('/analytics/report').query(query);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(service.report).not.toHaveBeenCalled();
  });
});

describe('other routes', () => {
  it('serves the status and the quick refresh', async () => {
    const service = makeService();
    const app = appWith(service);
    expect((await request(app).get('/analytics/status')).body).toEqual({ status: { days: 0 } });
    expect((await request(app).post('/analytics/refresh')).body).toEqual({
      refresh: { status: 'done' },
    });
  });

  it('recomputes the chosen range', async () => {
    const service = makeService();
    const res = await request(appWith(service)).post('/analytics/recompute').send(GOOD);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ recompute: { status: 'done', days: 3 } });
    expect(service.recompute).toHaveBeenCalledWith(GOOD);
  });

  it('validates the recompute body', async () => {
    const service = makeService();
    const app = appWith(service);
    expect((await request(app).post('/analytics/recompute').send({})).status).toBe(400);
    expect(
      (await request(app).post('/analytics/recompute').send({ from: GOOD.to, to: GOOD.from }))
        .status,
    ).toBe(400);
    expect(service.recompute).not.toHaveBeenCalled();
  });

  it('answers 409 while another recompute is running', async () => {
    const service = makeService();
    service.recompute.mockResolvedValue({ status: 'busy' });
    const res = await request(appWith(service)).post('/analytics/recompute').send(GOOD);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RECOMPUTE_BUSY');
  });
});

describe('guards', () => {
  it('run before anything else', async () => {
    const service = makeService();
    const app = appWith(service, { staff: [deny], owner: [pass] });
    expect((await request(app).get('/analytics/report').query(GOOD)).status).toBe(403);
    expect((await request(app).get('/analytics/status')).status).toBe(403);
    expect((await request(app).post('/analytics/refresh')).status).toBe(403);
    expect((await request(app).post('/analytics/recompute').send(GOOD)).status).toBe(403);
    expect(service.report).not.toHaveBeenCalled();
    expect(service.refresh).not.toHaveBeenCalled();
  });

  it('keep the manual recompute owner only', async () => {
    const service = makeService();
    const app = appWith(service, { staff: [pass], owner: [deny] });
    expect((await request(app).get('/analytics/report').query(GOOD)).status).toBe(200);
    expect((await request(app).post('/analytics/refresh')).status).toBe(200);
    expect((await request(app).post('/analytics/recompute').send(GOOD)).status).toBe(403);
    expect(service.recompute).not.toHaveBeenCalled();
  });
});
