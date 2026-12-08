import { Router } from 'express';
import {
  cancelBody,
  customerOrdersQuery,
  feedbackBody,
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

  router.get('/:id/invoice', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    res.json(await service.getInvoice(req.auth.userId, id));
  });

  router.get('/:id/feedback', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    res.json({ feedback: await service.getCustomerFeedback(req.auth.userId, id) });
  });

  router.post('/:id/feedback', async (req, res) => {
    const { id } = orderIdParams.parse(req.params);
    const body = feedbackBody.parse(req.body ?? {});
    res.status(201).json({ feedback: await service.submitFeedback(req.auth.userId, id, body) });
  });

  return router;
}
