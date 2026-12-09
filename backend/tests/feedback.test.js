import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { notFound, errorHandler } from '../src/middleware/error.js';
import { createFeedbackModule } from '../src/modules/feedback/feedback.module.js';
import { createMemoryFeedbackStore } from './helpers/memoryFeedbackStore.js';
import {
  FEEDBACK_ROWS,
  bearer,
  customerId,
  inactiveId,
  makeAuthStore,
  ownerId,
  staffId,
} from './helpers/feedbackFixtures.js';

function setup(rows = FEEDBACK_ROWS) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createFeedbackModule({
      authStore: makeAuthStore(),
      feedbackStore: createMemoryFeedbackStore(rows),
    }),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

const staffAuth = bearer(staffId, 'staff');
const get = (app, path) => request(app).get(path).set('Authorization', staffAuth);
const tokens = (res) => res.body.feedback.map((f) => f.order.tokenNo);

describe('access control', () => {
  it('rejects a request with no token', async () => {
    const app = setup();
    expect((await request(app).get('/api/admin/feedback')).status).toBe(401);
    expect((await request(app).get('/api/admin/feedback/summary')).status).toBe(401);
  });

  it('rejects a customer token', async () => {
    const res = await request(setup())
      .get('/api/admin/feedback')
      .set('Authorization', bearer(customerId, 'customer'));
    expect(res.status).toBe(403);
  });

  it('rejects a deactivated staff account even with a valid token', async () => {
    const res = await request(setup())
      .get('/api/admin/feedback')
      .set('Authorization', bearer(inactiveId, 'staff'));
    expect(res.status).toBe(401);
  });

  it('lets staff and the owner read the list and the summary', async () => {
    const app = setup();
    for (const [id, role] of [
      [staffId, 'staff'],
      [ownerId, 'owner'],
    ]) {
      for (const path of ['/api/admin/feedback', '/api/admin/feedback/summary']) {
        const res = await request(app).get(path).set('Authorization', bearer(id, role));
        expect(res.status).toBe(200);
      }
    }
  });
});

describe('GET /api/admin/feedback', () => {
  it('lists newest first with the expected shape', async () => {
    const res = await get(setup(), '/api/admin/feedback');
    expect(res.status).toBe(200);
    expect(tokens(res)).toEqual([5, 4, 3, 2, 1]);
    expect(res.body).toMatchObject({ limit: 20, offset: 0, hasMore: false });
    const first = res.body.feedback[0];
    expect(first).toMatchObject({
      rating: 5,
      category: 'food',
      comment: 'Great coffee',
      order: { tokenNo: 5, businessDate: '2025-01-01', status: 'completed' },
      customer: { name: 'Asha Rao' },
    });
    expect(first.createdAt).toBe('2025-01-01T12:05:00.000Z');
    // Only the name is shared, never the phone number.
    expect(Object.keys(first.customer).sort()).toEqual(['id', 'name']);
  });

  it('is never cached', async () => {
    const res = await get(setup(), '/api/admin/feedback');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('pages with limit and offset', async () => {
    const app = setup();
    const p1 = await get(app, '/api/admin/feedback?limit=2');
    expect(tokens(p1)).toEqual([5, 4]);
    expect(p1.body.hasMore).toBe(true);
    const p2 = await get(app, '/api/admin/feedback?limit=2&offset=2');
    expect(tokens(p2)).toEqual([3, 2]);
    expect(p2.body.hasMore).toBe(true);
    const p3 = await get(app, '/api/admin/feedback?limit=2&offset=4');
    expect(tokens(p3)).toEqual([1]);
    expect(p3.body.hasMore).toBe(false);
  });

  it('filters by rating', async () => {
    const res = await get(setup(), '/api/admin/feedback?rating=5');
    expect(tokens(res)).toEqual([5, 1]);
  });

  it('filters by category', async () => {
    const res = await get(setup(), '/api/admin/feedback?category=wait_time');
    expect(tokens(res)).toEqual([4, 3]);
  });

  it('combines rating and category', async () => {
    const res = await get(setup(), '/api/admin/feedback?rating=1&category=wait_time');
    expect(tokens(res)).toEqual([3]);
  });

  it('sorts oldest first', async () => {
    const res = await get(setup(), '/api/admin/feedback?sort=oldest');
    expect(tokens(res)).toEqual([1, 2, 3, 4, 5]);
  });

  it('sorts lowest rating first, newest first within a rating', async () => {
    const res = await get(setup(), '/api/admin/feedback?sort=lowest');
    expect(tokens(res)).toEqual([3, 4, 2, 5, 1]);
  });

  it('sorts highest rating first, newest first within a rating', async () => {
    const res = await get(setup(), '/api/admin/feedback?sort=highest');
    expect(tokens(res)).toEqual([5, 1, 2, 4, 3]);
  });

  it('rejects bad query values', async () => {
    const app = setup();
    for (const q of [
      'rating=6',
      'rating=0',
      'rating=abc',
      'category=nope',
      'limit=0',
      'limit=101',
      'offset=-1',
      'sort=random',
    ]) {
      const res = await get(app, `/api/admin/feedback?${q}`);
      expect(res.status, q).toBe(400);
      expect(res.body.error.code, q).toBe('VALIDATION_ERROR');
    }
  });
});

describe('GET /api/admin/feedback/summary', () => {
  it('counts, averages and groups by rating and category', async () => {
    const res = await get(setup(), '/api/admin/feedback/summary');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 5,
      average: 3.4,
      distribution: [
        { rating: 5, count: 2 },
        { rating: 4, count: 1 },
        { rating: 3, count: 0 },
        { rating: 2, count: 1 },
        { rating: 1, count: 1 },
      ],
      categories: [
        { category: 'food', count: 2, average: 5 },
        { category: 'service', count: 1, average: 4 },
        { category: 'wait_time', count: 2, average: 1.5 },
        { category: 'billing', count: 0, average: null },
        { category: 'other', count: 0, average: null },
      ],
    });
  });

  it('is empty-safe when nobody has rated yet', async () => {
    const res = await get(setup([]), '/api/admin/feedback/summary');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.average).toBeNull();
    expect(res.body.distribution).toHaveLength(5);
    expect(res.body.distribution.every((d) => d.count === 0)).toBe(true);
    expect(res.body.categories).toHaveLength(5);
    expect(res.body.categories.every((c) => c.count === 0 && c.average === null)).toBe(true);
  });
});
