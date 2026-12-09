import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { OVERVIEW_POLL_MS } from '../lib/overview';

export const TODAY_KEY = ['overview-today'];

export function useTodaySummary() {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: async () => {
      const { data } = await api.get('/api/admin/overview/today');
      return data.summary;
    },
    refetchInterval: OVERVIEW_POLL_MS,
    refetchIntervalInBackground: false,
  });
}