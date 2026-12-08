import { OPEN_STATUSES } from './orderStateMachine.js';
import { feedbackExists, orderCancelled, orderChanged, orderNotFound } from './orders.errors.js';
const ORDER_SELECT = `*, to_char(business_date, 'YYYY-MM-DD') as business_date_text`;

const STAMP = {
  accepted: 'accepted_at',
  preparing: 'preparing_at',
  ready: 'ready_at',
  completed: 'completed_at',
  cancelled: 'cancelled_at',
};

const iso = (value) => (value ? new Date(value).toISOString() : null);

const toLine = (r) => ({
  id: r.order_item_id,
  itemId: r.item_id,
  variantId: r.variant_id,
  name: r.name,
  variantLabel: r.variant_label,
  unitPrice: Number(r.unit_price),
  gstPercent: Number(r.gst_percent),
  isVeg: r.is_veg,
  prepTimeMinutes: r.prep_time_minutes,
  quantity: r.quantity,
  lineSubtotal: Number(r.line_subtotal),
  lineGst: Number(r.line_gst),
  lineTotal: Number(r.line_total),
  note: r.note,
});

const toOrder = (r, lineRows) => ({
  id: r.order_id,
  customerId: r.customer_id,
  businessDate: r.business_date_text,
  tokenNo: r.token_no,
  billNo: Number(r.bill_no),
  status: r.status,
  subtotal: Number(r.subtotal),
  gstTotal: Number(r.gst_total),
  grandTotal: Number(r.grand_total),
  pricesIncludeGst: r.prices_include_gst,
  etaMinutes: r.eta_minutes,
  estimatedReadyAt: iso(r.estimated_ready_at),
  paymentStatus: r.payment_status,
  paidAt: iso(r.paid_at),
  cancelReason: r.cancel_reason,
  cancelledBy: r.cancelled_by,
  placedAt: iso(r.placed_at),
  acceptedAt: iso(r.accepted_at),
  preparingAt: iso(r.preparing_at),
  readyAt: iso(r.ready_at),
  completedAt: iso(r.completed_at),
  cancelledAt: iso(r.cancelled_at),
  items: lineRows.map(toLine),
});

const toFeedback = (r) => ({
  id: r.feedback_id,
  orderId: r.order_id,
  rating: r.rating,
  category: r.category,
  comment: r.comment,
  createdAt: iso(r.created_at),
});

const toHistoryEntry = (r) => ({
  from: r.from_status,
  to: r.to_status,
  actorType: r.actor_type,
  actorId: r.actor_id,
  reason: r.reason,
  at: iso(r.created_at),
});

async function fetchOrder(db, orderId) {
  const { rows } = await db.query(`select ${ORDER_SELECT} from orders where order_id = $1`, [
    orderId,
  ]);
  if (!rows[0]) return null;
  const lines = await db.query(
    'select * from order_items where order_id = $1 order by sort_order, created_at',
    [orderId],
  );
  return toOrder(rows[0], lines.rows);
}

// Reads many orders and their items in 2 queries (not one query per order).
async function fetchMany(db, orderIds) {
  if (orderIds.length === 0) return [];
  const orderRows = await db.query(
    `select ${ORDER_SELECT} from orders where order_id = any($1::uuid[])`,
    [orderIds],
  );
  const lineRows = await db.query(
    'select * from order_items where order_id = any($1::uuid[]) order by sort_order, created_at',
    [orderIds],
  );
  const linesByOrder = new Map();
  for (const line of lineRows.rows) {
    if (!linesByOrder.has(line.order_id)) linesByOrder.set(line.order_id, []);
    linesByOrder.get(line.order_id).push(line);
  }
  const byId = new Map(
    orderRows.rows.map((r) => [r.order_id, toOrder(r, linesByOrder.get(r.order_id) ?? [])]),
  );
  return orderIds.map((id) => byId.get(id)).filter(Boolean);
}

