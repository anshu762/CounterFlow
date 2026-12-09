import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ACTIVE_STATUS_QUERY, POLL_MS } from '../lib/orderBoard';

export const LIVE_ORDERS_KEY = ['live-orders'];

// date=all: an order placed before midnight must stay on the board until it is finished.
export function useLiveOrders() {
  return useQuery({
    queryKey: LIVE_ORDERS_KEY,
    queryFn: async () =>
      (
        await api.get('/api/admin/orders', {
          params: { status: ACTIVE_STATUS_QUERY, date: 'all', sort: 'oldest', limit: 100 },
        })
      ).data,
    staleTime: 0,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
}