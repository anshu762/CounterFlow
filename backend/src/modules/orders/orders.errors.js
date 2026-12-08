import { AppError } from '../../utils/errors.js';

export const orderNotFound = () => new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
export const cafeClosed = () =>
  new AppError('The cafe is not taking orders right now', 409, 'CAFE_CLOSED');
export const itemUnavailable = (lines) =>
  new AppError(
    `Some items are not available right now: ${lines
      .map((l) => (l.variantLabel ? `${l.name} (${l.variantLabel})` : l.name))
      .join(', ')}`,
    409,
    'ITEM_UNAVAILABLE',
    { items: lines },
  );
export const variantRequired = (name) =>
  new AppError(`Please choose a size for ${name}`, 400, 'VARIANT_REQUIRED');
export const invalidVariant = (name) =>
  new AppError(`That size is not valid for ${name}`, 400, 'INVALID_VARIANT');
export const invalidTransition = (from, to) =>
  new AppError(`An order cannot go from ${from} to ${to}`, 409, 'INVALID_TRANSITION');
export const cancelNotAllowed = () =>
  new AppError(
    'An order can only be cancelled before the cafe accepts it',
    409,
    'CANCEL_NOT_ALLOWED',
  );
export const reasonRequired = () =>
  new AppError('Please give a reason for cancelling this order', 400, 'REASON_REQUIRED');
export const orderChanged = () =>
  new AppError(
    'This order was just changed by someone else. Please refresh.',
    409,
    'ORDER_CHANGED',
  );
export const orderCancelled = () =>
  new AppError('A cancelled order cannot be changed', 409, 'ORDER_CANCELLED');

export const feedbackNotAllowed = () =>
  new AppError('You can rate an order after it is completed', 409, 'FEEDBACK_NOT_ALLOWED');

export const feedbackExists = () =>
  new AppError('You have already rated this order', 409, 'FEEDBACK_EXISTS');

export const invoiceNotAvailable = () =>
  new AppError('A cancelled order has no bill', 409, 'INVOICE_NOT_AVAILABLE');

export const cafeSettingsMissing = () =>
  new AppError('Cafe settings are missing', 500, 'SETTINGS_MISSING');
