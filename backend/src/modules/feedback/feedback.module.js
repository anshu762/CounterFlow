import { Router } from 'express';
import { requireAuth, requireStaff } from '../../middleware/auth.js';
import { requireCurrentRole } from '../../middleware/freshAuth.js';
import { createPgFeedbackStore } from './feedback.store.js';
import { createFeedbackService } from './feedback.service.js';
import { createFeedbackRoutes } from './feedback.routes.js';

// Mounted at /api. Staff routes: /api/admin/feedback.
export function createFeedbackModule({ pool, authStore, feedbackStore }) {
  const store = feedbackStore ?? createPgFeedbackStore(pool);
  const service = createFeedbackService({ store });
  const guards = {
    staff: [requireAuth, requireStaff, requireCurrentRole(authStore, 'owner', 'staff')],
  };
  const router = Router();
  router.use('/admin/feedback', createFeedbackRoutes({ service, guards }));
  return router;
}
