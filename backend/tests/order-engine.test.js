import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createOrderEngine } from '../src/modules/orders/orders.engine.js';
import { createMemoryMenuStore } from './helpers/memoryMenuStore.js';
import { createMemorySettingsStore } from './helpers/memorySettingsStore.js';
import { createMemoryOrderStore } from './helpers/memoryOrderStore.js';

const customerId = randomUUID();
const otherCustomerId = randomUUID();
const admin = { type: 'admin', id: randomUUID() };
const customer = { type: 'customer', id: customerId };

let keyCounter = 0;
const newKey = () => `key-${++keyCounter}-abcdefgh`;

async function errorOf(promise) {
  try {
    await promise;
    return null;
  } catch (err) {
    return err;
  }
}

async function setup(settings) {
  const menuStore = createMemoryMenuStore();
  const settingsStore = createMemorySettingsStore(settings);
  const store = createMemoryOrderStore();
  const clock = { current: new Date('2025-03-10T08:00:00.000Z') }; // 13:30 in India
  const engine = createOrderEngine({ store, menuStore, settingsStore, now: () => clock.current });

  const category = await menuStore.createCategory({ groupName: 'Beverages', name: 'Hot Coffee' });
  const americano = await menuStore.createItem({
    categoryId: category.id,
    name: 'Americano',
    price: 145,
    gstPercent: 5,
    prepTimeMinutes: 6,
    isVeg: true,
    isAvailable: true,
  });
  const pizza = await menuStore.createItem({
    categoryId: category.id,
    name: 'Margherita',
    price: 295,
    gstPercent: 5,
    prepTimeMinutes: 20,
    isVeg: true,
    isAvailable: true,
  });
  const small = await menuStore.createVariant(pizza.id, { label: 'Small', price: 295 });
  const large = await menuStore.createVariant(pizza.id, { label: 'Large', price: 495 });

  const place = (items, extra = {}) =>
    engine.placeOrder({ customerId, idempotencyKey: newKey(), items, ...extra });

  return {
    engine,
    store,
    menuStore,
    settingsStore,
    clock,
    category,
    americano,
    pizza,
    small,
    large,
    place,
    coffee: (quantity = 1) => [{ itemId: americano.id, quantity }],
  };
}

