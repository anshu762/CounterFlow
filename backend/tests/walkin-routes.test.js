import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { ExtractionError } from '../src/modules/walkin/walkin.gemini.js';
import { createMemoryFeedbackStore } from './helpers/memoryFeedbackStore.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryWalkinStore } from './helpers/memoryWalkinStore.js';
import {
  CAFE,
  FEEDBACK_ROWS,
  bearer,
  customerId,
  makeAuthStore,
  ownerId,
  staffId,
} from './helpers/feedbackFixtures.js';
import { JPEG, RAW_45115, makePhotoStorage } from './helpers/walkinFixtures.js';

const BASE = '/api/admin/walkin';
const UNKNOWN_ID = '3f2b8c1e-5d4a-4b6e-9c7d-1a2b3c4d5e6f';

const staff = () => bearer(staffId, 'staff');
const owner = () => bearer(ownerId, 'owner');
const customer = () => bearer(customerId, 'customer');

const fakeReader = { extract: async () => RAW_45115 };
const failingReader = {
  extract: async () => {
    throw new ExtractionError('Gemini responded 500', { status: 500 });
  },
};

// Goes through the real createApp so the mount, the guards and the raw-body route are all real.
function makeApp({ extractor = null } = {}) {
  const storage = makePhotoStorage();
  const app = createApp({
    authStore: makeAuthStore(),
    menuStore: createMemoryMenuStore(),
    settingsStore: createMemorySettingsStore(CAFE),
    orderStore: createMemoryOrderStore(),
    feedbackStore: createMemoryFeedbackStore(FEEDBACK_ROWS),
    walkinStore: createMemoryWalkinStore(),
    walkinExtractor: extractor,
    imageStorage: storage,
    isCustomerActive: async (id) => id === customerId,
  });
  return { app, storage };
}

const get = (app, path, auth) => request(app).get(`${BASE}${path}`).set('Authorization', auth);
const post = (app, path, auth) => request(app).post(`${BASE}${path}`).set('Authorization', auth);
const del = (app, path, auth) => request(app).delete(`${BASE}${path}`).set('Authorization', auth);
const sendPhoto = (app, auth, body = JPEG) =>
  post(app, '/extract', auth).set('Content-Type', 'image/jpeg').send(body);

const billBody = (extra = {}) => ({
  billNo: '45115',
  billDate: '2026-09-14',
  tableNo: '58',
  serverName: 'SUBRAT',
  paymentMethod: 'cash',
  items: [{ name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 }],
  subtotal: 905,
  tax: 45,
  grandTotal: 950,
  ...extra,
});

describe('access control', () => {
  it('refuses anonymous requests', async () => {
    const { app } = makeApp();
    expect((await request(app).get(`${BASE}/bills`)).status).toBe(401);
    expect((await request(app).post(`${BASE}/bills`).send(billBody())).status).toBe(401);
    expect(
      (await request(app).post(`${BASE}/extract`).set('Content-Type', 'image/jpeg').send(JPEG))
        .status,
    ).toBe(401);
  });

  it('refuses a customer token everywhere', async () => {
    const { app } = makeApp();
    expect((await get(app, '/bills', customer())).status).toBe(403);
    expect((await get(app, '/status', customer())).status).toBe(403);
    expect((await sendPhoto(app, customer())).status).toBe(403);
  });
});

describe('status', () => {
  it('reports extraction off by default', async () => {
    const { app } = makeApp();
    const res = await get(app, '/status', staff());
    expect(res.status).toBe(200);
    expect(res.body.extraction).toEqual({ enabled: false });
    expect(typeof res.body.maxImageBytes).toBe('number');
  });

  it('reports extraction on when a reader is configured', async () => {
    const { app } = makeApp({ extractor: fakeReader });
    expect((await get(app, '/status', owner())).body.extraction).toEqual({ enabled: true });
  });
});

