import test from 'node:test';
import assert from 'node:assert/strict';
import { recordActivity, parseActivityQuery } from '../services/activityService.js';
import { verifyAccountEmail } from '../services/accountActivityService.js';
import { changeModuleStatus } from '../services/moduleActivityService.js';
import { createPaidTicket, changeTicketStatus } from '../services/ticketActivityService.js';

const now = new Date('2027-01-01T12:00:00.000Z');
test('showcase and ticket filters validate IDs and never accept SQL syntax', () => {
  assert.deepEqual(parseActivityQuery({ showcaseId: '7', ticketId: '8' }, now).filters, { showcaseId: '7', ticketId: '8' });
  assert.throws(() => parseActivityQuery({ showcaseId: '7 OR 1=1' }, now));
  assert.throws(() => parseActivityQuery({ ticketId: '-1' }, now));
});
test('account, login, lifecycle and ticket schemas reject sensitive/unknown metadata', async () => {
  const stored = [];
  const db = { execute: async (_sql, args) => { stored.push(args); return [{ insertId: 1 }]; } };
  for (const event of [
    { eventType: 'account.created', metadata: {} },
    { eventType: 'account.email_verified', metadata: { method: 'confirmation_token' } },
    { eventType: 'auth.login_failed', metadata: { reason: 'invalid_credentials' } },
    { eventType: 'module.status_changed', metadata: { from: 'open', to: 'processing', source: 'scheduled' } },
    { eventType: 'ticket.created', metadata: { ticketType: 'one_off', from: 'none', to: 'confirmed', source: 'webhook' } },
    { eventType: 'payment.confirmation_rejected', metadata: { source: 'public', reason: 'payment_mismatch' } },
    { eventType: 'ticket.cancelled', metadata: { ticketType: 'membership', from: 'checked_in', to: 'cancelled', source: 'api' } },
  ]) {
    await recordActivity(db, { ...event, actorKind: 'system' });
    await assert.rejects(recordActivity(db, { ...event, actorKind: 'system', metadata: { ...event.metadata, token: 'PRIVATE' } }));
  }
  assert.equal(stored[2][1], 'failed'); assert.equal(stored[5][1], 'rejected');
});
function fixture(query, failEvent = false) {
  const trace = [];
  const db = { query, execute: async (sql, values) => {
    trace.push(sql.includes('activity_events') ? 'event' : 'mutation');
    if (failEvent && sql.includes('activity_events')) throw new Error('history failed');
    return [{ insertId: 8, affectedRows: 1 }];
  }, beginTransaction: async () => trace.push('begin'), commit: async () => trace.push('commit'),
  rollback: async () => trace.push('rollback'), release: () => trace.push('release') };
  return { trace, pool: { getConnection: async () => db } };
}
test('verification replay is a no-op and history failure rolls back verification', async () => {
  const replay = fixture(async () => [[{ user_id: 2, email_verified: true }]]);
  assert.equal((await verifyAccountEmail(replay.pool, { userId: 2 })).changed, false);
  assert.deepEqual(replay.trace, ['begin', 'commit', 'release']);
  const failure = fixture(async () => [[{ user_id: 2, email_verified: false }]], true);
  await assert.rejects(verifyAccountEmail(failure.pool, { userId: 2 }), /history failed/);
  assert.deepEqual(failure.trace, ['begin', 'mutation', 'event', 'rollback', 'release']);
});
test('module status is scoped to workshop and scheduled replays never regress phase', async () => {
  const f = fixture(async sql => sql.includes('cycle_jobs') ? [[]] : [[{ workshop_id: 1, workshop_module_status: 'completed' }]]);
  assert.equal((await changeModuleStatus(f.pool, { workshopId: 2, moduleId: 3, newStatus: 'open', actorUserId: 1 })).status, 404);
  assert.equal((await changeModuleStatus(f.pool, { workshopId: 1, moduleId: 3, newStatus: 'open', jobName: 'openModule', jobId: '4' })).changed, false);
  assert.ok(!f.trace.includes('mutation'));
  assert.equal((await changeModuleStatus(f.pool, { newStatus: 'arbitrary' })).status, 400);
});
test('paid ticket writes reject unverified payments before starting a transaction', async () => {
  let touched = false;
  await assert.rejects(createPaidTicket({ getConnection: async () => { touched = true; } }, { showcaseId: 1, userId: 2, intent: { status: 'processing' } }));
  assert.equal(touched, false);
});

test('early scheduled transitions preserve the pending cycle job for later recovery', async () => {
  for (const [phase, jobName, newStatus] of [['pending', 'processModule', 'processing'], ['open', 'completeModule', 'completed']]) {
    const f = fixture(async sql => sql.includes('cycle_jobs') ? [[{ status: 'pending' }]] : [[{ workshop_id: 1, workshop_module_status: phase }]]);
    const result = await changeModuleStatus(f.pool, { workshopId: 1, moduleId: 3, newStatus, jobName, jobId: '4' });
    assert.equal(result.deferred, true);
    assert.equal(result.changed, false);
    assert.deepEqual(f.trace, ['begin', 'commit', 'release']);
  }
});

test('cancelled scheduled transitions are not deferred or revived', async () => {
  const f = fixture(async sql => sql.includes('cycle_jobs') ? [[{ status: 'cancelled' }]] : [[{ workshop_id: 1, workshop_module_status: 'open' }]]);
  const result = await changeModuleStatus(f.pool, { moduleId: 3, newStatus: 'completed', jobName: 'completeModule', jobId: '4' });
  assert.equal(result.changed, false);
  assert.equal(result.deferred, undefined);
  assert.deepEqual(f.trace, ['begin', 'commit', 'release']);
});
test('ticket changes enforce ownership and status, and roll back on history failure', async () => {
  const missing = fixture(async () => [[]]);
  assert.equal((await changeTicketStatus(missing.pool, { ticketId: 1, userId: 2, action: 'confirm' })).changed, false);
  assert.ok(!missing.trace.includes('mutation'));
  const failure = fixture(async () => [[{ ticket_id: 1, user_id: 2, showcase_id: 3, ticket_type: 'membership', ticket_status: 'unconfirmed' }]], true);
  await assert.rejects(changeTicketStatus(failure.pool, { ticketId: 1, userId: 2, action: 'confirm', actorKind: 'user', actorUserId: 2, source: 'api' }), /history failed/);
  assert.deepEqual(failure.trace, ['begin', 'mutation', 'event', 'rollback', 'release']);
});
