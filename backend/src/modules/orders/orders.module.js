import { Router } from 'express';
import { AppError } from '../../utils/errors.js';
import { requireAuth, requireCustomer, requireStaff } from '../../middleware/auth.js';
import { requireCurrentRole } from '../../middleware/freshAuth.js';
import { createOrderEngine } from './orders.engine.js';
import { createPgOrderStore } from './orders.store.js';
import { createOrdersService } from './orders.service.js';
import { createRequireActiveCustomer } from './orders.guards.js';
import { createCustomerOrdersRoutes } from './orders.customer.routes.js';
import { createStaffOrdersRoutes } from './orders.staff.routes.js';

// Mounted at /api. Customer routes: /api/orders. Staff routes: /api/admin/orders.
export function createOrdersModule({
  pool,
  authStore,
  orderStore,
  menuStore,
  settingsStore,
  isCustomerActive,
  orderRateLimit,
  now,
}) {
  const store = orderStore ?? createPgOrderStore(pool);
  const engine = createOrderEngine({ store, menuStore, settingsStore, now });
  const service = createOrdersService({ engine, store, settingsStore, now });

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
    // Same chain as the menu module, plus requireStaff so a customer token gets a clean 403.
    staff: [requireAuth, requireStaff, requireCurrentRole(authStore, 'owner', 'staff')],
  };

  const router = Router();
  router.use('/orders', createCustomerOrdersRoutes({ service, guards, orderRateLimit }));
  router.use('/admin/orders', createStaffOrdersRoutes({ service, guards }));
  return router;
}
