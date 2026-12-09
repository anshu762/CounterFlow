import { Router } from 'express';
import { noStore } from '../orders/orders.guards.js';
import { feedbackListQuery } from './feedback.schemas.js';

// Read-only. Mounted at /api/admin/feedback.
export function createFeedbackRoutes({ service, guards }) {
  const router = Router();
  router.use(noStore, ...guards.staff);

  router.get('/', async (req, res) => {
    res.json(await service.list(feedbackListQuery.parse(req.query)));
  });

  router.get('/summary', async (_req, res) => {
    res.json(await service.summary());
  });

  return router;
}
