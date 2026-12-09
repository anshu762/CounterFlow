import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { buildHistoryParams, nextOffset } from '../lib/orderHistory';

// filters = { dateMode, pickedDate, status, sort }. Paged with offset; "Load more" fetches the next page.
export function useOrderHistory(filters) {
  const params = buildHistoryParams(filters);
  return useInfiniteQuery({
    queryKey: ['order-history', params],
    enabled: params !== null,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      (await api.get('/api/admin/orders', { params: { ...params, offset: pageParam } })).data,
    getNextPageParam: nextOffset,
    staleTime: 15000,
  });
}

export function useOrderDetail(orderId) {
  return useQuery({
    queryKey: ['order-detail', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => (await api.get(`/api/admin/orders/${orderId}`)).data.order,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}