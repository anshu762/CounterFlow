const ORDERS_SQL = `
  SELECT
    (count(*))::int AS total,
    (count(*) FILTER (WHERE status = 'placed'))::int AS placed,
    (count(*) FILTER (WHERE status = 'accepted'))::int AS accepted,
    (count(*) FILTER (WHERE status = 'preparing'))::int AS preparing,
    (count(*) FILTER (WHERE status = 'ready'))::int AS ready,
    (count(*) FILTER (WHERE status = 'completed'))::int AS completed,
    (count(*) FILTER (WHERE status = 'cancelled'))::int AS cancelled,
    (COALESCE(sum(grand_total) FILTER (WHERE status <> 'cancelled'), 0))::float8 AS sales,
    (COALESCE(sum(grand_total) FILTER (
      WHERE status <> 'cancelled' AND payment_status = 'paid'
    ), 0))::float8 AS collected,
    (avg(extract(epoch FROM (ready_at - placed_at)) / 60) FILTER (
      WHERE status <> 'cancelled' AND ready_at IS NOT NULL
    ))::float8 AS prep_minutes
  FROM orders
  WHERE business_date = $1
`;

const FEEDBACK_SQL = `
  SELECT
    (count(*))::int AS count,
    (avg(f.rating))::float8 AS average
  FROM feedback f
  JOIN orders o ON o.order_id = f.order_id
  WHERE o.business_date = $1
`;

export function createPgOverviewStore(pool) {
  return {
    // Two small sequential queries on purpose (the pool is small).
    async daySummary(businessDate) {
      const orders = await pool.query(ORDERS_SQL, [businessDate]);
      const feedback = await pool.query(FEEDBACK_SQL, [businessDate]);
      return { orders: orders.rows[0] ?? {}, feedback: feedback.rows[0] ?? {} };
    },
  };
}
