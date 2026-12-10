import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const BASE = '/api/admin/walkin';
export const WALKIN_KEY = ['walkin'];

const clean = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  );

export function useWalkinStatus() {
  return useQuery({
    queryKey: [...WALKIN_KEY, 'status'],
    queryFn: async () => (await api.get(`${BASE}/status`)).data,
    staleTime: 5 * 60 * 1000,
  });
}

export function useWalkinSummary(date) {
  return useQuery({
    queryKey: [...WALKIN_KEY, 'summary', date],
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/summary`, { params: clean({ date }) });
      return data.summary;
    },
  });
}

export function useWalkinBills(filters, limit) {
  const params = clean({ ...filters, limit });
  return useQuery({
    queryKey: [...WALKIN_KEY, 'bills', params],
    queryFn: async () => (await api.get(`${BASE}/bills`, { params })).data,
    placeholderData: keepPreviousData,
  });
}

export function useWalkinBill(id) {
  return useQuery({
    queryKey: [...WALKIN_KEY, 'bill', id],
    enabled: Boolean(id),
    queryFn: async () => (await api.get(`${BASE}/bills/${id}`)).data.bill,
    retry: (count, error) => error?.response?.status !== 404 && count < 2,
  });
}

// Sends the photo as raw bytes. Returns { image, draft, warnings, extraction }. Saves nothing.
export function useExtractBill() {
  return useMutation({
    mutationFn: async ({ file, type }) =>
      (
        await api.post(`${BASE}/extract`, file, {
          headers: { 'Content-Type': type },
          timeout: 90000,
        })
      ).data,
  });
}

export function useSaveBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => (await api.post(`${BASE}/bills`, payload)).data.bill,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WALKIN_KEY }),
  });
}

export function useDeleteBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id) => (await api.delete(`${BASE}/bills/${id}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WALKIN_KEY }),
  });
}