import { Router } from 'express';
import { AppError } from '../../utils/errors.js';
import { requireAuth, requireCustomer } from '../../middleware/auth.js';
import { createOrderEngine } from './orders.engine.js';
import { createPgOrderStore } from './orders.store.js';
import { createOrdersService } from './orders.service.js';
import { createRequireActiveCustomer } from './orders.guards.js';
import { createCustomerOrdersRoutes } from './orders.customer.routes.js';

// Mounted at /api. Staff routes are added in the next part.
export function createOrdersModule({
  pool,
  orderStore,
  menuStore,
  settingsStore,
  isCustomerActive,
  now,
}) {
  const store = orderStore ?? createPgOrderStore(pool);
  const engine = createOrderEngine({ store, menuStore, settingsStore, now });
  const service = createOrdersService({ engine, store, now });

  const customerActive =
    isCustomerActive ??
    (async (customerId) => {
      if (!pool) throw new AppError('Database is not configured', 503, 'DB_UNAVAILABLE');
      const { rows } = await pool.query('select is_active from customers where customer_id = $1', [
        customerId,
      ]);
      return rows[0]?.is_active === true;
    });

  const guards = {
    customer: [requireAuth, requireCustomer, createRequireActiveCustomer(customerActive)],
  };

  const router = Router();
  router.use('/orders', createCustomerOrdersRoutes({ service, guards }));
  return router;
}
