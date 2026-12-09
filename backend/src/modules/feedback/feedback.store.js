// The order-by text comes from this fixed map, never from user input.
const ORDER_BY = {
  newest: 'f.created_at desc, f.feedback_id desc',
  oldest: 'f.created_at asc, f.feedback_id asc',
  lowest: 'f.rating asc, f.created_at desc, f.feedback_id desc',
  highest: 'f.rating desc, f.created_at desc, f.feedback_id desc',
};

export function createPgFeedbackStore(pool) {
  return {
    async listFeedback({ rating, category, sort, limit, offset }) {
      const orderBy = ORDER_BY[sort] ?? ORDER_BY.newest;
      const { rows } = await pool.query(
        `select f.feedback_id, f.order_id, f.rating, f.category, f.comment, f.created_at,
                o.token_no, o.business_date::text as business_date, o.status,
                c.customer_id, c.name as customer_name
           from feedback f
           join orders o on o.order_id = f.order_id
           join customers c on c.customer_id = f.customer_id
          where ($1::int is null or f.rating = $1::int)
            and ($2::text is null or f.category = $2::text)
          order by ${orderBy}
          limit $3 offset $4`,
        [rating, category, limit, offset],
      );
      return rows;
    },

    // One small grouped result; the service turns it into totals and averages.
    async countByGroup() {
      const { rows } = await pool.query(
        `select rating, category, count(*)::int as count
           from feedback
          group by rating, category`,
      );
      return rows;
    },
  };
}
