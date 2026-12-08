import { businessDateOf } from '../../utils/businessDate.js';
import { ACTOR } from './orderStateMachine.js';
import { orderNotFound } from './orders.errors.js';

const pageOf = (rows, limit, offset) => ({
  orders: rows.slice(0, limit),
  limit,
  offset,
  hasMore: rows.length > limit,
});

// Ties the HTTP layer to the engine and the store. The ownership rules live here.
export function createOrdersService({ engine, store, now = () => new Date() }) {
  return {
    // ---------- customer ----------
    placeOrder(customerId, body) {
      return engine.placeOrder({ ...body, customerId });
    },

    async getCustomerOrder(customerId, orderId) {
      const order = await store.getOrder(orderId);
      if (!order || order.customerId !== customerId) throw orderNotFound();
      return order;
    },

    async listCustomerOrders(customerId, { limit, offset }) {
      // One extra row tells us whether another page exists.
      const rows = await store.listOrders({
        customerId,
        sort: 'newest',
        limit: limit + 1,
        offset,
      });
      return pageOf(rows, limit, offset);
    },

    cancelOrder(customerId, orderId, reason) {
      return engine.changeStatus({
        orderId,
        to: 'cancelled',
        actor: { type: ACTOR.CUSTOMER, id: customerId },
        reason: reason ?? null,
      });
    },

    // ---------- staff ----------
    async listStaffOrders({ status = null, date, sort = 'newest', limit, offset }) {
      const businessDate = date === 'all' ? null : (date ?? businessDateOf(now()));
      const rows = await store.listOrders({
        statuses: status,
        businessDate,
        sort,
        limit: limit + 1,
        offset,
        withCustomer: true,
      });
      return { ...pageOf(rows, limit, offset), businessDate };
    },

    async getStaffOrder(orderId) {
      const order = await store.getOrderDetail(orderId);
      if (!order) throw orderNotFound();
      return order;
    },

    changeStatus(adminId, orderId, { status, reason }) {
      return engine.changeStatus({
        orderId,
        to: status,
        actor: { type: ACTOR.ADMIN, id: adminId },
        reason: reason ?? null,
      });
    },

    markPaid(adminId, orderId) {
      return engine.markPaid({ orderId, adminId });
    },
  };
}
