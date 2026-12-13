import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { enqueueEmailConfirmation, resendEmailConfirmationForUser } from '../services/emailConfirmation.js';

test('confirmation resend queues a fresh email-confirmation token for the account', async () => {
  const jobs = [];
  await enqueueEmailConfirmation({
    notificationQueue: { add: async (name, data) => jobs.push({ name, data }) },
    userId: 42,
    email: 'participant@example.test',
    secret: 'test-secret',
  });

  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].name, 'confirmEmail');
  assert.equal(jobs[0].data.email, 'participant@example.test');
  assert.equal(jobs[0].data.userId, 42);
  const payload = jwt.verify(jobs[0].data.confirmToken, 'test-secret');
  assert.equal(payload.user_id, 42);
  assert.equal(payload.type, 'email_confirm');
  assert.ok(payload.exp > payload.iat);
});

test('authenticated resend uses the account email and skips verified or guest records', async () => {
  const jobs = [];
  const notificationQueue = { add: async (name, data) => jobs.push({ name, data }) };
  let account = { user_id: 42, email: 'account@example.test', user_type: 'user', email_verified: false };
  const connection = {
    query: async (_sql, params) => {
      assert.deepEqual(params, [42]);
      return [[account]];
    },
  };
  const args = { connection, notificationQueue, userId: 42, secret: 'test-secret' };

  assert.deepEqual(await resendEmailConfirmationForUser(args), { allowed: true, sent: true });
  assert.equal(jobs[0].data.email, 'account@example.test');
  account = { ...account, email_verified: true };
  assert.deepEqual(await resendEmailConfirmationForUser(args), { allowed: true, alreadyVerified: true });
  account = { ...account, user_type: 'guest', email_verified: false };
  assert.deepEqual(await resendEmailConfirmationForUser(args), { allowed: false });
  assert.equal(jobs.length, 1);
});
