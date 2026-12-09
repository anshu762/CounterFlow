import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createOverviewRoutes } from '../src/modules/overview/overview.routes.js';
import {
  createOverviewService,
  indiaDate,
  summarizeDay,
} from '../src/modules/overview/overview.service.js';

describe('indiaDate', () => {
  it('uses the India calendar day, not UTC', () => {
    expect(indiaDate(new Date('2026-03-05T20:00:00Z'))).toBe('2026-03-06');
  });
  it('keeps the same day before India midnight', () => {
    expect(indiaDate(new Date('2026-03-05T10:00:00Z'))).toBe('2026-03-05');
  });
});

describe('summarizeDay', () => {
  it('totals, rounds and derives the headline numbers', () => {
    const summary = summarizeDay({
      businessDate: '2026-03-06',
      orders: {
        total: 10,
        placed: 1,
        accepted: 1,
        preparing: 1,
        ready: 1,
        completed: 5,
        cancelled: 1,
        sales: 1234.5,
        collected: 1000.25,
        prep_minutes: 7.4,
      },
      feedback: { count: 3, average: 4.3333 },
      generatedAt: 'x',
    });
    expect(summary).toEqual({
      businessDate: '2026-03-06',
      orders: {
        total: 10,
        active: 4,
        completed: 5,
        cancelled: 1,
        byStatus: {
          placed: 1,
          accepted: 1,
          preparing: 1,
          ready: 1,
          completed: 5,
          cancelled: 1,
        },
      },
      sales: { total: 1234.5, collected: 1000.25, pending: 234.25, averageOrder: 137.17 },
      prepMinutes: 7,
      feedback: { count: 3, average: 4.33 },
      generatedAt: 'x',
    });
  });

  it('returns zeros and nulls for an empty day', () => {
    const summary = summarizeDay({ businessDate: '2026-03-06', generatedAt: 'x' });
    expect(summary.orders.total).toBe(0);
    expect(summary.orders.active).toBe(0);
    expect(Object.values(summary.orders.byStatus).every((n) => n === 0)).toBe(true);
    expect(summary.sales).toEqual({ total: 0, collected: 0, pending: 0, averageOrder: null });
    expect(summary.prepMinutes).toBeNull();
    expect(summary.feedback).toEqual({ count: 0, average: null });
  });

  it('accepts numeric strings and never reports a negative amount to collect', () => {
    const summary = summarizeDay({
      businessDate: '2026-03-06',
      orders: { total: '2', completed: '2', sales: '100', collected: '150' },
      generatedAt: 'x',
    });
    expect(summary.orders.total).toBe(2);
    expect(summary.orders.completed).toBe(2);
    expect(summary.sales.pending).toBe(0);
    expect(summary.sales.averageOrder).toBe(50);
  });

  it('has no average rating when there are no ratings', () => {
    const summary = summarizeDay({
      businessDate: '2026-03-06',
      feedback: { count: 0, average: 4 },
      generatedAt: 'x',
    });
    expect(summary.feedback).toEqual({ count: 0, average: null });
  });
});

describe('createOverviewService', () => {
  it('asks the store for the India business date', async () => {
    const store = {
      daySummary: vi.fn().mockResolvedValue({
        orders: { total: 1, placed: 1, sales: 50, collected: 0 },
        feedback: {},
      }),
    };
    const at = new Date('2026-03-05T20:00:00Z');
    const service = createOverviewService({ store, now: () => at });
    const summary = await service.today();
    expect(store.daySummary).toHaveBeenCalledWith('2026-03-06');
    expect(summary.businessDate).toBe('2026-03-06');
    expect(summary.generatedAt).toBe('2026-03-05T20:00:00.000Z');
    expect(summary.orders.active).toBe(1);
  });
});

describe('overview routes', () => {
  function appWith(service, guards) {
    const app = express();
    app.use('/overview', createOverviewRoutes({ service, guards }));
    app.use((err, req, res, next) => {
      if (res.headersSent) return next(err);
      return res.status(500).json({ failed: true });
    });
    return app;
  }

  it('returns the summary and is not cacheable', async () => {
    const service = { today: vi.fn().mockResolvedValue({ businessDate: '2026-03-06' }) };
    const res = await request(appWith(service, [])).get('/overview/today');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ summary: { businessDate: '2026-03-06' } });
    expect(res.headers['cache-control']).toMatch(/no-store/);
  });

  it('runs the guards before the service', async () => {
    const service = { today: vi.fn() };
    const deny = (req, res) => res.status(401).json({ denied: true });
    const res = await request(appWith(service, [deny])).get('/overview/today');
    expect(res.status).toBe(401);
    expect(service.today).not.toHaveBeenCalled();
  });

  it('passes service errors to the error handler', async () => {
    const service = { today: vi.fn().mockRejectedValue(new Error('boom')) };
    const res = await request(appWith(service, [])).get('/overview/today');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ failed: true });
  });
});

describe('createApp wiring for the overview route', () => {
  it('refuses anonymous requests before touching the store', async () => {
    const overviewStore = { daySummary: vi.fn() };
    const res = await request(createApp({ overviewStore })).get('/api/admin/overview/today');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_REQUIRED');
    expect(overviewStore.daySummary).not.toHaveBeenCalled();
  });

  it('refuses a garbage token', async () => {
    const overviewStore = { daySummary: vi.fn() };
    const res = await request(createApp({ overviewStore }))
      .get('/api/admin/overview/today')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
    expect(overviewStore.daySummary).not.toHaveBeenCalled();
  });
});
