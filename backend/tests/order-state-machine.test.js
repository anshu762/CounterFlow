import { describe, it, expect } from 'vitest';
import {
  STATUSES,
  OPEN_STATUSES,
  canTransition,
  nextStatuses,
  isTerminal,
  assertTransition,
} from '../src/modules/orders/orderStateMachine.js';

function codeOf(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    return err.code ?? err.name;
  }
}

describe('order state machine', () => {
  it('allows exactly the listed transitions and nothing else', () => {
    const allowed = new Set([
      'placed>accepted',
      'placed>cancelled',
      'accepted>preparing',
      'accepted>cancelled',
      'preparing>ready',
      'preparing>cancelled',
      'ready>completed',
    ]);
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        expect(canTransition(from, to), `${from} > ${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
  });

  it('lists the next statuses', () => {
    expect(nextStatuses('placed')).toEqual(['accepted', 'cancelled']);
    expect(nextStatuses('ready')).toEqual(['completed']);
    expect(nextStatuses('completed')).toEqual([]);
    expect(nextStatuses('nonsense')).toEqual([]);
  });

  it('returns a copy so callers cannot change the rules', () => {
    nextStatuses('placed').push('completed');
    expect(nextStatuses('placed')).toEqual(['accepted', 'cancelled']);
  });

  it('knows the final and the open statuses', () => {
    expect(isTerminal('completed')).toBe(true);
    expect(isTerminal('cancelled')).toBe(true);
    expect(isTerminal('placed')).toBe(false);
    expect(isTerminal('nonsense')).toBe(false);
    expect(OPEN_STATUSES).toEqual(['placed', 'accepted', 'preparing']);
  });
});

describe('assertTransition', () => {
  const admin = 'admin';

  it('lets staff move an order forward', () => {
    expect(assertTransition({ from: 'placed', to: 'accepted', actorType: admin })).toBeNull();
    expect(assertTransition({ from: 'ready', to: 'completed', actorType: admin })).toBeNull();
  });

  it('refuses skipped, backward and final-state moves', () => {
    expect(codeOf(() => assertTransition({ from: 'placed', to: 'ready', actorType: admin }))).toBe(
      'INVALID_TRANSITION',
    );
    expect(
      codeOf(() => assertTransition({ from: 'preparing', to: 'accepted', actorType: admin })),
    ).toBe('INVALID_TRANSITION');
    expect(
      codeOf(() => assertTransition({ from: 'completed', to: 'preparing', actorType: admin })),
    ).toBe('INVALID_TRANSITION');
    expect(
      codeOf(() =>
        assertTransition({ from: 'cancelled', to: 'placed', actorType: admin, reason: 'x' }),
      ),
    ).toBe('INVALID_TRANSITION');
  });

  it('refuses unknown statuses', () => {
    expect(codeOf(() => assertTransition({ from: 'nope', to: 'accepted', actorType: admin }))).toBe(
      'INVALID_TRANSITION',
    );
    expect(codeOf(() => assertTransition({ from: 'placed', to: 'nope', actorType: admin }))).toBe(
      'INVALID_TRANSITION',
    );
  });

  it('lets a customer cancel only while placed', () => {
    expect(assertTransition({ from: 'placed', to: 'cancelled', actorType: 'customer' })).toBeNull();
    for (const from of ['accepted', 'preparing', 'ready', 'completed', 'cancelled']) {
      expect(
        codeOf(() => assertTransition({ from, to: 'cancelled', actorType: 'customer' })),
        from,
      ).toBe('CANCEL_NOT_ALLOWED');
    }
  });

  it('never lets a customer do anything except cancel', () => {
    expect(
      codeOf(() => assertTransition({ from: 'placed', to: 'accepted', actorType: 'customer' })),
    ).toBe('FORBIDDEN');
    expect(
      codeOf(() => assertTransition({ from: 'ready', to: 'completed', actorType: 'customer' })),
    ).toBe('FORBIDDEN');
  });

  it('refuses an unknown actor', () => {
    expect(
      codeOf(() => assertTransition({ from: 'placed', to: 'accepted', actorType: 'staff' })),
    ).toBe('FORBIDDEN');
  });

  it('requires a reason when staff cancel', () => {
    expect(
      codeOf(() => assertTransition({ from: 'accepted', to: 'cancelled', actorType: admin })),
    ).toBe('REASON_REQUIRED');
    expect(
      codeOf(() =>
        assertTransition({ from: 'accepted', to: 'cancelled', actorType: admin, reason: '   ' }),
      ),
    ).toBe('REASON_REQUIRED');
    expect(
      assertTransition({
        from: 'preparing',
        to: 'cancelled',
        actorType: admin,
        reason: '  Out of milk  ',
      }),
    ).toBe('Out of milk');
  });

  it('does not let staff cancel a ready order', () => {
    expect(
      codeOf(() =>
        assertTransition({ from: 'ready', to: 'cancelled', actorType: admin, reason: 'x' }),
      ),
    ).toBe('INVALID_TRANSITION');
  });

  it('keeps an optional customer reason and rejects one over 200 characters', () => {
    expect(
      assertTransition({
        from: 'placed',
        to: 'cancelled',
        actorType: 'customer',
        reason: ' Oops ',
      }),
    ).toBe('Oops');
    expect(
      codeOf(() =>
        assertTransition({
          from: 'placed',
          to: 'cancelled',
          actorType: 'customer',
          reason: 'x'.repeat(201),
        }),
      ),
    ).toBe('VALIDATION_ERROR');
  });

  it('ignores a reason on a normal move', () => {
    expect(
      assertTransition({ from: 'placed', to: 'accepted', actorType: admin, reason: 'hello' }),
    ).toBeNull();
  });

  it('allows the system actor like staff', () => {
    expect(
      assertTransition({
        from: 'placed',
        to: 'cancelled',
        actorType: 'system',
        reason: 'Timed out',
      }),
    ).toBe('Timed out');
  });
});
