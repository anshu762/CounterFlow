import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { describeError } from '../lib/errors';
import { toast } from '../lib/toast';
import { useSettings } from './useSettings';

// Same endpoint and cache updates as the Settings page card, for the board header.
export function useAcceptingOrders() {
  const qc = useQueryClient();
  // Re-read every 15s so a change made on another device shows up here.
  const settingsQ = useSettings({ refetchInterval: 15_000 });
  const mutation = useMutation({
    mutationFn: async (acceptingOrders) => {
      await api.patch('/api/settings/accepting-orders', { acceptingOrders });
      return acceptingOrders;
    },
    onSuccess: (value) => {
      qc.setQueryData(['settings'], (old) => (old ? { ...old, acceptingOrders: value } : old));
      qc.setQueryData(['cafe'], (old) => (old ? { ...old, acceptingOrders: value } : old));
      toast.success(value ? 'Now accepting orders.' : 'Orders paused. Customers cannot order.');
    },
    onError: (err) => toast.error(describeError(err).message),
  });
  return {
    ready: Boolean(settingsQ.data),
    accepting: Boolean(settingsQ.data?.acceptingOrders),
    pending: mutation.isPending,
    set: mutation.mutate,
  };
}