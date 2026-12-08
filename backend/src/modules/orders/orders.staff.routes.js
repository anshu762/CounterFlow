import { Router } from 'express';
import { orderIdParams, staffOrdersQuery, statusBody } from './orders.schemas.js';
import { noStore } from './orders.guards.js';

// Will be mounted at /api/admin/orders. guards = { staff: [middleware...] }
export function createStaffOrdersRoutes({ service, guards }) {
  const router = Router();
  router.use(noStore, ...guards.staff);

  router.get('/', async (req, res) => {
    res.json(await service.listStaffOrders(staffOrdersQuery.parse(req.query)));
  });

  router.get('/:id', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    res.json({ order: await service.getStaffOrder(id) });
  });

  router.post('/:id/status', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    const body = statusBody.parse(req.body ?? {});
    res.json({ order: await service.changeStatus(req.auth.userId, id, body) });
  });

  router.post('/:id/pay', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    res.json({ order: await service.markPaid(req.auth.userId, id) });
  });

  return router;
}
