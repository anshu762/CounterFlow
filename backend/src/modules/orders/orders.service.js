import { businessDateOf } from '../../utils/businessDate.js';
import { ACTOR } from './orderStateMachine.js';
import {
  cafeSettingsMissing,
  feedbackNotAllowed,
  invoiceNotAvailable,
  orderNotFound,
} from './orders.errors.js';
import { buildInvoice } from './orders.invoice.js';

const pageOf = (rows, limit, offset) => ({
  orders: rows.slice(0, limit),
  limit,
  offset,
  hasMore: rows.length > limit,
});

// Ties the HTTP layer to the engine and the store. The ownership rules live here.
export function createOrdersService({ engine, store, settingsStore, now = () => new Date() }) {
  // Someone else's order looks exactly like an order that does not exist.
  async function ownedOrder(customerId, orderId) {
    const order = await store.getOrder(orderId);
    if (!order || order.customerId !== customerId) throw orderNotFound();
    return order;
  }

  return {
    // ---------- customer ----------
    placeOrder(customerId, body) {
      return engine.placeOrder({ ...body, customerId });
    },

    getCustomerOrder(customerId, orderId) {
      return ownedOrder(customerId, orderId);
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

    async getInvoice(customerId, orderId) {
      const order = await ownedOrder(customerId, orderId);
      if (order.status === 'cancelled') throw invoiceNotAvailable();
      const cafe = await settingsStore.get();
      if (!cafe) throw cafeSettingsMissing();
      return { invoice: buildInvoice({ order, cafe }) };
    },

    async submitFeedback(customerId, orderId, { rating, category, comment }) {
      const order = await ownedOrder(customerId, orderId);
      if (order.status !== 'completed') throw feedbackNotAllowed();
      // A second call hits the unique index on order_id and becomes FEEDBACK_EXISTS.
      return store.createFeedback({ orderId, customerId, rating, category, comment });
    },

    async getCustomerFeedback(customerId, orderId) {
      await ownedOrder(customerId, orderId);
      return store.getFeedback(orderId);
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
      const [order, history, feedback] = await Promise.all([
        store.getOrderDetail(orderId),
        store.getHistory(orderId),
        store.getFeedback(orderId),
      ]);
      if (!order) throw orderNotFound();
      return { ...order, history, feedback };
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
