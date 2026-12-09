import { Router } from 'express';
import { noStore } from '../auth/auth.http.js';

export function createOverviewRoutes({ service, guards = [] }) {
  const router = Router();

  router.get('/today', noStore, ...guards, async (req, res, next) => {
    try {
      res.json({ summary: await service.today() });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
