const SORTERS = {
  newest: (a, b) => b.created_at - a.created_at,
  oldest: (a, b) => a.created_at - b.created_at,
  lowest: (a, b) => a.rating - b.rating || b.created_at - a.created_at,
  highest: (a, b) => b.rating - a.rating || b.created_at - a.created_at,
};

// In-memory twin of the Postgres feedback store. Rows use the same column names as the SQL result.
export function createMemoryFeedbackStore(rows = []) {
  const all = rows.map((r) => ({ ...r }));
  return {
    async listFeedback({ rating, category, sort, limit, offset }) {
      return all
        .filter(
          (r) => (rating === null || r.rating === rating) && (!category || r.category === category),
        )
        .sort(SORTERS[sort] ?? SORTERS.newest)
        .slice(offset, offset + limit)
        .map((r) => ({ ...r }));
    },
    async countByGroup() {
      const groups = new Map();
      for (const r of all) {
        const key = `${r.rating}|${r.category}`;
        const g = groups.get(key) ?? { rating: r.rating, category: r.category, count: 0 };
        g.count += 1;
        groups.set(key, g);
      }
      return [...groups.values()];
    },
  };
}
