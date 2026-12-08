import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireCustomer } from '../../middleware/auth.js';
import { makeLimiter } from '../../middleware/rateLimit.js';
import { customerSignupSchema, customerLoginSchema, refreshSchema } from './auth.schemas.js';
import { updateProfileSchema, changeCustomerPasswordSchema } from './customer-profile.schemas.js';
import { noStore, clientMeta } from './auth.http.js';

const FIFTEEN_MIN = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

// Customer (mobile app) endpoints, mounted at /api/customer/auth.
export function createCustomerAuthRouter({
  service,
  signupRateLimit,
  loginRateLimit,
  refreshRateLimit,
  changePasswordRateLimit,
}) {
  const router = Router();
  const signupLimiter = makeLimiter({ windowMs: ONE_HOUR, limit: 10, ...signupRateLimit });
  const loginLimiter = makeLimiter({
    windowMs: FIFTEEN_MIN,
    limit: 10,
    skipSuccessfulRequests: true,
    ...loginRateLimit,
  });
  const refreshLimiter = makeLimiter({ windowMs: FIFTEEN_MIN, limit: 60, ...refreshRateLimit });
  // Keyed by the signed-in customer, never by IP (the cafe shares one wifi address).
  // Must run after requireAuth so req.auth exists.
  const passwordLimiter = makeLimiter({
    windowMs: FIFTEEN_MIN,
    limit: 10,
    keyGenerator: (req) => `customer:${req.auth.userId}`,
    ...changePasswordRateLimit,
  });

  router.use(noStore);

  router.post('/signup', signupLimiter, validate(customerSignupSchema), async (req, res) => {
    res.status(201).json(await service.customerSignup({ ...req.body, ...clientMeta(req) }));
  });

  router.post('/login', loginLimiter, validate(customerLoginSchema), async (req, res) => {
    res.json(await service.customerLogin({ ...req.body, ...clientMeta(req) }));
  });

  router.post('/refresh', refreshLimiter, validate(refreshSchema), async (req, res) => {
    res.json(await service.refresh({ ...req.body, ...clientMeta(req) }));
  });

  router.post('/logout', validate(refreshSchema), async (req, res) => {
    await service.logout(req.body);
    res.status(204).end();
  });

  router.get('/me', requireAuth, requireCustomer, async (req, res) => {
    res.json(await service.customerMe(req.auth.userId));
  });

  router.patch(
    '/me',
    requireAuth,
    requireCustomer,
    validate(updateProfileSchema),
    async (req, res) => {
      res.json(await service.customerUpdateProfile({ customerId: req.auth.userId, ...req.body }));
    },
  );

  router.post(
    '/change-password',
    requireAuth,
    requireCustomer,
    passwordLimiter,
    validate(changeCustomerPasswordSchema),
    async (req, res) => {
      res.json(
        await service.customerChangePassword({
          customerId: req.auth.userId,
          ...req.body,
          ...clientMeta(req),
        }),
      );
    },
  );

  return router;
}
