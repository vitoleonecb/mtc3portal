import test from 'node:test';
import assert from 'node:assert/strict';
import { recordActivity } from '../services/activityService.js';
import { enqueueNotification, runNotificationJob, skipNotification } from '../services/notificationActivity.js';
import { withActivityContext } from '../services/activityContext.js';
import { createNotificationDelivery } from '../services/notificationDelivery.js';

const requestId = 'aa04e978-4189-4ac0-b223-f43f846d3f84';
function recorder(events) {
  return async event => {
    await recordActivity({ execute: async () => [{ insertId: 1 }] }, event);
    events.push(event);
  };
}

test('disabled and failed enqueues are distinct, correlated and never reported as queued', async () => {
  const events = [];
  let calls = 0;
  const enqueue = async () => { calls++; throw new Error('secret queue error'); };
  const args = { name: 'guestRegistrationInvite', data: { userId: 5, email: 'private@example.invalid', token: 'PRIVATE' }, record: recorder(events), enqueue };
  await withActivityContext({ requestId }, async () => {
    assert.equal(await enqueueNotification({ ...args, disabled: true }), null);
    assert.equal(calls, 0);
    await assert.rejects(enqueueNotification(args));
  });
  assert.deepEqual(events.map(e => [e.eventType, e.metadata.reason]), [['notification.skipped', 'disabled'], ['notification.failed', 'enqueue_error']]);
  assert.ok(events.every(e => e.requestId === requestId));
  assert.ok(events.every(e => e.jobId === undefined));
  assert.ok(!JSON.stringify(events).includes('PRIVATE'));
  assert.ok(!JSON.stringify(events).includes('private@example'));
});

test('enqueue success survives logging failure and adds only backward-compatible request context', async () => {
  let payload;
  const job = { id: '12' };
  const result = await withActivityContext({ requestId }, () => enqueueNotification({ name: 'confirmEmail',
    data: { userId: 5, confirmToken: 'PRIVATE' }, enqueue: async (_name, data) => { payload = data; return job; },
    record: async () => { throw new Error('writer unavailable'); } }));
  assert.equal(result, job);
  assert.deepEqual(payload, { userId: 5, confirmToken: 'PRIVATE', _activity: { requestId } });
});

test('delivery outcomes reflect actual provider calls and remain isolated across concurrent jobs', async () => {
  const events = [];
  const delivery = createNotificationDelivery({ fromEmail: 'test@example.invalid', fromSms: '+10000000000',
    emailProvider: async () => ({ ErrorCode: 0 }), smsProvider: async () => { throw new Error('PRIVATE provider error'); } });
  await Promise.all([5, 6].map(userId => runNotificationJob({ name: 'moduleOpen', id: String(userId), attemptsMade: userId - 5,
    data: { workshopId: 1, _activity: { requestId } } }, () => delivery.notifyUser({ user_id: userId, email: 'PRIVATE', user_phone: 'PRIVATE', notification_settings: { channel: 'both' } }, 'PRIVATE', 'PRIVATE', 'PRIVATE'), recorder(events))));
  assert.equal(events.length, 4);
  for (const userId of [5, 6]) {
    const userEvents = events.filter(e => e.userId === userId);
    assert.equal(userEvents.length, 2);
    assert.ok(userEvents.every(e => e.jobId === String(userId) && e.metadata.attempt === userId - 4));
    assert.deepEqual(userEvents.map(e => e.eventType).sort(), ['notification.failed', 'notification.provider_accepted']);
  }
  assert.ok(!JSON.stringify(events).includes('PRIVATE'));
});

test('preferences, missing destinations, stale jobs and processing failures have explicit reasons', async () => {
  const events = [];
  let sends = 0;
  const delivery = createNotificationDelivery({ emailProvider: async () => sends++, smsProvider: async () => sends++ });
  const job = { name: 'workshopRsvpUnconfirmed', id: '1', data: { userId: 5 } };
  await runNotificationJob(job, () => delivery.notifyUser({ user_id: 5, notification_settings: { channel: 'none' } }), recorder(events));
  await runNotificationJob(job, () => delivery.notifyUser({ user_id: 5, notification_settings: { channel: 'email' } }), recorder(events));
  await runNotificationJob(job, () => skipNotification('state_changed'), recorder(events));
  await assert.rejects(runNotificationJob(job, () => { throw new Error('PRIVATE'); }, recorder(events)));
  assert.equal(sends, 0);
  assert.deepEqual(events.map(e => e.metadata.reason), ['preferences', 'missing_destination', 'preferences', 'state_changed', 'processing_error']);
  assert.ok(!JSON.stringify(events).includes('PRIVATE'));
});

test('provider rejection responses and logger outages never become accepted events or resend attempts', async () => {
  const events = [];
  let sends = 0;
  const delivery = createNotificationDelivery({ emailProvider: async () => { sends++; return { ErrorCode: 422 }; }, smsProvider: async () => ({ status: 'failed' }) });
  await runNotificationJob({ name: 'confirmEmail', data: { userId: 5 } }, () => delivery.sendEmail('PRIVATE', 'PRIVATE', 'PRIVATE'), recorder(events));
  assert.equal(events[0].eventType, 'notification.failed');
  assert.equal(sends, 1);
  const success = createNotificationDelivery({ emailProvider: async () => { sends++; return {}; } });
  await runNotificationJob({ name: 'confirmEmail', data: { userId: 5 } }, () => success.sendEmail('PRIVATE', 'PRIVATE', 'PRIVATE'), async () => { throw new Error('writer unavailable'); });
  assert.equal(sends, 2);
});

test('new event metadata accepts only the declared values, with failed/skipped outcomes', async () => {
  let values;
  const db = { execute: async (_sql, args) => { values = args; return [{ insertId: 1 }]; } };
  await recordActivity(db, { eventType: 'notification.failed', actorKind: 'system', metadata: {
    messageType: 'confirmEmail', stage: 'delivery', channel: 'email', attempt: 1, reason: 'provider_error',
  } });
  assert.equal(values[1], 'failed');
  await assert.rejects(recordActivity(db, { eventType: 'guest.upgraded', actorKind: 'guest', actorUserId: 5, metadata: { email: 'PRIVATE' } }));
  await assert.rejects(recordActivity(db, { eventType: 'guest.responses_saved', actorKind: 'guest', actorUserId: 5, metadata: { savedCount: 0 } }));
  await assert.rejects(recordActivity(db, { eventType: 'notification.failed', actorKind: 'system', metadata: { messageType: 'confirmEmail', stage: 'delivery', channel: 'email', attempt: 1, reason: 'PRIVATE' } }));
});

test('bounded pool acquisition releases late connections after timing out', async () => {
  const { acquireBoundedConnection } = await import('../services/boundedConnection.js');
  let resolveConnection;
  let releases = 0;
  const pool = { getConnection: () => new Promise(resolve => { resolveConnection = resolve; }) };
  await assert.rejects(acquireBoundedConnection(pool, 5), /timeout/);
  resolveConnection({ release: () => releases++ });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(releases, 1);
  const immediate = { release() {} };
  assert.equal(await acquireBoundedConnection({ getConnection: async () => immediate }, 100), immediate);
  await assert.rejects(acquireBoundedConnection({ getConnection: async () => { throw new Error('pool full'); } }), /pool full/);
});
