export const ROLE_OPTIONS = [
  { value: 'staff', label: 'Staff' },
  { value: 'owner', label: 'Owner' },
];

const VALID_ROLES = ROLE_OPTIONS.map((option) => option.value);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function roleLabel(role) {
  if (role === 'owner') return 'Owner';
  if (role === 'staff') return 'Staff';
  return String(role ?? '');
}

export function nextRole(user) {
  return user.role === 'owner' ? 'staff' : 'owner';
}

export function validatePassword(value) {
  const v = String(value ?? '');
  if (v.length < 10) return 'Use at least 10 characters';
  if (v.length > 72) return 'Use at most 72 characters';
  if (!/\p{L}/u.test(v)) return 'Include at least one letter';
  if (!/[0-9]/.test(v)) return 'Include at least one number';
  return '';
}

export function validateName(value) {
  const v = String(value ?? '').trim();
  if (v.length < 2) return 'Enter a name (at least 2 characters)';
  if (v.length > 80) return 'Use at most 80 characters';
  return '';
}

export function normalizeEmail(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

export function validateEmail(value) {
  const v = normalizeEmail(value);
  if (!EMAIL_RE.test(v) || v.length > 254) return 'Enter a valid email address';
  return '';
}

export function hasErrors(errors) {
  return Object.values(errors).some(Boolean);
}

export function validateCreateStaff(form) {
  const errors = {};
  const name = validateName(form.name);
  if (name) errors.name = name;
  const email = validateEmail(form.email);
  if (email) errors.email = email;
  if (!VALID_ROLES.includes(form.role)) errors.role = 'Choose a role';
  const password = validatePassword(form.password);
  if (password) errors.password = password;
  return errors;
}

export function buildCreatePayload(form) {
  return {
    name: form.name.trim(),
    email: normalizeEmail(form.email),
    role: form.role,
    password: form.password,
  };
}

const MESSAGES = {
  EMAIL_TAKEN: 'That email is already in use.',
  CANNOT_MODIFY_SELF: 'You cannot change your own role or deactivate yourself.',
  LAST_OWNER: 'There must always be at least one active owner.',
  USER_NOT_FOUND: 'That account no longer exists. The list has been refreshed.',
  USE_CHANGE_PASSWORD: 'Use the Account page to change your own password.',
  INVALID_CURRENT_PASSWORD: 'Your current password is incorrect.',
  RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
  FORBIDDEN: 'Only an owner can do that.',
};

// Takes the object returned by describeError(): { status, code, message, details }.
export function staffErrorMessage(info) {
  const e = info ?? {};
  if (e.code && MESSAGES[e.code]) return MESSAGES[e.code];
  if (e.status === 429) return MESSAGES.RATE_LIMITED;
  if (typeof e.message === 'string' && e.message) return e.message;
  return 'Something went wrong. Please try again.';
}

// Active accounts first, owners before staff, then by name. Never mutates the input.
export function sortUsers(users) {
  return [...users].sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
    return String(a.name).localeCompare(String(b.name), 'en', { sensitivity: 'base' });
  });
}

const LOGIN_FORMAT = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

export function formatLastLogin(iso) {
  if (!iso) return 'Never signed in';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return `Last sign-in ${LOGIN_FORMAT.format(date)}`;
}

// No look-alike characters (I, l, O, o, 0, 1).
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const DIGITS = '23456789';

function defaultRandomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  let n;
  do {
    crypto.getRandomValues(buffer);
    n = buffer[0];
  } while (n >= limit);
  return n % max;
}

// randomInt(max) must return an integer in [0, max). Always contains a letter and a digit.
export function generatePassword(randomInt = defaultRandomInt, length = 14) {
  const all = LETTERS + DIGITS;
  const chars = [];
  for (let i = 0; i < length; i += 1) chars.push(all[randomInt(all.length)]);
  chars[0] = LETTERS[randomInt(LETTERS.length)];
  chars[1] = DIGITS[randomInt(DIGITS.length)];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}