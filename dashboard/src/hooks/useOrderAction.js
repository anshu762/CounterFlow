import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { describeError } from '../lib/errors';
import { mergeOrder, statusPhrase } from '../lib/orderBoard';
import { toast } from '../lib/toast';
import { LIVE_ORDERS_KEY } from './useLiveOrders';

// The order changed under us (another device, or the customer cancelled): reload the board.
const STALE_CODES = new Set(['ORDER_CHANGED', 'INVALID_TRANSITION', 'ORDER_CANCELLED', 'ORDER_NOT_FOUND']);

// One instance per order card, so each card has its own pending and error state.
// variables: { id, kind: 'status' | 'pay', status?, reason? }
export function useOrderAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, kind, status, reason }) => {
      if (kind === 'pay') {
        return (await api.post(`/api/admin/orders/${id}/pay`, {})).data.order;
      }
      const body = reason ? { status, reason } : { status };
      return (await api.post(`/api/admin/orders/${id}/status`, body)).data.order;
    },
    onSuccess: (order, vars) => {
      if (order) qc.setQueryData(LIVE_ORDERS_KEY, (old) => mergeOrder(old, order));
      if (!order) toast.success('Order updated.');
      else if (vars.kind === 'pay') toast.success(`Order #${order.tokenNo} marked paid.`);
      else toast.success(`Order #${order.tokenNo} is now ${statusPhrase(order.status)}.`);
      qc.invalidateQueries({ queryKey: LIVE_ORDERS_KEY });
    },
    onError: (err) => {
      const info = describeError(err);
      toast.error(info.message);
      if (STALE_CODES.has(info.code)) qc.invalidateQueries({ queryKey: LIVE_ORDERS_KEY });
    },
  });
}