describe('placing an order', () => {
  it('creates a placed order with token, bill, totals and ETA', async () => {
    const s = await setup();
    const { order, replayed } = await s.place(s.coffee());
    expect(replayed).toBe(false);
    expect(order).toMatchObject({
      status: 'placed',
      customerId,
      businessDate: '2025-03-10',
      tokenNo: 1,
      billNo: 1,
      subtotal: 145,
      gstTotal: 7.25,
      grandTotal: 152.25,
      pricesIncludeGst: false,
      etaMinutes: 6,
      estimatedReadyAt: '2025-03-10T08:06:00.000Z',
      paymentStatus: 'unpaid',
    });
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({
      itemId: s.americano.id,
      variantId: null,
      variantLabel: null,
      name: 'Americano',
      unitPrice: 145,
      gstPercent: 5,
      isVeg: true,
      prepTimeMinutes: 6,
      quantity: 1,
      lineSubtotal: 145,
      lineGst: 7.25,
      lineTotal: 152.25,
      note: null,
    });
    expect(s.store.history).toHaveLength(1);
    expect(s.store.history[0]).toMatchObject({ from: null, to: 'placed', actorType: 'customer' });
  });

  it('takes the price from the menu, never from the request', async () => {
    const s = await setup();
    await s.menuStore.updateItem(s.americano.id, { price: 200 });
    const { order } = await s.place(s.coffee(2));
    expect(order.items[0].unitPrice).toBe(200);
    expect(order.subtotal).toBe(400);

    const err = await errorOf(s.place([{ itemId: s.americano.id, quantity: 1, price: 1 }]));
    expect(err).toBeInstanceOf(z.ZodError);
    expect(s.store.all()).toHaveLength(1);
  });

  it('prices a sized item from the chosen size and uses the longest prep time', async () => {
    const s = await setup();
    const { order } = await s.place([
      { itemId: s.americano.id, quantity: 1 },
      { itemId: s.pizza.id, variantId: s.large.id, quantity: 1, note: '  extra cheese  ' },
    ]);
    const pizzaLine = order.items[1];
    expect(pizzaLine).toMatchObject({
      variantId: s.large.id,
      variantLabel: 'Large',
      unitPrice: 495,
      note: 'extra cheese',
    });
    expect(order.subtotal).toBe(640);
    expect(order.etaMinutes).toBe(20);
  });

  it('turns a blank note into null', async () => {
    const s = await setup();
    const { order } = await s.place([{ itemId: s.americano.id, quantity: 1, note: '   ' }]);
    expect(order.items[0].note).toBeNull();
  });

  it('asks for a size when the item has sizes', async () => {
    const s = await setup();
    const err = await errorOf(s.place([{ itemId: s.pizza.id, quantity: 1 }]));
    expect(err.code).toBe('VARIANT_REQUIRED');
  });

  it('rejects a size that belongs to another item or to an item without sizes', async () => {
    const s = await setup();
    const wrongItem = await errorOf(
      s.place([{ itemId: s.americano.id, variantId: s.large.id, quantity: 1 }]),
    );
    expect(wrongItem.code).toBe('INVALID_VARIANT');
    const unknown = await errorOf(
      s.place([{ itemId: s.pizza.id, variantId: randomUUID(), quantity: 1 }]),
    );
    expect(unknown.code).toBe('INVALID_VARIANT');
  });

  it('refuses an item that is sold out and names it', async () => {
    const s = await setup();
    await s.menuStore.updateItem(s.americano.id, { isAvailable: false });
    const err = await errorOf(s.place(s.coffee()));
    expect(err.code).toBe('ITEM_UNAVAILABLE');
    expect(err.status).toBe(409);
    expect(err.details.items[0]).toMatchObject({ name: 'Americano' });
    expect(s.store.all()).toHaveLength(0);
  });

  it('refuses a size that is sold out', async () => {
    const s = await setup();
    await s.menuStore.updateVariant(s.large.id, { isAvailable: false });
    const err = await errorOf(
      s.place([{ itemId: s.pizza.id, variantId: s.large.id, quantity: 1 }]),
    );
    expect(err.code).toBe('ITEM_UNAVAILABLE');
    expect(err.details.items[0]).toMatchObject({ name: 'Margherita', variantLabel: 'Large' });
  });

  it('refuses an item whose category is hidden', async () => {
    const s = await setup();
    await s.menuStore.updateCategory(s.category.id, { isActive: false });
    const err = await errorOf(s.place(s.coffee()));
    expect(err.code).toBe('ITEM_UNAVAILABLE');
  });

  it('refuses deleted and unknown items', async () => {
    const s = await setup();
    await s.menuStore.softDeleteItem(s.americano.id);
    expect((await errorOf(s.place(s.coffee()))).code).toBe('ITEM_NOT_FOUND');
    expect((await errorOf(s.place([{ itemId: randomUUID(), quantity: 1 }]))).code).toBe(
      'ITEM_NOT_FOUND',
    );
  });

  it('refuses when the cafe is not accepting orders', async () => {
    const s = await setup({ acceptingOrders: false });
    const err = await errorOf(s.place(s.coffee()));
    expect(err.code).toBe('CAFE_CLOSED');
    expect(err.status).toBe(409);
    expect(s.store.all()).toHaveLength(0);
  });

  it('honours the pricesIncludeGst setting', async () => {
    const s = await setup({ pricesIncludeGst: true });
    const { order } = await s.place(s.coffee());
    expect(order).toMatchObject({
      pricesIncludeGst: true,
      subtotal: 138.1,
      gstTotal: 6.9,
      grandTotal: 145,
    });
  });
});

