import { randomUUID } from 'node:crypto';
import { signAccessToken } from '../../src/modules/auth/tokens.js';
import { createMemoryAuthStore } from './memoryAuthStore.js';

export const ownerId = randomUUID();
export const staffId = randomUUID();
export const inactiveId = randomUUID();
export const customerId = randomUUID();

const admin = (id, role, isActive = true) => ({
  user_id: id,
  name: `User ${role}`,
  email: `${id}@example.com`,
  password_hash: 'x',
  role,
  is_active: isActive,
  last_login_at: null,
});

export const bearer = (userId, role) => `Bearer ${signAccessToken({ userId, role }).token}`;

export const makeAuthStore = () =>
  createMemoryAuthStore({
    users: [admin(ownerId, 'owner'), admin(staffId, 'staff'), admin(inactiveId, 'staff', false)],
    customers: [
      {
        customer_id: customerId,
        name: 'Asha Rao',
        phone: '+919000000001',
        email: null,
        password_hash: 'x',
        is_active: true,
      },
    ],
  });

export const CAFE = {
  name: 'Test Cafe',
  phone: null,
  email: null,
  address: null,
  city: null,
  state: null,
  gstin: null,
  defaultGstPercent: 5,
  pricesIncludeGst: false,
  avgPrepSlotMinutes: 4,
  acceptingOrders: true,
  businessHours: {},
  logoUrl: null,
  theme: null,
  billPrefix: 'TC-',
};

const row = (n, rating, category, comment = null) => ({
  feedback_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  order_id: randomUUID(),
  rating,
  category,
  comment,
  created_at: new Date(Date.UTC(2025, 0, 1, 12, n)),
  token_no: n,
  business_date: '2025-01-01',
  status: 'completed',
  customer_id: customerId,
  customer_name: 'Asha Rao',
});

// Oldest is token 1, newest is token 5. Ratings add up to 17, so the average is 3.4.
export const FEEDBACK_ROWS = [
  row(1, 5, 'food'),
  row(2, 4, 'service'),
  row(3, 1, 'wait_time', 'Too slow'),
  row(4, 2, 'wait_time'),
  row(5, 5, 'food', 'Great coffee'),
];
