import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const BASE = '/api/admin/analytics';
export const ANALYTICS_KEY = ['analytics'];

// One call returns everything the page draws. The previous result stays on screen
// (dimmed) while a new range loads, so switching periods never flashes empty.
export function useAnalyticsReport({ from, to, group }) {
  return useQuery({
    queryKey: [...ANALYTICS_KEY, 'report', from, to, group],
    queryFn: async ({ signal }) => {
      const { data } = await api.get(`${BASE}/report`, { params: { from, to, group }, signal });
      return data.report;
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useAnalyticsStatus(enabled = true) {
  return useQuery({
    queryKey: [...ANALYTICS_KEY, 'status'],
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/status`);
      return data.status;
    },
    enabled,
    staleTime: 30_000,
  });
}

// Rebuilds the last 7 days. The server skips it if it ran less than a minute ago.
export function useRefreshAnalytics() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`${BASE}/refresh`, {});
      return data.refresh;
    },
    onSuccess: (result) => {
      if (result?.status === 'done') queryClient.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

// Owner only. Long ranges can take a while, so this call gets a longer timeout.
export function useRecomputeAnalytics() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ from, to }) => {
      const { data } = await api.post(`${BASE}/recompute`, { from, to }, { timeout: 180_000 });
      return data.recompute;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ANALYTICS_KEY }),
  });
}
