import { Router } from 'express';
import {
  cancelBody,
  customerOrdersQuery,
  orderIdParams,
  placeOrderBody,
} from './orders.schemas.js';
import { noStore } from './orders.guards.js';

// Mounted at /api/orders. guards = { customer: [middleware...] }
export function createCustomerOrdersRoutes({ service, guards }) {
  const router = Router();
  router.use(noStore, ...guards.customer);

  router.post('/', async (req, res) => {
    const body = placeOrderBody.parse(req.body ?? {});
    const { order, replayed } = await service.placeOrder(req.auth.userId, body);
    res.status(replayed ? 200 : 201).json({ order, replayed });
  });

  router.get('/', async (req, res) => {
    const query = customerOrdersQuery.parse(req.query);
    res.json(await service.listCustomerOrders(req.auth.userId, query));
  });

  router.get('/:id', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    res.json({ order: await service.getCustomerOrder(req.auth.userId, id) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    const { reason } = cancelBody.parse(req.body ?? {});
    res.json({ order: await service.cancelOrder(req.auth.userId, id, reason) });
  });

  return router;
}
