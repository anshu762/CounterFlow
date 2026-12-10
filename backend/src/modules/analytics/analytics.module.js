import { Router } from 'express';
import { requireAuth, requireOwner, requireStaff } from '../../middleware/auth.js';
import { requireCurrentRole } from '../../middleware/freshAuth.js';
import { createAnalyticsRoutes } from './analytics.routes.js';
import { createAnalyticsService } from './analytics.service.js';
import { createPgAnalyticsStore } from './analytics.store.js';

// Returns { router, service } so the server can run the scheduled jobs on the same service
// (one in-flight guard, one status).
export function createAnalytics({ pool, authStore, analyticsStore, now } = {}) {
  const store = analyticsStore ?? createPgAnalyticsStore(pool);
  const service = createAnalyticsService({ store, now });
  const guards = {
    staff: [requireAuth, requireStaff, requireCurrentRole(authStore, 'owner', 'staff')],
    owner: [requireAuth, requireOwner, requireCurrentRole(authStore, 'owner')],
  };
  const router = Router();
  router.use('/admin/analytics', createAnalyticsRoutes({ service, guards }));
  return { router, service };
}

export const createAnalyticsModule = (deps) => createAnalytics(deps).router;
