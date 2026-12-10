import { buildSummaries } from '../../src/modules/analytics/analytics.compute.js';

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Same contract as createPgAnalyticsStore, backed by arrays. `source` is the live raw data:
// change it between runs to simulate a deleted bill or a new order.
export function createMemoryAnalyticsStore(initial = {}) {
  const source = {
    orders: [],
    orderItems: [],
    walkinBills: [],
    walkinItems: [],
    feedback: [],
    menuItems: [],
    ...initial,
  };
  const tables = { daily: [], hourly: [], items: [], feedback: [] };
  const state = {
    calls: [],
    lockedElsewhere: false,
    gate: null,
    failWith: null,
    computedAt: '2026-03-10T00:00:00.000Z',
  };
  const within = (from, to) => (row) => row.date >= from && row.date <= to;

  return {
    source,
    tables,
    state,

    async recompute(range, build = buildSummaries) {
      state.calls.push({ ...range });
      if (state.failWith) throw state.failWith;
      if (state.lockedElsewhere) return { ok: false };
      if (state.gate) await state.gate;
      const built = build({ ...range, ...structuredClone(source) });
      const outside = (row) => !within(range.from, range.to)(row);
      tables.daily = tables.daily
        .filter(outside)
        .concat(built.daily.map((row) => ({ ...row, computedAt: state.computedAt })));
      tables.hourly = tables.hourly.filter(outside).concat(built.hourly);
      tables.items = tables.items.filter(outside).concat(built.items);
      tables.feedback = tables.feedback.filter(outside).concat(built.feedback);
      return {
        ok: true,
        counts: {
          daily: built.daily.length,
          hourly: built.hourly.length,
          items: built.items.length,
          feedback: built.feedback.length,
        },
      };
    },

    async dailyRows(from, to) {
      return tables.daily.filter(within(from, to)).sort((a, b) => byString(a.date, b.date));
    },

    async hourlyRows(from, to) {
      const map = new Map();
      for (const row of tables.hourly.filter(within(from, to))) {
        const acc = map.get(row.hour) ?? {
          hour: row.hour,
          appRevenue: 0,
          appOrders: 0,
          walkinRevenue: 0,
          walkinBills: 0,
        };
        acc.appRevenue += row.appRevenue;
        acc.appOrders += row.appOrders;
        acc.walkinRevenue += row.walkinRevenue;
        acc.walkinBills += row.walkinBills;
        map.set(row.hour, acc);
      }
      return [...map.values()].sort((a, b) => a.hour - b.hour);
    },

    async itemRows(from, to) {
      const map = new Map();
      const rows = tables.items.filter(within(from, to)).sort((a, b) => byString(a.date, b.date));
      for (const row of rows) {
        const acc = map.get(row.itemKey) ?? {
          key: row.itemKey,
          appQty: 0,
          appRevenue: 0,
          walkinQty: 0,
          walkinRevenue: 0,
        };
        acc.name = row.name;
        acc.category = row.category;
        acc.appQty += row.appQty;
        acc.appRevenue += row.appRevenue;
        acc.walkinQty += row.walkinQty;
        acc.walkinRevenue += row.walkinRevenue;
        map.set(row.itemKey, acc);
      }
      return [...map.values()];
    },

    async feedbackRows(from, to) {
      return tables.feedback
        .filter(within(from, to))
        .map((row) => ({ ...row, stars: [...row.stars] }));
    },

    async status() {
      const dates = tables.daily.map((row) => row.date).sort(byString);
      return {
        firstDate: dates[0] ?? null,
        lastDate: dates[dates.length - 1] ?? null,
        days: dates.length,
        lastComputedAt: dates.length > 0 ? state.computedAt : null,
      };
    },

    async earliestSourceDate() {
      const dates = [
        ...source.orders.map((row) => row.businessDate),
        ...source.walkinBills.map((row) => row.billDate),
      ].sort(byString);
      return dates[0] ?? null;
    },
  };
}
