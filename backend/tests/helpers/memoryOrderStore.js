import { randomUUID } from 'node:crypto';
import {
  feedbackExists,
  orderCancelled,
  orderChanged,
  orderNotFound,
} from '../../src/modules/orders/orders.errors.js';
import { OPEN_STATUSES } from '../../src/modules/orders/orderStateMachine.js';

const STAMP = {
  accepted: 'acceptedAt',
  preparing: 'preparingAt',
  ready: 'readyAt',
  completed: 'completedAt',
  cancelled: 'cancelledAt',
};

// Same behaviour as the Postgres store, for tests. Each method body that changes data has no
// await after its checks, so it acts like one transaction.
export function createMemoryOrderStore({ customers = new Map() } = {}) {
  const orders = new Map();
  const keys = new Map();
  const tokens = new Map();
  const feedbacks = new Map();
  const history = [];
  const historyTimes = []; // same index as history
  let lastBill = 0;
  const copy = (o) => structuredClone(o);

  return {
    history,
    all: () => [...orders.values()].map(copy),

    setCustomer(id, { name, phone }) {
      customers.set(id, { id, name, phone });
    },

    async findByIdempotencyKey(customerId, key) {
      await Promise.resolve();
      const id = keys.get(`${customerId}|${key}`);
      return id ? copy(orders.get(id)) : null;
    },

    async countOpenOrders(businessDate) {
      await Promise.resolve();
      return [...orders.values()].filter(
        (o) => o.businessDate === businessDate && OPEN_STATUSES.includes(o.status),
      ).length;
    },

    async createOrder(d) {
      await Promise.resolve();
      const keyId = `${d.customerId}|${d.idempotencyKey}`;
      if (keys.has(keyId)) return { order: copy(orders.get(keys.get(keyId))), replayed: true };

      const tokenNo = (tokens.get(d.businessDate) ?? 0) + 1;
      tokens.set(d.businessDate, tokenNo);
      lastBill += 1;

      const order = {
        id: randomUUID(),
        customerId: d.customerId,
        businessDate: d.businessDate,
        tokenNo,
        billNo: lastBill,
        status: 'placed',
        subtotal: d.subtotal,
        gstTotal: d.gstTotal,
        grandTotal: d.grandTotal,
        pricesIncludeGst: d.pricesIncludeGst,
        etaMinutes: d.etaMinutes,
        estimatedReadyAt: d.estimatedReadyAt.toISOString(),
        paymentStatus: 'unpaid',
        paidAt: null,
        cancelReason: null,
        cancelledBy: null,
        placedAt: d.placedAt.toISOString(),
        acceptedAt: null,
        preparingAt: null,
        readyAt: null,
        completedAt: null,
        cancelledAt: null,
        items: d.lines.map((l) => ({ id: randomUUID(), ...l })),
      };
      orders.set(order.id, order);
      keys.set(keyId, order.id);
      history.push({
        orderId: order.id,
        from: null,
        to: 'placed',
        actorType: 'customer',
        actorId: d.customerId,
        reason: null,
      });
      historyTimes.push(d.placedAt.toISOString());
      return { order: copy(order), replayed: false };
    },

    async getOrder(orderId) {
      await Promise.resolve();
      return orders.has(orderId) ? copy(orders.get(orderId)) : null;
    },

    async listOrders({
      customerId = null,
      statuses = null,
      businessDate = null,
      sort = 'newest',
      limit,
      offset = 0,
      withCustomer = false,
    }) {
      await Promise.resolve();
      const dir = sort === 'oldest' ? 1 : -1;
      const byTime = (a, b) => (a.placedAt < b.placedAt ? -1 : a.placedAt > b.placedAt ? 1 : 0);
      const rows = [...orders.values()]
        .filter(
          (o) =>
            (!customerId || o.customerId === customerId) &&
            (!statuses || statuses.includes(o.status)) &&
            (!businessDate || o.businessDate === businessDate),
        )
        .sort((a, b) => dir * (byTime(a, b) || a.billNo - b.billNo))
        .slice(offset, offset + limit)
        .map(copy);
      if (withCustomer) {
        for (const o of rows) o.customer = customers.get(o.customerId) ?? null;
      }
      return rows;
    },

    async getOrderDetail(orderId) {
      await Promise.resolve();
      if (!orders.has(orderId)) return null;
      const order = copy(orders.get(orderId));
      order.customer = customers.get(order.customerId) ?? null;
      return order;
    },

    async getHistory(orderId) {
      await Promise.resolve();
      return history.flatMap((h, i) =>
        h.orderId === orderId
          ? [
              {
                from: h.from,
                to: h.to,
                actorType: h.actorType,
                actorId: h.actorId,
                reason: h.reason,
                at: historyTimes[i],
              },
            ]
          : [],
      );
    },

    async getFeedback(orderId) {
      await Promise.resolve();
      return feedbacks.has(orderId) ? copy(feedbacks.get(orderId)) : null;
    },

    async createFeedback({ orderId, rating, category, comment }) {
      await Promise.resolve();
      if (feedbacks.has(orderId)) throw feedbackExists();
      const feedback = {
        id: randomUUID(),
        orderId,
        rating,
        category,
        comment,
        createdAt: new Date().toISOString(),
      };
      feedbacks.set(orderId, feedback);
      return copy(feedback);
    },

    async applyTransition({ orderId, from, to, actorType, actorId, reason, at }) {
      const order = orders.get(orderId);
      if (!order) throw orderNotFound();
      if (order.status !== from) throw orderChanged();
      order.status = to;
      order[STAMP[to]] = at.toISOString();
      if (to === 'cancelled') {
        order.cancelReason = reason;
        order.cancelledBy = actorType;
      }
      history.push({ orderId, from, to, actorType, actorId, reason });
      historyTimes.push(at.toISOString());
      return copy(order);
    },

    async markPaid({ orderId, adminId, at }) {
      const order = orders.get(orderId);
      if (!order) throw orderNotFound();
      if (order.status === 'cancelled') throw orderCancelled();
      if (order.paymentStatus === 'unpaid') {
        order.paymentStatus = 'paid';
        order.paidAt = at.toISOString();
        order.paidBy = adminId;
      }
      return copy(order);
    },
  };
}
