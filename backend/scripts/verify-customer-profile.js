import { fileURLToPath } from 'node:url';
import process from 'node:process';
import dotenv from 'dotenv';
import request from 'supertest';

// Loads backend/.env first, then imports code that reads it.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const { pool, closeDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { createPgAuthStore } = await import('../src/modules/auth/auth.store.js');
const { DuplicateCustomerError } = await import('../src/modules/auth/auth.errors.js');

const PHONE = '+919000000095';
const PHONE_OTHER = '+919000000094';
const EMAIL = 'smoke2c2b@example.com';
const EMAIL_NEW = 'smoke2c2b-new@example.com';
const EMAIL_OTHER = 'smoke2c2b-other@example.com';
const PASS_1 = 'Smoke-Pass-1a';
const PASS_2 = 'Smoke-Pass-2b';
const BASE = '/api/customer/auth';

let passed = 0;
let failed = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(name, ok, extra = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name} ${extra}`);
  }
}

// Never throws: a failed cleanup must not hide the real error.
async function cleanup() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await pool.query(
        `delete from refresh_tokens
           where customer_id in (select customer_id from customers where phone = any($1))`,
        [[PHONE, PHONE_OTHER]],
      );
      await pool.query('delete from customers where phone = any($1)', [[PHONE, PHONE_OTHER]]);
      return;
    } catch {
      await sleep(300);
    }
  }
  console.log('WARN  cleanup did not finish; delete the smoke customers by hand');
}

async function run() {
  const store = createPgAuthStore(pool);
  const app = createApp({
    authStore: store,
    loginRateLimit: { limit: 1000 },
    refreshRateLimit: { limit: 1000 },
    signupRateLimit: { limit: 1000 },
  });
  const bearer = (token) => ({ Authorization: `Bearer ${token}` });

  const signup = await request(app)
    .post(`${BASE}/signup`)
    .send({ name: 'Smoke Customer', phone: PHONE, email: EMAIL, password: PASS_1 });
  check('signup returns a session', signup.status === 201 && !!signup.body.accessToken);
  const first = signup.body;
  const customerId = first.user?.id;

  const me = await request(app).get(`${BASE}/me`).set(bearer(first.accessToken));
  check('me works with a real token', me.status === 200 && me.body.user.phone === PHONE);

  const nameRes = await request(app)
    .patch(`${BASE}/me`)
    .set(bearer(first.accessToken))
    .send({ name: 'Smoke Renamed' });
  check('name updated', nameRes.status === 200 && nameRes.body.user.name === 'Smoke Renamed');

  const emailRes = await request(app)
    .patch(`${BASE}/me`)
    .set(bearer(first.accessToken))
    .send({ email: EMAIL_NEW.toUpperCase() });
  check(
    'email updated and lowercased',
    emailRes.status === 200 && emailRes.body.user.email === EMAIL_NEW,
  );

  const me2 = await request(app).get(`${BASE}/me`).set(bearer(first.accessToken));
  check(
    'profile change is saved in the database',
    me2.body.user?.name === 'Smoke Renamed' && me2.body.user?.email === EMAIL_NEW,
  );

  const phoneRes = await request(app)
    .patch(`${BASE}/me`)
    .set(bearer(first.accessToken))
    .send({ phone: '+919000000093' });
  check('phone cannot be changed', phoneRes.status === 400);

  await store.createCustomer({
    name: 'Smoke Other',
    phone: PHONE_OTHER,
    email: EMAIL_OTHER,
    passwordHash: 'not-a-real-hash',
  });
  let duplicateRefused = false;
  try {
    await store.updateCustomer(customerId, { email: EMAIL_OTHER });
  } catch (err) {
    duplicateRefused = err instanceof DuplicateCustomerError;
  }
  check('database refuses a duplicate email', duplicateRefused);

  const wrong = await request(app)
    .post(`${BASE}/change-password`)
    .set(bearer(first.accessToken))
    .send({ currentPassword: 'Wrong-Pass-9z', newPassword: PASS_2 });
  check(
    'wrong current password refused',
    wrong.status === 400 && wrong.body.error?.code === 'INVALID_CURRENT_PASSWORD',
  );

  const same = await request(app)
    .post(`${BASE}/change-password`)
    .set(bearer(first.accessToken))
    .send({ currentPassword: PASS_1, newPassword: PASS_1 });
  check(
    'same password refused',
    same.status === 400 && same.body.error?.code === 'PASSWORD_UNCHANGED',
  );

  const changed = await request(app)
    .post(`${BASE}/change-password`)
    .set(bearer(first.accessToken))
    .send({ currentPassword: PASS_1, newPassword: PASS_2 });
  check(
    'password changed and a new session returned',
    changed.status === 200 && !!changed.body.refreshToken,
  );

  const oldRefresh = await request(app)
    .post(`${BASE}/refresh`)
    .send({ refreshToken: first.refreshToken });
  check('old refresh token is revoked', oldRefresh.status === 401);

  const newRefresh = await request(app)
    .post(`${BASE}/refresh`)
    .send({ refreshToken: changed.body.refreshToken });
  check('new refresh token works', newRefresh.status === 200);

  const oldLogin = await request(app)
    .post(`${BASE}/login`)
    .send({ identifier: PHONE, password: PASS_1 });
  check('old password refused', oldLogin.status === 401);

  const newLogin = await request(app)
    .post(`${BASE}/login`)
    .send({ identifier: PHONE, password: PASS_2 });
  check('new password works', newLogin.status === 200);

  const row = await pool.query('select phone from customers where customer_id = $1', [customerId]);
  check('phone unchanged in the database', row.rows[0]?.phone === PHONE);
}

try {
  await cleanup();
  await run();
} catch (err) {
  failed += 1;
  console.log(`FAIL  script crashed: ${err?.stack ?? err}`);
} finally {
  await cleanup();
  await closeDb();
}

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
