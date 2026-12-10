import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { indiaToday, WALKIN_TILE_POLL_MS } from '../lib/walkinToday';

// The current India date; re-checked every minute so the card rolls over at midnight.
function useIndiaToday() {
  const [today, setToday] = useState(() => indiaToday());
  useEffect(() => {
    const id = setInterval(() => setToday(indiaToday()), 60000);
    return () => clearInterval(id);
  }, []);
  return today;
}

// The key starts with 'walkin', so saving or deleting a bill refreshes it too.
export function useWalkinToday() {
  const date = useIndiaToday();
  const query = useQuery({
    queryKey: ['walkin', 'overview-today', date],
    queryFn: async ({ signal }) => {
      const { data } = await api.get('/api/admin/walkin/summary', {
        params: { date },
        signal,
      });
      return data.summary;
    },
    refetchInterval: WALKIN_TILE_POLL_MS,
    staleTime: 10000,
  });
  return { date, query };
}