describe('input validation', () => {
  const bad = [
    ['no items', () => ({ items: [] })],
    ['quantity 0', (s) => ({ items: [{ itemId: s.americano.id, quantity: 0 }] })],
    ['quantity 51', (s) => ({ items: [{ itemId: s.americano.id, quantity: 51 }] })],
    ['fractional quantity', (s) => ({ items: [{ itemId: s.americano.id, quantity: 1.5 }] })],
    [
      'note of 141 characters',
      (s) => ({ items: [{ itemId: s.americano.id, quantity: 1, note: 'x'.repeat(141) }] }),
    ],
    ['bad item id', () => ({ items: [{ itemId: 'abc', quantity: 1 }] })],
    ['key too short', (s) => ({ items: s.coffee(), idempotencyKey: 'short' })],
    ['key with spaces', (s) => ({ items: s.coffee(), idempotencyKey: 'has spaces here' })],
    ['unknown top-level field', (s) => ({ items: s.coffee(), total: 1 })],
    [
      'more than 30 lines',
      (s) => ({
        items: Array.from({ length: 31 }, () => ({ itemId: s.americano.id, quantity: 1 })),
      }),
    ],
  ];

  it.each(bad)('rejects %s', async (_name, build) => {
    const s = await setup();
    const err = await errorOf(
      s.engine.placeOrder({ customerId, idempotencyKey: newKey(), ...build(s) }),
    );
    expect(err).toBeInstanceOf(z.ZodError);
    expect(s.store.all()).toHaveLength(0);
  });

  it('requires an idempotency key', async () => {
    const s = await setup();
    const err = await errorOf(s.engine.placeOrder({ customerId, items: s.coffee() }));
    expect(err).toBeInstanceOf(z.ZodError);
  });

  it('accepts a note of exactly 140 characters', async () => {
    const s = await setup();
    const { order } = await s.place([
      { itemId: s.americano.id, quantity: 1, note: 'x'.repeat(140) },
    ]);
    expect(order.items[0].note).toHaveLength(140);
  });
});

