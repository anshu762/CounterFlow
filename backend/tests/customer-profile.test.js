import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/modules/auth/tokens.js';
import { createMemoryAuthStore } from './helpers/memoryAuthStore.js';

const PASSWORD = 'Masala-Chai-42';
const NEW_PASSWORD = 'Filter-Coffee-77';
const HASH = bcrypt.hashSync(PASSWORD, 4);
const A_ID = '44444444-4444-4444-8444-444444444444';
const B_ID = '66666666-6666-4666-8666-666666666666';
const PHONE_A = '+919811122233';
const PHONE_B = '+919822233344';
const BASE = '/api/customer/auth';

let store;
let app;

beforeEach(() => {
  store = createMemoryAuthStore({
    customers: [
      {
        customer_id: A_ID,
        name: 'Guest A',
        phone: PHONE_A,
        email: 'guest@example.com',
        password_hash: HASH,
        is_active: true,
      },
      {
        customer_id: B_ID,
        name: 'Guest B',
        phone: PHONE_B,
        email: 'other@example.com',
        password_hash: HASH,
        is_active: true,
      },
    ],
  });
  app = createApp({
    authStore: store,
    loginRateLimit: { limit: 1000 },
    refreshRateLimit: { limit: 1000 },
    signupRateLimit: { limit: 1000 },
  });
});

const login = async (identifier = PHONE_A, password = PASSWORD) => {
  const res = await request(app).post(`${BASE}/login`).send({ identifier, password });
  expect(res.status).toBe(200);
  return res.body;
};
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const patchMe = (token, body) => request(app).patch(`${BASE}/me`).set(bearer(token)).send(body);
const changePw = (token, body) =>
  request(app).post(`${BASE}/change-password`).set(bearer(token)).send(body);

describe('PATCH /me', () => {
  it('requires a signed-in customer', async () => {
    const res = await request(app).patch(`${BASE}/me`).send({ name: 'New Name' });
    expect(res.status).toBe(401);
  });

  it('rejects a staff token', async () => {
    const { token } = signAccessToken({ userId: A_ID, role: 'owner' });
    const res = await patchMe(token, { name: 'New Name' });
    expect([401, 403]).toContain(res.status);
  });

  it('updates the name and leaves the email alone', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { name: '  Priya Sharma  ' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Priya Sharma');
    expect(res.body.user.email).toBe('guest@example.com');
    expect(store._customers.get(A_ID).name).toBe('Priya Sharma');
  });

  it('updates the email and lowercases it', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { email: ' New.Mail@Example.com ' });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('new.mail@example.com');
  });

  it('removes the email when null is sent', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { email: null });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBeNull();
    expect(store._customers.get(A_ID).email).toBeNull();
  });

  it('refuses an email that belongs to another customer', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { email: 'OTHER@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(store._customers.get(A_ID).email).toBe('guest@example.com');
  });

  it('accepts the customer own email again', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { email: 'guest@example.com' });
    expect(res.status).toBe(200);
  });

  it('rejects an empty body', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, {});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('does not allow the phone number to be changed', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { phone: '+919833344455' });
    expect(res.status).toBe(400);
    expect(store._customers.get(A_ID).phone).toBe(PHONE_A);
  });

  it('rejects an invalid email', async () => {
    const { accessToken } = await login();
    const res = await patchMe(accessToken, { email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /change-password', () => {
  it('requires a signed-in customer', async () => {
    const res = await request(app)
      .post(`${BASE}/change-password`)
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it('refuses a wrong current password', async () => {
    const { accessToken } = await login();
    const res = await changePw(accessToken, {
      currentPassword: 'Wrong-Password-1',
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('rejects a weak new password', async () => {
    const { accessToken } = await login();
    const res = await changePw(accessToken, {
      currentPassword: PASSWORD,
      newPassword: 'onlyletters',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a missing field', async () => {
    const { accessToken } = await login();
    const res = await changePw(accessToken, { newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses a new password equal to the current one', async () => {
    const { accessToken } = await login();
    const res = await changePw(accessToken, {
      currentPassword: PASSWORD,
      newPassword: PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PASSWORD_UNCHANGED');
  });

  it('changes the password, revokes old sessions and returns a fresh one', async () => {
    const first = await login();
    const res = await changePw(first.accessToken, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.refreshToken).not.toBe(first.refreshToken);
    expect(res.body.user.id).toBe(A_ID);

    const oldRefresh = await request(app)
      .post(`${BASE}/refresh`)
      .send({ refreshToken: first.refreshToken });
    expect(oldRefresh.status).toBe(401);

    const newRefresh = await request(app)
      .post(`${BASE}/refresh`)
      .send({ refreshToken: res.body.refreshToken });
    expect(newRefresh.status).toBe(200);

    const oldLogin = await request(app)
      .post(`${BASE}/login`)
      .send({ identifier: PHONE_A, password: PASSWORD });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post(`${BASE}/login`)
      .send({ identifier: PHONE_A, password: NEW_PASSWORD });
    expect(newLogin.status).toBe(200);
  });

  it('does not sign out other customers', async () => {
    const a = await login(PHONE_A);
    const b = await login(PHONE_B);
    const res = await changePw(a.accessToken, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(200);
    const bRefresh = await request(app)
      .post(`${BASE}/refresh`)
      .send({ refreshToken: b.refreshToken });
    expect(bRefresh.status).toBe(200);
  });

  it('limits repeated attempts per customer', async () => {
    const { accessToken } = await login();
    for (let i = 0; i < 10; i += 1) {
      const res = await changePw(accessToken, {
        currentPassword: 'Wrong-Password-1',
        newPassword: NEW_PASSWORD,
      });
      expect(res.status).toBe(400);
    }
    const blocked = await changePw(accessToken, {
      currentPassword: 'Wrong-Password-1',
      newPassword: NEW_PASSWORD,
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
