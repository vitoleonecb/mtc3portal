import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { createActivityRouter } from '../activity.js';
import { ActivityInputError, canReadActivity, listActivity, parseActivityQuery, pruneActivity, recordActivity } from '../services/activityService.js';
import { saveOpenPromptResponse, moderateResponse } from '../services/responseActivityService.js';

const now = new Date('2026-12-31T12:00:00.000Z');
const requestId = 'aa04e978-4189-4ac0-b223-f43f846d3f84';
const event = { eventType: 'response.submitted', actorKind: 'user', actorUserId: 5, userId: 5,
  workshopId: 1, moduleId: 2, promptId: 3, responseId: 4, requestId,
  metadata: { moderationStatus: 'pending' } };

test('activity permissions deny public, participant, merit and stale admin claims', () => {
  for (const user of [null, {}, { user_type: 'guest' }, { user_type: 'member' },
    { user_type: 'user', is_admin: true }, { user_type: 'admin', is_admin: false }]) assert.equal(canReadActivity(user), false);
  assert.equal(canReadActivity({ user_type: 'admin', is_admin: true }), true);
});

test('event writer never stores arbitrary metadata and uses server time', async () => {
  let stored;
  const db = { execute: async (sql, values) => { stored = { sql, values }; return [{ insertId: 9 }]; } };
  await recordActivity(db, event);
  assert.match(stored.sql, /UTC_TIMESTAMP\(3\)/);
  assert.equal(stored.values.at(-1), '{"moderationStatus":"pending"}');
  for (const change of [ { metadata: { ...event.metadata, token: 'secret' } },
    { metadata: { moderationStatus: 'secret body' } }, { actorUserId: null },
    { eventType: 'browser.anything' }, { requestId: 'secret' } ]) {
    await assert.rejects(recordActivity(db, { ...event, ...change }), ActivityInputError);
  }
});

test('filters reject injection, arrays, impossible dates and unbounded requests', () => {
  for (const query of [{ userId: '1 OR 1=1' }, { userId: ['1', '2'] }, { limit: '101' },
    { limit: '0' }, { sort: 'id' }, { from: '2026-02-30T00:00:00.000Z' },
    { from: '2026-01-01T00:00:00.000Z' }, { to: '2027-01-01T00:00:00.000Z' },
    { requestId: 'secret' }, { cursor: 'null' }]) {
    assert.throws(() => parseActivityQuery(query, now), ActivityInputError);
  }
  assert.equal(parseActivityQuery({}, now).limit, 50);
  assert.equal(parseActivityQuery({}, now).from, '2026-12-24T12:00:00.000Z');
});

test('cursor preserves window and BIGINT tie breaker and binds all filters as values', async () => {
  const rows = [9, 8, 7].map(id => ({ id: `900719925474099${id}`, occurredAt: '2026-12-30T10:00:00.123000Z', metadata: '{}' }));
  let captured;
  const db = { query: async (sql, values) => { captured = { sql, values }; return [rows]; } };
  const first = await listActivity(db, { limit: '2', userId: '41' }, now);
  assert.equal(first.events.length, 2);
  assert.equal(first.events[0].occurredAt, '2026-12-30T10:00:00.123Z');
  await listActivity(db, { limit: '2', userId: '41', cursor: first.nextCursor }, new Date(now.getTime() + 60000));
  assert.match(captured.sql, /id < \?/);
  assert.equal(captured.values.at(-2), '9007199254740998');
  assert.equal(captured.values[1], '2026-12-31 12:00:00.000');
  assert.ok(captured.values.includes('41'));
  assert.ok(!captured.sql.includes('41'));
  assert.throws(() => parseActivityQuery({ cursor: first.nextCursor, userId: '42' }, now), ActivityInputError);
});

test('retention is bounded and reports remaining possible work', async () => {
  const queries = [];
  const db = { query: async sql => { queries.push(sql); return [{ affectedRows: 1000 }]; } };
  assert.deepEqual(await pruneActivity(db, { maxBatches: 2 }), { deleted: 2000, batchLimitReached: true });
  assert.equal(queries.length, 2);
  assert.match(queries[0], /INTERVAL 90 DAY ORDER BY occurred_at, id LIMIT 1000/);
  assert.deepEqual(await pruneActivity({ query: async () => [{ affectedRows: 3 }] }), { deleted: 3, batchLimitReached: false });
});

