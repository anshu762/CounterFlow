import { FEEDBACK_CATEGORIES } from '../orders/orders.schemas.js';

const round2 = (n) => Math.round(n * 100) / 100;

const toItem = (r) => ({
  id: r.feedback_id,
  orderId: r.order_id,
  rating: r.rating,
  category: r.category,
  comment: r.comment ?? null,
  createdAt: r.created_at,
  order: { tokenNo: r.token_no, businessDate: r.business_date, status: r.status },
  customer: { id: r.customer_id, name: r.customer_name },
});

// groups: [{ rating, category, count }]
export function summarize(groups) {
  const distribution = [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 0 }));
  const categories = new Map(
    FEEDBACK_CATEGORIES.map((c) => [c, { category: c, count: 0, sum: 0 }]),
  );
  let total = 0;
  let sum = 0;
  for (const g of groups) {
    const count = Number(g.count);
    const rating = Number(g.rating);
    total += count;
    sum += rating * count;
    const bucket = distribution.find((d) => d.rating === rating);
    if (bucket) bucket.count += count;
    const cat = categories.get(g.category);
    if (cat) {
      cat.count += count;
      cat.sum += rating * count;
    }
  }
  return {
    total,
    average: total > 0 ? round2(sum / total) : null,
    distribution,
    categories: [...categories.values()].map((c) => ({
      category: c.category,
      count: c.count,
      average: c.count > 0 ? round2(c.sum / c.count) : null,
    })),
  };
}

export function createFeedbackService({ store }) {
  async function list({ limit, offset, rating, category, sort }) {
    // Fetch one extra row to know whether another page exists.
    const rows = await store.listFeedback({
      rating: rating ?? null,
      category: category ?? null,
      sort,
      limit: limit + 1,
      offset,
    });
    return {
      feedback: rows.slice(0, limit).map(toItem),
      limit,
      offset,
      hasMore: rows.length > limit,
    };
  }

  async function summary() {
    return summarize(await store.countByGroup());
  }

  return { list, summary };
}
