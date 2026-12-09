import { validatePassword } from './staff';

export function validateChangePassword({ current, next, confirm }) {
  const errors = {};
  if (!current) errors.currentPassword = 'Enter your current password';
  const weak = validatePassword(next);
  if (weak) errors.newPassword = weak;
  else if (next === current) errors.newPassword = 'The new password must be different';
  if (confirm !== next) errors.confirm = 'Passwords do not match';
  return errors;
}

// Turns the /api/auth/change-password response into a patch for the session store.
export function sessionPatch(data) {
  const patch = { status: 'authed', accessToken: data.accessToken };
  if (data.user) {
    patch.user = data.user;
    if (data.user.role) patch.role = data.user.role;
  }
  return patch;
}