function fixture({ existing = [], moduleStatus = 'open', failEvent = false, moderationRow } = {}) {
  const trace = [];
  const db = {
    beginTransaction: async () => trace.push('begin'), commit: async () => trace.push('commit'),
    rollback: async () => trace.push('rollback'), release: () => trace.push('release'),
    query: async sql => {
      if (sql.includes('SELECT workshop_module_id')) return [[{ workshop_module_id: 2 }]];
      if (sql.includes('AS templateId')) return [[{ workshopId: 1, moduleId: 2, promptId: 3, templateId: 4, moduleStatus }]];
      if (sql.includes('SELECT user_id')) return [moderationRow ? [moderationRow] : []];
      if (sql.includes('SELECT workshop_response_id')) return [existing];
      throw new Error(`Unexpected query: ${sql}`);
    },
    execute: async (sql, values) => {
      const activity = sql.includes('INSERT INTO activity_events');
      trace.push({ kind: activity ? 'event' : 'mutation', values });
      if (activity && failEvent) throw new Error('activity unavailable');
      return [{ insertId: 4, affectedRows: 1 }];
    },
  };
  return { pool: { getConnection: async () => db }, trace };
}
const input = { workshopId: 1, moduleId: 2, promptId: 3, userId: 5, content: 'private answer', requestId };

test('response and event commit together; event failure rolls the mutation back', async () => {
  const good = fixture();
  await saveOpenPromptResponse(good.pool, input);
  assert.deepEqual(good.trace.map(x => x.kind ?? x), ['begin', 'mutation', 'event', 'commit', 'release']);
  assert.ok(!JSON.stringify(good.trace.find(x => x.kind === 'event')).includes('private answer'));
  const bad = fixture({ failEvent: true });
  await assert.rejects(saveOpenPromptResponse(bad.pool, input), /activity unavailable/);
  assert.deepEqual(bad.trace.map(x => x.kind ?? x), ['begin', 'mutation', 'event', 'rollback', 'release']);
});

test('locked modules and existing pending answers never record success; declined revision does', async () => {
  for (const options of [{ moduleStatus: 'processing' }, { existing: [{ workshop_response_id: 4, moderation_status: 'pending' }] }]) {
    const f = fixture(options);
    assert.equal((await saveOpenPromptResponse(f.pool, input)).status, 409);
    assert.deepEqual(f.trace, ['begin', 'rollback', 'release']);
  }
  const revised = fixture({ existing: [{ workshop_response_id: 4, moderation_status: 'declined' }] });
  assert.equal((await saveOpenPromptResponse(revised.pool, input)).revised, true);
  assert.equal(revised.trace.find(x => x.kind === 'event').values[0], 'response.revised');
});

test('moderation records distinct actor and subject and old/new states; no-op emits nothing', async () => {
  const options = { moderationRow: { user_id: 5, workshop_prompt_id: 3, moderation_status: 'pending' } };
  const f = fixture(options);
  await moderateResponse(f.pool, { responseId: 4, status: 'declined', actorUserId: 8, requestId });
  const values = f.trace.find(x => x.kind === 'event').values;
  assert.equal(values[3], '8'); assert.equal(values[4], '5');
  assert.deepEqual(JSON.parse(values.at(-1)), { from: 'pending', to: 'declined' });
  const noop = fixture(options);
  assert.equal((await moderateResponse(noop.pool, { responseId: 4, status: 'pending', actorUserId: 8 })).changed, false);
  assert.deepEqual(noop.trace, ['begin', 'commit', 'release']);
  const failed = fixture({ ...options, failEvent: true });
  await assert.rejects(moderateResponse(failed.pool, { responseId: 4, status: 'declined', actorUserId: 8 }));
  assert.ok(failed.trace.includes('rollback')); assert.ok(!failed.trace.includes('commit'));
});

test('HTTP list/detail enforce authentication, fresh-role permission and no-store', async t => {
  let reads = 0;
  const db = { query: async () => { reads++; return [[]]; } };
  const app = express();
  // Stub authentication models the CURRENT database role, not a client role claim.
  const authenticateTokenAdmin = (req, res, next) => {
    if (!req.headers.authorization) return res.sendStatus(401);
    req.user = { user_id: 8, user_type: req.headers.authorization === 'admin' ? 'admin' : 'user', is_admin: true };
    next();
  };
  app.use('/api/admin/activity', createActivityRouter({ connection: db, authenticateTokenAdmin }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/admin/activity`;
  for (const path of ['', '/1', '/accounts?q=fixture']) {
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await fetch(base + path, { headers: { authorization: 'former-admin' } })).status, 403);
  }
  assert.equal(reads, 0);
  const response = await fetch(base, { headers: { authorization: 'admin' } });
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await response.json()).events, []);
  assert.equal((await fetch(base + '/1', { headers: { authorization: 'admin' } })).status, 404);
  assert.equal((await fetch(base + '?limit=999', { headers: { authorization: 'admin' } })).status, 400);
  const lookup = await fetch(base + '/accounts?q=fixture', { headers: { authorization: 'admin' } });
  assert.equal(lookup.status, 200); assert.equal(lookup.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await lookup.json(), { accounts: [], hasMore: false });
  assert.equal((await fetch(base + '/accounts?q=x', { headers: { authorization: 'admin' } })).status, 400);
});
