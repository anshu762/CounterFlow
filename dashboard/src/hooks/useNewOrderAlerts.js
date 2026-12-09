import { useEffect, useRef } from 'react';
import { playChime } from '../lib/chime';
import { markFresh } from '../lib/freshOrders';
import { findNewPlaced } from '../lib/orderBoard';
import { toast } from '../lib/toast';

// The first list we see only seeds the "already known" set, so opening the board
// never beeps for orders that were already there.
export function useNewOrderAlerts(orders) {
  const seen = useRef(null);
  useEffect(() => {
    if (!orders) return;
    const { fresh, nextSeen } = findNewPlaced(seen.current, orders);
    seen.current = nextSeen;
    if (fresh.length === 0) return;
    markFresh(fresh.map((o) => o.id));
    playChime();
    toast.info(
      fresh.length === 1 ? `New order #${fresh[0].tokenNo}` : `${fresh.length} new orders`,
    );
  }, [orders]);
}