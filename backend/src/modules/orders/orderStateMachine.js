import { cancelNotAllowed, invalidTransition, reasonRequired } from './orders.errors.js';
import { AppError } from '../../utils/errors.js';

// The ONLY place that knows which status changes are allowed.
export const STATUS = Object.freeze({
  PLACED: 'placed',
  ACCEPTED: 'accepted',
  PREPARING: 'preparing',
  READY: 'ready',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const STATUSES = Object.values(STATUS);
export const OPEN_STATUSES = [STATUS.PLACED, STATUS.ACCEPTED, STATUS.PREPARING];

export const ACTOR = Object.freeze({ CUSTOMER: 'customer', ADMIN: 'admin', SYSTEM: 'system' });
const ACTORS = Object.values(ACTOR);

export const REASON_MAX = 200;

const NEXT = {
  placed: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed'],
  completed: [],
  cancelled: [],
};

export const isStatus = (value) => STATUSES.includes(value);
export const nextStatuses = (from) => [...(NEXT[from] ?? [])];
export const canTransition = (from, to) => (NEXT[from] ?? []).includes(to);
export const isTerminal = (status) => isStatus(status) && NEXT[status].length === 0;

// Throws if the change is not allowed. Returns the cleaned reason (or null).
export function assertTransition({ from, to, actorType, reason }) {
  if (!ACTORS.includes(actorType)) {
    throw new AppError('You do not have permission to do this', 403, 'FORBIDDEN');
  }
  if (!isStatus(from) || !isStatus(to)) throw invalidTransition(from, to);

  if (actorType === ACTOR.CUSTOMER) {
    if (to !== STATUS.CANCELLED) {
      throw new AppError('Customers can only cancel their own order', 403, 'FORBIDDEN');
    }
    if (from !== STATUS.PLACED) throw cancelNotAllowed();
  } else if (!canTransition(from, to)) {
    throw invalidTransition(from, to);
  }

  if (to !== STATUS.CANCELLED) return null;

  const clean = typeof reason === 'string' ? reason.trim() : '';
  if (!clean && actorType !== ACTOR.CUSTOMER) throw reasonRequired();
  if (clean.length > REASON_MAX) {
    throw new AppError(
      `The reason must be ${REASON_MAX} characters or fewer`,
      400,
      'VALIDATION_ERROR',
    );
  }
  return clean || null;
}
