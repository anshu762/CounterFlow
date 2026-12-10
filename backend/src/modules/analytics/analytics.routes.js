import { Router } from 'express';
import { AppError } from '../../utils/errors.js';
import { noStore } from '../orders/orders.guards.js';
import { recomputeBody, reportQuery } from './analytics.schemas.js';

// guards = { staff: [...], owner: [...] }. Reading and the quick refresh are for staff and the
// owner; the manual recompute over a chosen range is owner only.
export function createAnalyticsRoutes({ service, guards }) {
  const router = Router();
  router.use(noStore, ...guards.staff);

  router.get('/report', async (req, res) => {
    const query = reportQuery.parse(req.query);
    res.json({ report: await service.report(query) });
  });

  router.get('/status', async (_req, res) => {
    res.json({ status: await service.status() });
  });

  router.post('/refresh', async (_req, res) => {
    res.json({ refresh: await service.refresh() });
  });

  router.post('/recompute', ...guards.owner, async (req, res) => {
    const body = recomputeBody.parse(req.body ?? {});
    const result = await service.recompute(body);
    if (result.status === 'busy') {
      throw new AppError(
        'A recompute is already running. Try again in a moment.',
        409,
        'RECOMPUTE_BUSY',
      );
    }
    res.json({ recompute: result });
  });

  return router;
}