async function attachCustomers(db, orders) {
  const ids = [...new Set(orders.map((o) => o.customerId))];
  if (ids.length === 0) return orders;
  const { rows } = await db.query(
    'select customer_id, name, phone from customers where customer_id = any($1::uuid[])',
    [ids],
  );
  const byId = new Map(
    rows.map((r) => [r.customer_id, { id: r.customer_id, name: r.name, phone: r.phone }]),
  );
  for (const order of orders) order.customer = byId.get(order.customerId) ?? null;
  return orders;
}

async function inTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export function createPgOrderStore(pool) {
  const store = {
    async findByIdempotencyKey(customerId, key) {
      const { rows } = await pool.query(
        'select order_id from orders where customer_id = $1 and idempotency_key = $2',
        [customerId, key],
      );
      return rows[0] ? fetchOrder(pool, rows[0].order_id) : null;
    },

    async countOpenOrders(businessDate) {
      const { rows } = await pool.query(
        `select count(*)::int as n from orders
         where business_date = $1::date and status = any($2::text[])`,
        [businessDate, OPEN_STATUSES],
      );
      return rows[0].n;
    },

    // Token and bill number are taken INSIDE this transaction. A rollback gives them back.
    // The whole create is ONE statement, so the token and bill locks are held for a single
    // round trip. If any part fails, the whole statement rolls back and the numbers are returned.
    async createOrder(d) {
      const linesJson = JSON.stringify(
        d.lines.map((l, index) => ({
          item_id: l.itemId,
          variant_id: l.variantId,
          name: l.name,
          variant_label: l.variantLabel,
          unit_price: l.unitPrice,
          gst_percent: l.gstPercent,
          is_veg: l.isVeg,
          prep_time_minutes: l.prepTimeMinutes,
          quantity: l.quantity,
          line_subtotal: l.lineSubtotal,
          line_gst: l.lineGst,
          line_total: l.lineTotal,
          note: l.note,
          sort_order: index,
        })),
      );

      try {
        const { rows } = await pool.query(
          `with t as materialized (
             select next_token_no($1::date) as n
           ),
           b as materialized (
             select next_bill_no() as n from t
           ),
           o as (
             insert into orders
               (customer_id, business_date, token_no, bill_no, subtotal, gst_total, grand_total,
                prices_include_gst, eta_minutes, estimated_ready_at, idempotency_key, placed_at)
             select $2::uuid, $1::date, t.n, b.n, $3::numeric, $4::numeric, $5::numeric,
                    $6::boolean, $7::int, $8::timestamptz, $9::text, $10::timestamptz
             from t, b
             returning order_id
           ),
           i as (
             insert into order_items
               (order_id, item_id, variant_id, name, variant_label, unit_price, gst_percent,
                is_veg, prep_time_minutes, quantity, line_subtotal, line_gst, line_total,
                note, sort_order)
             select o.order_id, x.item_id, x.variant_id, x.name, x.variant_label, x.unit_price,
                    x.gst_percent, x.is_veg, x.prep_time_minutes, x.quantity, x.line_subtotal,
                    x.line_gst, x.line_total, x.note, x.sort_order
             from o,
                  jsonb_to_recordset($11::jsonb) as x(
                    item_id uuid, variant_id uuid, name text, variant_label text,
                    unit_price numeric, gst_percent numeric, is_veg boolean,
                    prep_time_minutes int, quantity int, line_subtotal numeric,
                    line_gst numeric, line_total numeric, note text, sort_order int)
           ),
           h as (
             insert into order_status_history (order_id, from_status, to_status, actor_type, actor_id)
             select o.order_id, null, 'placed', 'customer', $2::uuid from o
           )
           select order_id from o`,
          [
            d.businessDate,
            d.customerId,
            d.subtotal,
            d.gstTotal,
            d.grandTotal,
            d.pricesIncludeGst,
            d.etaMinutes,
            d.estimatedReadyAt,
            d.idempotencyKey,
            d.placedAt,
            linesJson,
          ],
        );
        // Read the finished order back AFTER the counter locks are released.
        const order = await fetchOrder(pool, rows[0].order_id);
        return { order, replayed: false };
      } catch (err) {
        // Two identical requests raced: the second one returns the first one's order.
        if (err?.code === '23505' && err.constraint === 'orders_idempotency_uq') {
          const existing = await store.findByIdempotencyKey(d.customerId, d.idempotencyKey);
          if (existing) return { order: existing, replayed: true };
        }
        throw err;
      }
    },

    async getOrder(orderId) {
      return fetchOrder(pool, orderId);
    },

    // Newest-first or oldest-first, with optional filters. The caller asks for limit + 1.
    async listOrders({
      customerId = null,
      statuses = null,
      businessDate = null,
      sort = 'newest',
      limit,
      offset = 0,
      withCustomer = false,
    }) {
      const dir = sort === 'oldest' ? 'asc' : 'desc';
      const { rows } = await pool.query(
        `select order_id from orders
         where ($1::uuid is null or customer_id = $1::uuid)
           and ($2::text[] is null or status = any($2::text[]))
           and ($3::date is null or business_date = $3::date)
         order by placed_at ${dir}, bill_no ${dir}
         limit $4 offset $5`,
        [customerId, statuses, businessDate, limit, offset],
      );
      const orders = await fetchMany(
        pool,
        rows.map((r) => r.order_id),
      );
      if (withCustomer) await attachCustomers(pool, orders);
      return orders;
    },

    async getOrderDetail(orderId) {
      const order = await fetchOrder(pool, orderId);
      if (!order) return null;
      await attachCustomers(pool, [order]);
      return order;
    },

    // Oldest first. Rows are never updated, so history_id is the true order.
    async getHistory(orderId) {
      const { rows } = await pool.query(
        `select from_status, to_status, actor_type, actor_id, reason, created_at
           from order_status_history where order_id = $1 order by history_id`,
        [orderId],
      );
      return rows.map(toHistoryEntry);
    },

    async getFeedback(orderId) {
      const { rows } = await pool.query(
        `select feedback_id, order_id, rating, category, comment, created_at
           from feedback where order_id = $1`,
        [orderId],
      );
      return rows[0] ? toFeedback(rows[0]) : null;
    },

    // The unique index on order_id stops a second rating. The (order_id, customer_id) foreign
    // key stops a rating from anyone but the customer who placed the order.
    async createFeedback({ orderId, customerId, rating, category, comment }) {
      try {
        const { rows } = await pool.query(
          `insert into feedback (order_id, customer_id, rating, category, comment)
           values ($1, $2, $3, $4, $5)
           returning feedback_id, order_id, rating, category, comment, created_at`,
          [orderId, customerId, rating, category, comment],
        );
        return toFeedback(rows[0]);
      } catch (err) {
        if (err?.code === '23505') throw feedbackExists();
        throw err;
      }
    },

    // The "and status = from" guard means two staff members cannot both apply the same change.
    async applyTransition({ orderId, from, to, actorType, actorId, reason, at }) {
      return inTransaction(pool, async (c) => {
        const sets = ['status = $3', `${STAMP[to]} = $4`];
        const params = [orderId, from, to, at];
        if (to === 'cancelled') {
          params.push(reason, actorType);
          sets.push('cancel_reason = $5', 'cancelled_by = $6');
        }
        const { rowCount } = await c.query(
          `update orders set ${sets.join(', ')} where order_id = $1 and status = $2`,
          params,
        );
        if (!rowCount) throw orderChanged();
        await c.query(
          `insert into order_status_history (order_id, from_status, to_status, actor_type, actor_id, reason)
           values ($1, $2, $3, $4, $5, $6)`,
          [orderId, from, to, actorType, actorId, reason],
        );
        return fetchOrder(c, orderId);
      });
    },

    async markPaid({ orderId, adminId, at }) {
      const { rowCount } = await pool.query(
        `update orders set payment_status = 'paid', paid_at = $2, paid_by = $3
         where order_id = $1 and status <> 'cancelled' and payment_status = 'unpaid'`,
        [orderId, at, adminId],
      );
      const order = await fetchOrder(pool, orderId);
      if (!order) throw orderNotFound();
      if (!rowCount && order.status === 'cancelled') throw orderCancelled();
      return order;
    },
  };
  return store;
}
