import { describe, expect, it } from 'vitest';
import {
  BOARD_STATUSES,
  NEXT_ACTION,
  REASON_MAX,
  canCancel,
  cancelReasonError,
  findNewPlaced,
  groupByStatus,
  isLate,
  isPaid,
  itemLine,
  mergeOrder,
  waitMinutes,
} from '../src/lib/orderBoard.js';

const order = (id, status, extra = {}) => ({ id, status, tokenNo: 1, ...extra });

describe('groupByStatus', () => {
  it('groups board statuses and ignores finished ones', () => {
    const g = groupByStatus([
      order('a', 'placed'),
      order('b', 'accepted'),
      order('c', 'completed'),
      order('d', 'placed'),
    ]);
    expect(g.placed.map((o) => o.id)).toEqual(['a', 'd']);
    expect(g.accepted.map((o) => o.id)).toEqual(['b']);
    expect(g.preparing).toEqual([]);
    expect(g.ready).toEqual([]);
    expect(Object.keys(g)).toEqual(BOARD_STATUSES);
  });

  it('copes with a missing list', () => {
    expect(groupByStatus(undefined).placed).toEqual([]);
  });
});

describe('actions', () => {
  it('moves one step along the backend state machine', () => {
    expect(Object.keys(NEXT_ACTION)).toEqual(BOARD_STATUSES);
    expect(NEXT_ACTION.placed.to).toBe('accepted');
    expect(NEXT_ACTION.accepted.to).toBe('preparing');
    expect(NEXT_ACTION.preparing.to).toBe('ready');
    expect(NEXT_ACTION.ready.to).toBe('completed');
  });

  it('allows cancelling only before the order is ready', () => {
    expect(canCancel('placed')).toBe(true);
    expect(canCancel('accepted')).toBe(true);
    expect(canCancel('preparing')).toBe(true);
    expect(canCancel('ready')).toBe(false);
    expect(canCancel('completed')).toBe(false);
    expect(canCancel('cancelled')).toBe(false);
  });

  it('reads the payment status', () => {
    expect(isPaid({ paymentStatus: 'paid' })).toBe(true);
    expect(isPaid({ paymentStatus: 'unpaid' })).toBe(false);
    expect(isPaid(null)).toBe(false);
  });
});

describe('findNewPlaced', () => {
  it('seeds on the first load and alerts only for later placed orders', () => {
    const first = findNewPlaced(null, [order('a', 'placed')]);
    expect(first.fresh).toEqual([]);
    expect(first.nextSeen.has('a')).toBe(true);

    const second = findNewPlaced(first.nextSeen, [
      order('a', 'placed'),
      order('b', 'placed'),
      order('c', 'accepted'),
    ]);
    expect(second.fresh.map((o) => o.id)).toEqual(['b']);
    expect([...second.nextSeen].sort()).toEqual(['a', 'b', 'c']);

    const third = findNewPlaced(second.nextSeen, [order('a', 'placed'), order('b', 'placed')]);
    expect(third.fresh).toEqual([]);
  });
});

describe('mergeOrder', () => {
  const data = () => ({
    hasMore: false,
    orders: [order('a', 'placed', { customer: { name: 'Asha' } }), order('b', 'ready')],
  });

  it('replaces an order and keeps the customer', () => {
    const next = mergeOrder(data(), order('a', 'accepted'));
    expect(next.orders[0].status).toBe('accepted');
    expect(next.orders[0].customer).toEqual({ name: 'Asha' });
    expect(next.orders[1].id).toBe('b');
  });

  it('removes an order that left the board', () => {
    expect(mergeOrder(data(), order('a', 'cancelled')).orders.map((o) => o.id)).toEqual(['b']);
    expect(mergeOrder(data(), order('b', 'completed')).orders.map((o) => o.id)).toEqual(['a']);
  });

  it('never adds an unknown order and tolerates missing data', () => {
    const d = data();
    expect(mergeOrder(d, order('z', 'accepted'))).toBe(d);
    expect(mergeOrder(undefined, order('a', 'accepted'))).toBeUndefined();
  });
});

describe('display helpers', () => {
  it('formats an item line', () => {
    expect(itemLine({ quantity: 2, name: 'Cappuccino', variantLabel: 'Large' })).toBe(
      '2\u00d7 Cappuccino (Large)',
    );
    expect(itemLine({ quantity: 1, name: 'Brownie', variantLabel: null })).toBe('1\u00d7 Brownie');
  });

  it('counts whole minutes since the order was placed', () => {
    const o = { placedAt: '2026-08-12T10:00:00.000Z' };
    expect(waitMinutes(o, Date.parse('2026-08-12T10:07:30.000Z'))).toBe(7);
    expect(waitMinutes(o, Date.parse('2026-08-12T09:50:00.000Z'))).toBe(0);
    expect(waitMinutes({ placedAt: 'nope' }, Date.now())).toBe(0);
  });

  it('flags an open order that is past its ready time', () => {
    const o = { status: 'preparing', estimatedReadyAt: '2026-08-12T10:15:00.000Z' };
    expect(isLate(o, Date.parse('2026-08-12T10:16:00.000Z'))).toBe(true);
    expect(isLate(o, Date.parse('2026-08-12T10:10:00.000Z'))).toBe(false);
    expect(isLate({ ...o, status: 'ready' }, Date.parse('2026-08-12T11:00:00.000Z'))).toBe(false);
    expect(isLate({ status: 'placed' }, Date.now())).toBe(false);
  });
});

describe('cancelReasonError', () => {
  it('requires a reason of at most 200 characters', () => {
    expect(cancelReasonError('')).toMatch(/reason/i);
    expect(cancelReasonError('   ')).toMatch(/reason/i);
    expect(cancelReasonError('Out of milk')).toBeNull();
    expect(cancelReasonError('x'.repeat(REASON_MAX))).toBeNull();
    expect(cancelReasonError('x'.repeat(REASON_MAX + 1))).toMatch(/200/);
  });
});