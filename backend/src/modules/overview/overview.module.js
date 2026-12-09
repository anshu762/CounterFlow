import { Router } from 'express';
import { requireAuth, requireStaff } from '../../middleware/auth.js';
import { requireCurrentRole } from '../../middleware/freshAuth.js';
import { createPgOverviewStore } from './overview.store.js';
import { createOverviewService } from './overview.service.js';
import { createOverviewRoutes } from './overview.routes.js';

export function createOverviewModule({ pool, authStore, overviewStore, now }) {
  const store = overviewStore ?? createPgOverviewStore(pool);
  const service = createOverviewService({ store, now });
  const guards = [requireAuth, requireStaff, requireCurrentRole(authStore, 'owner', 'staff')];

  const router = Router();
  router.use('/admin/overview', createOverviewRoutes({ service, guards }));
  return router;
}
