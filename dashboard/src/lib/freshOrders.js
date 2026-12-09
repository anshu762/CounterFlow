import { create } from 'zustand';

// ids of orders that just arrived; the board highlights them for a few seconds.
export const useFreshOrders = create(() => ({ ids: {} }));

export function markFresh(ids, ms = 15000) {
  useFreshOrders.setState((s) => {
    const next = { ...s.ids };
    for (const id of ids) next[id] = true;
    return { ids: next };
  });
  setTimeout(() => {
    useFreshOrders.setState((s) => {
      const next = { ...s.ids };
      for (const id of ids) delete next[id];
      return { ids: next };
    });
  }, ms);
}