import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export const STAFF_KEY = ['staff'];

export function useStaffList() {
  return useQuery({
    queryKey: STAFF_KEY,
    queryFn: async () => {
      const { data } = await api.get('/api/users');
      return Array.isArray(data?.users) ? data.users : [];
    },
  });
}

// Refetch the list after every attempt, even a failed one (the list may be stale).
function useRefreshingMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

export function useCreateStaff() {
  return useRefreshingMutation(async (payload) => {
    const { data } = await api.post('/api/users', payload);
    return data.user;
  });
}

export function useUpdateStaff() {
  return useRefreshingMutation(async ({ id, patch }) => {
    const { data } = await api.patch(`/api/users/${id}`, patch);
    return data.user;
  });
}

export function useResetStaffPassword() {
  return useRefreshingMutation(async ({ id, newPassword }) => {
    await api.post(`/api/users/${id}/reset-password`, { newPassword });
  });
}