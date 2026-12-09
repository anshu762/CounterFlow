import { describe, expect, it } from 'vitest';
import { sessionPatch, validateChangePassword } from '../src/lib/account';

describe('validateChangePassword', () => {
  it('requires a current password and a new one', () => {
    const errors = validateChangePassword({ current: '', next: '', confirm: '' });
    expect(errors.currentPassword).toBe('Enter your current password');
    expect(errors.newPassword).toBe('Use at least 10 characters');
    expect(errors.confirm).toBeUndefined();
  });
  it('rejects a weak new password', () => {
    const errors = validateChangePassword({
      current: 'Old0Password1',
      next: 'short',
      confirm: 'short',
    });
    expect(errors.newPassword).toBe('Use at least 10 characters');
    expect(errors.currentPassword).toBeUndefined();
  });
  it('rejects a new password equal to the current one', () => {
    const errors = validateChangePassword({
      current: 'Brew0Coffee9',
      next: 'Brew0Coffee9',
      confirm: 'Brew0Coffee9',
    });
    expect(errors.newPassword).toBe('The new password must be different');
  });
  it('rejects a mismatched confirmation', () => {
    const errors = validateChangePassword({
      current: 'Old0Password1',
      next: 'Brew0Coffee9',
      confirm: 'Other0Coffee9',
    });
    expect(errors.confirm).toBe('Passwords do not match');
  });
  it('accepts a valid change', () => {
    expect(
      validateChangePassword({
        current: 'Old0Password1',
        next: 'Brew0Coffee9',
        confirm: 'Brew0Coffee9',
      }),
    ).toEqual({});
  });
});

describe('sessionPatch', () => {
  it('adopts the token, user and role', () => {
    const user = { id: 'u1', name: 'Asha', email: 'a@x.com', role: 'owner' };
    expect(sessionPatch({ accessToken: 'tok', user })).toEqual({
      status: 'authed',
      accessToken: 'tok',
      user,
      role: 'owner',
    });
  });
  it('keeps the existing user when the response has none', () => {
    expect(sessionPatch({ accessToken: 'tok' })).toEqual({
      status: 'authed',
      accessToken: 'tok',
    });
  });
});