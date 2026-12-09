import { describe, expect, it } from 'vitest';
import {
  buildCreatePayload,
  formatLastLogin,
  generatePassword,
  hasErrors,
  nextRole,
  normalizeEmail,
  roleLabel,
  sortUsers,
  staffErrorMessage,
  validateCreateStaff,
  validateEmail,
  validateName,
  validatePassword,
} from '../src/lib/staff';

describe('validatePassword', () => {
  it('rejects short passwords', () => {
    expect(validatePassword('Abc123')).toBe('Use at least 10 characters');
  });
  it('rejects passwords over 72 characters', () => {
    expect(validatePassword('a1'.repeat(37))).toBe('Use at most 72 characters');
  });
  it('needs a letter', () => {
    expect(validatePassword('1234567890')).toBe('Include at least one letter');
  });
  it('needs a number', () => {
    expect(validatePassword('abcdefghij')).toBe('Include at least one number');
  });
  it('accepts a valid password', () => {
    expect(validatePassword('Brew0Coffee9')).toBe('');
  });
});

describe('validateName', () => {
  it('rejects blank and one-character names', () => {
    expect(validateName('')).toBe('Enter a name (at least 2 characters)');
    expect(validateName('  A ')).toBe('Enter a name (at least 2 characters)');
  });
  it('rejects names over 80 characters', () => {
    expect(validateName('a'.repeat(81))).toBe('Use at most 80 characters');
  });
  it('accepts a trimmed name', () => {
    expect(validateName('  Asha  ')).toBe('');
  });
});

describe('validateEmail and normalizeEmail', () => {
  it('rejects malformed addresses', () => {
    expect(validateEmail('nope')).toBe('Enter a valid email address');
    expect(validateEmail('a@b')).toBe('Enter a valid email address');
    expect(validateEmail('a b@c.com')).toBe('Enter a valid email address');
  });
  it('accepts a normal address', () => {
    expect(validateEmail(' Owner@Example.com ')).toBe('');
  });
  it('trims and lowercases', () => {
    expect(normalizeEmail(' Owner@Example.COM ')).toBe('owner@example.com');
  });
});

describe('validateCreateStaff', () => {
  const valid = {
    name: 'Asha',
    email: 'asha@example.com',
    role: 'staff',
    password: 'Brew0Coffee9',
  };

  it('reports only the bad fields', () => {
    const errors = validateCreateStaff({
      name: '',
      email: 'x',
      role: 'admin',
      password: 'short',
    });
    expect(Object.keys(errors).sort()).toEqual(['email', 'name', 'password', 'role']);
    expect(hasErrors(errors)).toBe(true);
  });
  it('returns no errors for a valid form', () => {
    const errors = validateCreateStaff(valid);
    expect(errors).toEqual({});
    expect(hasErrors(errors)).toBe(false);
  });
  it('rejects an unknown role', () => {
    const errors = validateCreateStaff({ ...valid, role: 'admin' });
    expect(errors.role).toBe('Choose a role');
    expect(Object.keys(errors)).toEqual(['role']);
  });
  it('builds a trimmed, lowercased payload', () => {
    expect(
      buildCreatePayload({
        name: '  Asha ',
        email: ' ASHA@Example.com ',
        role: 'owner',
        password: 'Brew0Coffee9',
      }),
    ).toEqual({
      name: 'Asha',
      email: 'asha@example.com',
      role: 'owner',
      password: 'Brew0Coffee9',
    });
  });
});

describe('staffErrorMessage', () => {
  it('maps known codes', () => {
    expect(staffErrorMessage({ code: 'EMAIL_TAKEN', message: 'x' })).toBe(
      'That email is already in use.',
    );
    expect(staffErrorMessage({ code: 'LAST_OWNER', message: 'x' })).toContain('at least one');
  });
  it('maps a 429 status', () => {
    expect(staffErrorMessage({ status: 429, message: 'x' })).toContain('Too many attempts');
  });
  it('falls back to the server message', () => {
    expect(staffErrorMessage({ status: 400, code: 'WHATEVER', message: 'Bad thing' })).toBe(
      'Bad thing',
    );
  });
  it('falls back to a generic message', () => {
    expect(staffErrorMessage({})).toBe('Something went wrong. Please try again.');
    expect(staffErrorMessage(undefined)).toBe('Something went wrong. Please try again.');
  });
});

describe('sortUsers', () => {
  const users = [
    { id: 'a', name: 'Zed', role: 'staff', isActive: true },
    { id: 'b', name: 'Amy', role: 'staff', isActive: false },
    { id: 'c', name: 'Bob', role: 'owner', isActive: true },
    { id: 'd', name: 'cara', role: 'staff', isActive: true },
  ];

  it('puts active first, then owners, then names', () => {
    expect(sortUsers(users).map((user) => user.id)).toEqual(['c', 'd', 'a', 'b']);
  });
  it('does not change the input', () => {
    const sorted = sortUsers(users);
    expect(sorted).not.toBe(users);
    expect(users.map((user) => user.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('roles', () => {
  it('labels roles', () => {
    expect(roleLabel('owner')).toBe('Owner');
    expect(roleLabel('staff')).toBe('Staff');
    expect(roleLabel(undefined)).toBe('');
  });
  it('flips the role', () => {
    expect(nextRole({ role: 'owner' })).toBe('staff');
    expect(nextRole({ role: 'staff' })).toBe('owner');
  });
});

describe('formatLastLogin', () => {
  it('handles a missing date', () => {
    expect(formatLastLogin(null)).toBe('Never signed in');
  });
  it('handles an invalid date', () => {
    expect(formatLastLogin('nope')).toBe('Unknown');
  });
  it('formats a valid date in India time', () => {
    expect(formatLastLogin('2026-03-05T10:30:00Z')).toMatch(/^Last sign-in .*Mar 2026/);
  });
});

describe('generatePassword', () => {
  it('is valid and the requested length with a fixed random source', () => {
    const password = generatePassword(() => 0);
    expect(password).toHaveLength(14);
    expect(validatePassword(password)).toBe('');
  });
  it('is always valid and distinct with the real random source', () => {
    const seen = new Set();
    for (let i = 0; i < 50; i += 1) {
      const password = generatePassword();
      expect(password).toHaveLength(14);
      expect(validatePassword(password)).toBe('');
      seen.add(password);
    }
    expect(seen.size).toBe(50);
  });
});