describe('token and bill numbers', () => {
  it('counts up within a day and resets the token the next day, while the bill keeps counting', async () => {
    const s = await setup();
    const a = (await s.place(s.coffee())).order;
    const b = (await s.place(s.coffee())).order;
    expect([a.tokenNo, b.tokenNo]).toEqual([1, 2]);
    expect([a.billNo, b.billNo]).toEqual([1, 2]);

    s.clock.current = new Date('2025-03-11T08:00:00.000Z');
    const c = (await s.place(s.coffee())).order;
    expect(c.businessDate).toBe('2025-03-11');
    expect(c.tokenNo).toBe(1);
    expect(c.billNo).toBe(3);
  });

  it('starts a new business day at midnight in India, not UTC', async () => {
    const s = await setup();
    s.clock.current = new Date('2025-03-10T18:29:00.000Z'); // 23:59 in India
    const before = (await s.place(s.coffee())).order;
    s.clock.current = new Date('2025-03-10T18:31:00.000Z'); // 00:01 in India
    const after = (await s.place(s.coffee())).order;
    expect(before.businessDate).toBe('2025-03-10');
    expect(after.businessDate).toBe('2025-03-11');
    expect(after.tokenNo).toBe(1);
  });

  it('gives every concurrent order a unique token and bill number', async () => {
    const s = await setup();
    const results = await Promise.all(Array.from({ length: 20 }, () => s.place(s.coffee())));
    const tokens = results.map((r) => r.order.tokenNo).sort((x, y) => x - y);
    const bills = results.map((r) => r.order.billNo).sort((x, y) => x - y);
    expect(tokens).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(bills).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
});

describe('ETA', () => {
  it('adds the open orders ahead times the average slot', async () => {
    const s = await setup();
    const a = (await s.place(s.coffee())).order;
    const b = (await s.place(s.coffee())).order;
    expect(a.etaMinutes).toBe(6);
    expect(b.etaMinutes).toBe(11);
  });

  it('does not count cancelled orders', async () => {
    const s = await setup();
    const a = (await s.place(s.coffee())).order;
    await s.engine.changeStatus({ orderId: a.id, to: 'cancelled', actor: customer });
    const b = (await s.place(s.coffee())).order;
    expect(b.etaMinutes).toBe(6);
  });

  it('does not count completed orders', async () => {
    const s = await setup();
    const a = (await s.place(s.coffee())).order;
    for (const to of ['accepted', 'preparing', 'ready', 'completed']) {
      await s.engine.changeStatus({ orderId: a.id, to, actor: admin });
    }
    const b = (await s.place(s.coffee())).order;
    expect(b.etaMinutes).toBe(6);
  });

  it('does not count open orders from a previous day', async () => {
    const s = await setup();
    await s.place(s.coffee());
    s.clock.current = new Date('2025-03-11T08:00:00.000Z');
    const b = (await s.place(s.coffee())).order;
    expect(b.etaMinutes).toBe(6);
  });

  it('uses the slot length from the settings', async () => {
    const s = await setup({ avgPrepSlotMinutes: 10 });
    await s.place(s.coffee());
    const b = (await s.place(s.coffee())).order;
    expect(b.etaMinutes).toBe(16);
  });
});

describe('idempotency', () => {
  it('returns the same order for a repeated key and uses no new numbers', async () => {
    const s = await setup();
    const key = newKey();
    const first = await s.engine.placeOrder({ customerId, idempotencyKey: key, items: s.coffee() });
    const second = await s.engine.placeOrder({
      customerId,
      idempotencyKey: key,
      items: s.coffee(),
    });
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.order.id).toBe(first.order.id);
    expect(s.store.all()).toHaveLength(1);
    const next = (await s.place(s.coffee())).order;
    expect(next.tokenNo).toBe(2);
    expect(next.billNo).toBe(2);
  });

  it('still returns the original order after the cafe closes', async () => {
    const s = await setup();
    const key = newKey();
    const first = await s.engine.placeOrder({ customerId, idempotencyKey: key, items: s.coffee() });
    await s.settingsStore.update({ acceptingOrders: false });
    const again = await s.engine.placeOrder({ customerId, idempotencyKey: key, items: s.coffee() });
    expect(again.replayed).toBe(true);
    expect(again.order.id).toBe(first.order.id);
  });

  it('creates only one order when the same request arrives twice at the same moment', async () => {
    const s = await setup();
    const key = newKey();
    const input = { customerId, idempotencyKey: key, items: s.coffee() };
    const [a, b] = await Promise.all([s.engine.placeOrder(input), s.engine.placeOrder(input)]);
    expect(a.order.id).toBe(b.order.id);
    expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
    expect(s.store.all()).toHaveLength(1);
  });

  it('keeps keys separate for different customers', async () => {
    const s = await setup();
    const key = newKey();
    const a = await s.engine.placeOrder({ customerId, idempotencyKey: key, items: s.coffee() });
    const b = await s.engine.placeOrder({
      customerId: otherCustomerId,
      idempotencyKey: key,
      items: s.coffee(),
    });
    expect(a.order.id).not.toBe(b.order.id);
    expect(b.replayed).toBe(false);
  });
});

describe('changing the status', () => {
  it('walks an order through the whole workflow and records every step', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    let order = placed;
    for (const to of ['accepted', 'preparing', 'ready', 'completed']) {
      order = await s.engine.changeStatus({ orderId: placed.id, to, actor: admin });
      expect(order.status).toBe(to);
    }
    expect(order).toMatchObject({
      acceptedAt: '2025-03-10T08:00:00.000Z',
      preparingAt: '2025-03-10T08:00:00.000Z',
      readyAt: '2025-03-10T08:00:00.000Z',
      completedAt: '2025-03-10T08:00:00.000Z',
      cancelledAt: null,
    });
    const steps = s.store.history.filter((h) => h.orderId === placed.id).map((h) => h.to);
    expect(steps).toEqual(['placed', 'accepted', 'preparing', 'ready', 'completed']);
  });

  it('lets a customer cancel their own order while it is placed', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    const order = await s.engine.changeStatus({
      orderId: placed.id,
      to: 'cancelled',
      actor: customer,
    });
    expect(order).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'customer',
      cancelReason: null,
      cancelledAt: '2025-03-10T08:00:00.000Z',
    });
  });

  it('stops a customer cancelling after the cafe accepted the order', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    await s.engine.changeStatus({ orderId: placed.id, to: 'accepted', actor: admin });
    const err = await errorOf(
      s.engine.changeStatus({ orderId: placed.id, to: 'cancelled', actor: customer }),
    );
    expect(err.code).toBe('CANCEL_NOT_ALLOWED');
  });

  it("hides one customer's order from another customer", async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    const err = await errorOf(
      s.engine.changeStatus({
        orderId: placed.id,
        to: 'cancelled',
        actor: { type: 'customer', id: otherCustomerId },
      }),
    );
    expect(err.code).toBe('ORDER_NOT_FOUND');
    expect(err.status).toBe(404);
  });

  it('requires a reason when staff cancel and records who cancelled', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    await s.engine.changeStatus({ orderId: placed.id, to: 'accepted', actor: admin });
    await s.engine.changeStatus({ orderId: placed.id, to: 'preparing', actor: admin });
    const noReason = await errorOf(
      s.engine.changeStatus({ orderId: placed.id, to: 'cancelled', actor: admin }),
    );
    expect(noReason.code).toBe('REASON_REQUIRED');
    const order = await s.engine.changeStatus({
      orderId: placed.id,
      to: 'cancelled',
      actor: admin,
      reason: ' Out of milk ',
    });
    expect(order).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'admin',
      cancelReason: 'Out of milk',
    });
    const last = s.store.history.at(-1);
    expect(last).toMatchObject({ from: 'preparing', to: 'cancelled', reason: 'Out of milk' });
  });

  it('refuses skipped steps and unknown orders', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    const skip = await errorOf(
      s.engine.changeStatus({ orderId: placed.id, to: 'ready', actor: admin }),
    );
    expect(skip.code).toBe('INVALID_TRANSITION');
    const missing = await errorOf(
      s.engine.changeStatus({ orderId: randomUUID(), to: 'accepted', actor: admin }),
    );
    expect(missing.code).toBe('ORDER_NOT_FOUND');
  });

  it('lets only one of two simultaneous identical changes win', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    const results = await Promise.allSettled([
      s.engine.changeStatus({ orderId: placed.id, to: 'accepted', actor: admin }),
      s.engine.changeStatus({ orderId: placed.id, to: 'accepted', actor: admin }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected.reason.code).toBe('ORDER_CHANGED');
    const accepted = s.store.history.filter((h) => h.to === 'accepted');
    expect(accepted).toHaveLength(1);
  });
});

describe('marking an order paid', () => {
  it('marks it paid once and keeps the first timestamp', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    const paid = await s.engine.markPaid({ orderId: placed.id, adminId: admin.id });
    expect(paid.paymentStatus).toBe('paid');
    expect(paid.paidAt).toBe('2025-03-10T08:00:00.000Z');

    s.clock.current = new Date('2025-03-10T09:00:00.000Z');
    const again = await s.engine.markPaid({ orderId: placed.id, adminId: admin.id });
    expect(again.paidAt).toBe('2025-03-10T08:00:00.000Z');
  });

  it('refuses a cancelled order and an unknown order', async () => {
    const s = await setup();
    const placed = (await s.place(s.coffee())).order;
    await s.engine.changeStatus({ orderId: placed.id, to: 'cancelled', actor: customer });
    const cancelled = await errorOf(s.engine.markPaid({ orderId: placed.id, adminId: admin.id }));
    expect(cancelled.code).toBe('ORDER_CANCELLED');
    const missing = await errorOf(s.engine.markPaid({ orderId: randomUUID(), adminId: admin.id }));
    expect(missing.code).toBe('ORDER_NOT_FOUND');
  });
});
