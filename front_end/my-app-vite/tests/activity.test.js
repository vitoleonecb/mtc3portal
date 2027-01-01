import test from 'node:test';
import assert from 'node:assert/strict';
import { activityQuery, emptyActivityFilters } from '../src/utils/activity.js';
const now = new Date('2027-01-02T12:00:00.000Z');
test('activity defaults use a fixed UTC window and exact string IDs', () => {
  const query = activityQuery({ ...emptyActivityFilters(), userId: '9007199254740993', requestId: 'aa04e978-4189-4ac0-b223-f43f846d3f84' }, now);
  assert.equal(query.from, '2026-12-26T12:00:00.000Z');
  assert.equal(query.to, now.toISOString());
  assert.equal(query.userId, '9007199254740993');
  assert.equal(query.limit, '50');
  assert.equal(query.eventType, undefined);
});
test('custom activity dates convert offsets to UTC and reject invalid ranges', () => {
  const filters = { ...emptyActivityFilters(), range: 'custom', from: '2027-01-01T01:00:00-05:00', to: '2027-01-01T02:00:00-05:00' };
  assert.equal(activityQuery(filters, now).from, '2027-01-01T06:00:00.000Z');
  assert.throws(() => activityQuery({ ...filters, to: '2028-01-01' }, now));
  assert.throws(() => activityQuery({ ...filters, from: '' }, now));
  assert.throws(() => activityQuery({ ...filters, from: '2026-01-01' }, now));
  assert.throws(() => activityQuery({ ...filters, from: filters.to }, now));
});
test('malformed support references are rejected before an API call', () => {
  for (const changes of [{ userId: '1 OR 1=1' }, { ticketId: '0' }, { actorUserId: '18446744073709551616' }, { requestId: 'not-a-uuid' }, { jobId: '<script>' }]) {
    assert.throws(() => activityQuery({ ...emptyActivityFilters(), ...changes }, now));
  }
});
