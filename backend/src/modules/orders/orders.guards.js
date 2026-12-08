import { AppError } from '../../utils/errors.js';

export const noStore = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

// Run after requireAuth + requireCustomer. A disabled customer's token stops working at once.
export function createRequireActiveCustomer(isActive) {
  return async (req, _res, next) => {
    let active;
    try {
      active = await isActive(req.auth.userId);
    } catch (err) {
      return next(err);
    }
    if (!active) {
      return next(new AppError('This account is not active', 403, 'ACCOUNT_INACTIVE'));
    }
    return next();
  };
}
