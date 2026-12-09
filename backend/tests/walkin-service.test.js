import { beforeEach, describe, expect, it } from 'vitest';
import { createWalkinService } from '../src/modules/walkin/walkin.service.js';
import { createMemoryWalkinStore } from './helpers/memoryWalkinStore.js';

const UNKNOWN_ID = '3f2b8c1e-5d4a-4b6e-9c7d-1a2b3c4d5e6f';
const NOW = new Date('2026-09-14T20:00:00Z'); // 01:30 on the 15th in India

const bill45115 = (extra = {}) => ({
  billNo: '45115',
  billDate: '2026-09-14',
  billTime: '21:10',
  tableNo: '58',
  serverName: 'SUBRAT',
  paymentMethod: 'cash',
  items: [{ name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 }],
  subtotal: 905,
  tax: 45,
  grandTotal: 950,
  ...extra,
});

const simple = (extra = {}) => ({
  billDate: '2026-09-14',
  items: [{ name: 'Tea', quantity: 1, unitPrice: 100, amount: 100 }],
  subtotal: 100,
  grandTotal: 100,
  ...extra,
});

const goodImage = {
  url: 'https://res.cloudinary.com/demo/image/upload/v1/walkin-bills/abc123.jpg',
  publicId: 'walkin-bills/abc123',
};

let store;
let storage;
let service;

beforeEach(() => {
  store = createMemoryWalkinStore();
  storage = {
    destroyed: [],
    async destroy(id) {
      this.destroyed.push(id);
    },
  };
  service = createWalkinService({ store, imageStorage: storage, now: () => NOW });
});

describe('saveBill', () => {
  it('stores a real bill as printed and returns it with its lines', async () => {
    const saved = await service.saveBill(bill45115(), { userId: 'user-1' });
    expect(saved).toMatchObject({
      billNo: '45115',
      billDate: '2026-09-14',
      billTime: '21:10',
      tableNo: '58',
      serverName: 'SUBRAT',
      paymentMethod: 'cash',
      subtotal: 905,
      tax: 45,
      grandTotal: 950,
      warnings: [],
      createdBy: 'user-1',
    });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.items).toEqual([
      { lineNo: 1, name: 'Choco Excess 1/2Kg', quantity: 1, unitPrice: 905, amount: 905 },
    ]);
  });

  it('keeps a mismatch as a warning and still saves', async () => {
    const saved = await service.saveBill(bill45115({ grandTotal: 960 }));
    expect(saved.grandTotal).toBe(960);
    expect(saved.warnings.map((w) => w.code)).toContain('TOTAL_MISMATCH');
  });

  it('fills missing optional fields with null', async () => {
    const saved = await service.saveBill(simple());
    expect(saved).toMatchObject({
      billNo: null,
      billTime: null,
      tableNo: null,
      tax: null,
      createdBy: null,
      imageUrl: null,
    });
  });

  it('refuses the same bill number on the same date with DUPLICATE_BILL', async () => {
    await service.saveBill(bill45115());
    await expect(service.saveBill(bill45115())).rejects.toMatchObject({ code: 'DUPLICATE_BILL' });
  });

  it('allows the same number on another date, and bills with no number repeatedly', async () => {
    await service.saveBill(bill45115());
    await expect(service.saveBill(bill45115({ billDate: '2026-09-15' }))).resolves.toBeDefined();
    await service.saveBill(simple());
    await expect(service.saveBill(simple())).resolves.toBeDefined();
  });

  it('allows saving again after the first copy is deleted', async () => {
    const first = await service.saveBill(bill45115());
    await service.deleteBill(first.id);
    await expect(service.saveBill(bill45115())).resolves.toBeDefined();
  });

  it.each([
    ['no date', () => ({ ...bill45115(), billDate: undefined })],
    ['no items', () => bill45115({ items: [] })],
    ['an unknown field', () => bill45115({ surprise: true })],
    [
      'a negative line amount',
      () => bill45115({ items: [{ name: 'X', quantity: 1, unitPrice: 5, amount: -5 }] }),
    ],
    ['a null body', () => null],
    ['a string body', () => 'bill'],
  ])('rejects %s and saves nothing', async (_label, build) => {
    await expect(service.saveBill(build())).rejects.toThrow();
    const { bills } = await service.listBills();
    expect(bills).toEqual([]);
  });

  it('attaches a photo this module uploaded', async () => {
    const saved = await service.saveBill({ ...bill45115(), image: goodImage });
    expect(saved).toMatchObject({ imageUrl: goodImage.url, imagePublicId: goodImage.publicId });
  });

  it('treats a null image as no photo', async () => {
    const saved = await service.saveBill({ ...bill45115(), image: null });
    expect(saved.imageUrl).toBeNull();
  });

  it.each([
    ['a foreign host', { ...goodImage, url: 'https://evil.example/x.jpg' }],
    ['a public id outside the walkin folder', { ...goodImage, publicId: 'menu/abc123' }],
    ['a path trick in the public id', { ...goodImage, publicId: 'walkin-bills/../x' }],
    ['an extra field', { ...goodImage, extra: 1 }],
  ])('rejects a photo with %s', async (_label, image) => {
    await expect(service.saveBill({ ...bill45115(), image })).rejects.toThrow();
  });
});

