import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { buildFeedbackParams, nextOffset } from '../lib/feedback';

export function useFeedbackSummary() {
  return useQuery({
    queryKey: ['feedback-summary'],
    queryFn: async () => (await api.get('/api/admin/feedback/summary')).data,
    staleTime: 15000,
  });
}

// filters = { rating, category, sort }. Offset paging; "Load more" fetches the next page.
export function useFeedbackList(filters) {
  const params = buildFeedbackParams(filters);
  return useInfiniteQuery({
    queryKey: ['feedback-list', params],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      (await api.get('/api/admin/feedback', { params: { ...params, offset: pageParam } })).data,
    getNextPageParam: nextOffset,
    staleTime: 15000,
  });
}