describe('saving and reading bills', () => {
  it('lets staff save a bill, then list and open it', async () => {
    const { app } = makeApp();
    const saved = await post(app, '/bills', staff()).send(billBody());
    expect(saved.status).toBe(201);
    expect(saved.body.bill).toMatchObject({
      billNo: '45115',
      grandTotal: 950,
      createdBy: staffId,
      warnings: [],
    });

    const list = await get(app, '/bills', staff());
    expect(list.status).toBe(200);
    expect(list.body.bills).toHaveLength(1);
    expect(list.body.bills[0]).toMatchObject({ billNo: '45115', itemCount: 1 });
    expect(list.body.hasMore).toBe(false);

    const one = await get(app, `/bills/${saved.body.bill.id}`, staff());
    expect(one.status).toBe(200);
    expect(one.body.bill.items).toHaveLength(1);
  });

  it('answers 409 DUPLICATE_BILL for the same number and date', async () => {
    const { app } = makeApp();
    await post(app, '/bills', staff()).send(billBody());
    const again = await post(app, '/bills', staff()).send(billBody());
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DUPLICATE_BILL');
  });

  it('answers 400 VALIDATION_ERROR for a bad bill and saves nothing', async () => {
    const { app } = makeApp();
    const res = await post(app, '/bills', staff()).send(billBody({ items: [] }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect((await post(app, '/bills', staff())).status).toBe(400);
    expect((await get(app, '/bills', staff())).body.bills).toEqual([]);
  });

  it('answers 404 for an unknown bill and 400 for a malformed id', async () => {
    const { app } = makeApp();
    const missing = await get(app, `/bills/${UNKNOWN_ID}`, staff());
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('BILL_NOT_FOUND');
    expect((await get(app, '/bills/abc', staff())).status).toBe(400);
  });

  it('filters, searches and pages the list', async () => {
    const { app } = makeApp();
    await post(app, '/bills', staff()).send(billBody());
    await post(app, '/bills', staff()).send(
      billBody({ billNo: '45114', tableNo: '59', serverName: 'VIREN' }),
    );
    await post(app, '/bills', staff()).send(billBody({ billNo: '45100', billDate: '2026-09-13' }));

    const day = await get(app, '/bills?from=2026-09-14&to=2026-09-14', staff());
    expect(day.body.bills).toHaveLength(2);
    const search = await get(app, '/bills?q=viren', staff());
    expect(search.body.bills.map((b) => b.billNo)).toEqual(['45114']);
    const page = await get(app, '/bills?limit=1', staff());
    expect(page.body.bills).toHaveLength(1);
    expect(page.body.hasMore).toBe(true);
    expect((await get(app, '/bills?from=not-a-date', staff())).status).toBe(400);
  });

  it('summarises a day by bill date', async () => {
    const { app } = makeApp();
    await post(app, '/bills', staff()).send(billBody());
    const res = await get(app, '/summary?date=2026-09-14', staff());
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ date: '2026-09-14', bills: 1, total: 950 });
    expect((await get(app, '/summary?date=2026-01-01', staff())).body.summary.bills).toBe(0);
    expect((await get(app, '/summary?date=14-09-2026', staff())).status).toBe(400);
    expect((await get(app, '/summary', staff())).status).toBe(200);
    expect((await get(app, '/summary?date=', staff())).status).toBe(200);
  });
});

describe('deleting bills', () => {
  it('is owner-only, removes the bill and its photo', async () => {
    const { app, storage } = makeApp({ extractor: fakeReader });
    const photo = await sendPhoto(app, staff());
    const saved = await post(app, '/bills', staff()).send({
      ...photo.body.draft,
      image: photo.body.image,
    });
    expect(saved.status).toBe(201);
    const id = saved.body.bill.id;

    const refused = await del(app, `/bills/${id}`, staff());
    expect(refused.status).toBe(403);
    expect((await get(app, `/bills/${id}`, staff())).status).toBe(200);

    const removed = await del(app, `/bills/${id}`, owner());
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ id });
    expect(storage.stored.has(photo.body.image.publicId)).toBe(false);
    expect((await get(app, `/bills/${id}`, staff())).status).toBe(404);
    expect((await del(app, `/bills/${id}`, owner())).status).toBe(404);
  });
});

describe('POST /extract', () => {
  it('stores the photo and returns a draft that can be saved as it is', async () => {
    const { app, storage } = makeApp({ extractor: fakeReader });
    const res = await sendPhoto(app, staff());
    expect(res.status).toBe(200);
    expect(res.body.extraction).toEqual({ status: 'ok' });
    expect(res.body.draft).toMatchObject({
      billNo: '45115',
      billDate: '2026-09-14',
      grandTotal: 950,
    });
    expect(res.body.warnings).toEqual([]);
    expect(storage.stored.has(res.body.image.publicId)).toBe(true);

    // Extraction alone saves nothing.
    expect((await get(app, '/bills', staff())).body.bills).toEqual([]);

    const saved = await post(app, '/bills', staff()).send({
      ...res.body.draft,
      image: res.body.image,
    });
    expect(saved.status).toBe(201);
    expect(saved.body.bill).toMatchObject({ imageUrl: res.body.image.url, createdBy: staffId });
  });

  it('still stores the photo with an empty draft when extraction is off', async () => {
    const { app, storage } = makeApp();
    const res = await sendPhoto(app, staff());
    expect(res.status).toBe(200);
    expect(res.body.extraction.status).toBe('disabled');
    expect(res.body.draft.items).toEqual([]);
    expect(storage.stored.size).toBe(1);
  });

  it('still stores the photo when the reader fails', async () => {
    const { app, storage } = makeApp({ extractor: failingReader });
    const res = await sendPhoto(app, staff());
    expect(res.status).toBe(200);
    expect(res.body.extraction.status).toBe('failed');
    expect(storage.stored.size).toBe(1);
  });

  it('refuses a body that is not an image and an empty body', async () => {
    const { app, storage } = makeApp({ extractor: fakeReader });
    const text = await sendPhoto(
      app,
      staff(),
      Buffer.from('definitely not an image, just some text'),
    );
    expect(text.status).toBe(400);
    expect(text.body.error.code).toBe('UNSUPPORTED_IMAGE');
    const empty = await post(app, '/extract', staff()).set('Content-Type', 'image/jpeg');
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('IMAGE_REQUIRED');
    expect(storage.stored.size).toBe(0);
  });

  it('refuses a saved bill that points at a photo from outside this module', async () => {
    const { app } = makeApp();
    const res = await post(app, '/bills', staff()).send({
      ...billBody(),
      image: { url: 'https://evil.example/x.jpg', publicId: 'walkin-bills/abc' },
    });
    expect(res.status).toBe(400);
  });
});