describe('listBills', () => {
  async function seed() {
    await service.saveBill(bill45115());
    await service.saveBill(
      simple({ billNo: '45114', billTime: '20:30', tableNo: '59', serverName: 'VIREN KUMAR' }),
    );
    await service.saveBill(
      simple({ billNo: 'A-1', billDate: '2026-09-13', tableNo: '7', serverName: 'Asha' }),
    );
    await service.saveBill(simple({ billDate: '2026-09-15', customerName: 'Walk Guest' }));
  }

  it('lists newest bill date first, then latest time, without the lines', async () => {
    await seed();
    const { bills, hasMore } = await service.listBills();
    expect(bills.map((b) => b.billNo)).toEqual([null, '45115', '45114', 'A-1']);
    expect(hasMore).toBe(false);
    expect(bills[1].itemCount).toBe(1);
    expect(bills[1]).not.toHaveProperty('items');
  });

  it('filters by an inclusive date range', async () => {
    await seed();
    const day = await service.listBills({ from: '2026-09-14', to: '2026-09-14' });
    expect(day.bills.map((b) => b.billNo)).toEqual(['45115', '45114']);
    const fromOnly = await service.listBills({ from: '2026-09-15' });
    expect(fromOnly.bills).toHaveLength(1);
  });

  it('searches bill number, table, server and customer without caring about case', async () => {
    await seed();
    expect((await service.listBills({ q: 'asha' })).bills.map((b) => b.billNo)).toEqual(['A-1']);
    expect((await service.listBills({ q: '59' })).bills.map((b) => b.billNo)).toEqual(['45114']);
    expect((await service.listBills({ q: 'GUEST' })).bills).toHaveLength(1);
    expect((await service.listBills({ q: 'nomatch' })).bills).toEqual([]);
  });

  it('ignores blank query values', async () => {
    await seed();
    const { bills } = await service.listBills({ from: '', to: ' ', q: '' });
    expect(bills).toHaveLength(4);
  });

  it('pages with limit and offset and reports hasMore', async () => {
    await seed();
    const first = await service.listBills({ limit: '3' });
    expect(first.bills).toHaveLength(3);
    expect(first.hasMore).toBe(true);
    const second = await service.listBills({ limit: '3', offset: '3' });
    expect(second.bills).toHaveLength(1);
    expect(second.hasMore).toBe(false);
  });

  it.each([
    [{ from: '2026-02-30' }],
    [{ from: '2026-09-15', to: '2026-09-14' }],
    [{ limit: '0' }],
    [{ limit: '101' }],
    [{ offset: '-1' }],
    [{ q: 'x'.repeat(61) }],
  ])('rejects the query %j', async (query) => {
    await expect(service.listBills(query)).rejects.toThrow();
  });
});

describe('getBill', () => {
  it('returns the bill with its lines', async () => {
    const saved = await service.saveBill(bill45115());
    const found = await service.getBill(saved.id);
    expect(found.billNo).toBe('45115');
    expect(found.items).toHaveLength(1);
  });

  it('answers 404 BILL_NOT_FOUND for an unknown id', async () => {
    await expect(service.getBill(UNKNOWN_ID)).rejects.toMatchObject({ code: 'BILL_NOT_FOUND' });
  });

  it('rejects a malformed id', async () => {
    await expect(service.getBill('abc')).rejects.toThrow();
  });
});

describe('summaryForDate', () => {
  it('counts by bill date and defaults to the India day', async () => {
    await service.saveBill(simple({ billDate: '2026-09-14' }));
    await service.saveBill(simple({ billDate: '2026-09-15' }));
    await service.saveBill(
      simple({
        billDate: '2026-09-15',
        grandTotal: 250,
        subtotal: 250,
        items: [{ name: 'Cake', quantity: 1, unitPrice: 250, amount: 250 }],
      }),
    );
    expect(await service.summaryForDate()).toEqual({ date: '2026-09-15', bills: 2, total: 350 });
    expect(await service.summaryForDate('2026-09-14')).toEqual({
      date: '2026-09-14',
      bills: 1,
      total: 100,
    });
    expect(await service.summaryForDate('2026-01-01')).toEqual({
      date: '2026-01-01',
      bills: 0,
      total: 0,
    });
  });

  it('rejects a bad date', async () => {
    await expect(service.summaryForDate('14-09-2026')).rejects.toThrow();
  });
});

describe('deleteBill', () => {
  it('removes the bill and its photo', async () => {
    const saved = await service.saveBill({ ...bill45115(), image: goodImage });
    await expect(service.deleteBill(saved.id)).resolves.toEqual({ id: saved.id });
    expect(storage.destroyed).toEqual([goodImage.publicId]);
    await expect(service.getBill(saved.id)).rejects.toMatchObject({ code: 'BILL_NOT_FOUND' });
  });

  it('does not call the photo store when there is no photo', async () => {
    const saved = await service.saveBill(bill45115());
    await service.deleteBill(saved.id);
    expect(storage.destroyed).toEqual([]);
  });

  it('still succeeds when the photo cannot be removed', async () => {
    const failing = createWalkinService({
      store,
      imageStorage: {
        destroy: async () => {
          throw new Error('cloudinary down');
        },
      },
    });
    const saved = await failing.saveBill({ ...bill45115(), image: goodImage });
    await expect(failing.deleteBill(saved.id)).resolves.toEqual({ id: saved.id });
  });

  it('answers 404 for an unknown id and rejects a malformed one', async () => {
    await expect(service.deleteBill(UNKNOWN_ID)).rejects.toMatchObject({ code: 'BILL_NOT_FOUND' });
    await expect(service.deleteBill('nope')).rejects.toThrow();
  });
});
