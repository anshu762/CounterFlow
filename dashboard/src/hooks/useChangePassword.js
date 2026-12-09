import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { sessionPatch } from '../lib/account';
import { useSession } from '../lib/session';
import { refreshTokenStore } from '../lib/storage';

export function useChangePassword() {
  return useMutation({
    mutationFn: async ({ currentPassword, newPassword }) => {
      const { data } = await api.post('/api/auth/change-password', {
        currentPassword,
        newPassword,
      });
      return data;
    },
    onSuccess: (data) => {
      if (data?.refreshToken) refreshTokenStore.set(data.refreshToken);
      if (data?.accessToken) useSession.setState(sessionPatch(data));
    },
  });
}