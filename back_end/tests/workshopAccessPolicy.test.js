import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canViewWorkshopMaterials,
  canEditWorkshopMaterials,
  getPromptContext,
  hasAnsweredPrompt,
  isArchivedPrompt,
  promptMatchesRoute,
  requireCommunityAccess,
} from '../services/workshopAccessPolicy.js';
import { ensureWorkshopRsvpForCompletedPrompts } from '../services/rsvpService.js';

function rsvpPool(connection) {
  return { getConnection: async () => ({
    query: (sql, values) => sql.startsWith('SELECT user_id FROM users') ? [[{ user_id: 10 }]] : connection.query(sql, values),
    execute: async (sql) => { assert.match(sql, /INSERT INTO activity_events/); return [{ insertId: 1 }]; },
    beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  }) };
}

const prompt = {
  promptId: 115,
  templateId: 1,
  moduleId: 88,
  moduleStatus: 'open',
  workshopId: 54,
  workshopIsPast: 0,
};

test('prompt lookup and route identity stay scoped to one workshop and module', async () => {
  const connection = { query: async () => [[prompt]] };
  assert.deepEqual(await getPromptContext(connection, 115), prompt);
  assert.ok(promptMatchesRoute(prompt, 54, 88));
  assert.equal(promptMatchesRoute(prompt, 53, 88), false);
  assert.equal(promptMatchesRoute(prompt, 54, 87), false);
});

test('community access requires an answer for participants and bypasses admins', async () => {
  const connection = {
    query: async (sql) => sql.includes('FROM workshop_prompts wp') ? [[prompt]] : [[]],
  };
  assert.equal(await hasAnsweredPrompt(connection, 10, 115), false);
  const gate = requireCommunityAccess(connection);
  const response = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let passed = false;
  await gate({ params: { promptId: '115' }, user: { user_id: 10, is_admin: false } }, response, () => { passed = true; });
  assert.equal(response.statusCode, 403);
  assert.equal(passed, false);

  await gate({ params: { promptId: '115' }, user: { user_id: 12, user_type: 'guest', is_admin: false } }, response, () => { passed = true; });
  assert.equal(response.statusCode, 403);
  assert.equal(passed, false);

  await gate({ params: { promptId: '115' }, user: { user_id: 11, is_admin: true } }, response, () => { passed = true; });
  assert.equal(passed, true);
});

test('past completed prompts permit account analytics without an answer', async () => {
  const archivedPrompt = { ...prompt, moduleStatus: 'completed', workshopIsPast: 1 };
  const connection = { query: async (sql) => sql.includes('FROM workshop_prompts wp') ? [[archivedPrompt]] : [[]] };
  const gate = requireCommunityAccess(connection);
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  assert.equal(isArchivedPrompt(archivedPrompt), true);
  assert.equal(isArchivedPrompt({ ...archivedPrompt, workshopIsPast: 0 }), false);
  assert.equal(isArchivedPrompt({ ...archivedPrompt, moduleStatus: 'processing' }), false);
  let passed = false;
  await gate({ params: { promptId: '115' }, user: { user_id: 10, user_type: 'participant', is_admin: false } }, response, () => { passed = true; });
  assert.equal(passed, true);
  passed = false;
  await gate({ params: { promptId: '115' }, user: { user_id: 10, user_type: 'guest', is_admin: false } }, response, () => { passed = true; });
  assert.equal(passed, false);
  assert.equal(response.statusCode, 403);
});

test('workshop materials stay private until all modules complete and cannot be prepared while one is open', async () => {
  const connection = { query: async () => [[{ moduleCount: 2, readyCount: 1, completedCount: 1 }]] };
  assert.equal(await canViewWorkshopMaterials(connection, 54), false);
  assert.equal(await canEditWorkshopMaterials(connection, 54), false);
  connection.query = async () => [[{ moduleCount: 2, readyCount: 2, completedCount: 1 }]];
  assert.equal(await canViewWorkshopMaterials(connection, 54), false);
  assert.equal(await canEditWorkshopMaterials(connection, 54), true);
  connection.query = async () => [[{ moduleCount: 2, readyCount: 2, completedCount: 2 }]];
  assert.equal(await canViewWorkshopMaterials(connection, 54), true);
  assert.equal(await canEditWorkshopMaterials(connection, 54), true);
  connection.query = async () => [[{ moduleCount: 0, readyCount: null, completedCount: null }]];
  assert.equal(await canViewWorkshopMaterials(connection, 54), false);
  assert.equal(await canEditWorkshopMaterials(connection, 54), false);
});

test('RSVP remains locked when a module has no prompts or answers are incomplete', async () => {
  const queries = [];
  const connection = {
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('emptyModuleCount')) return [[{ moduleCount: 2, emptyModuleCount: 1 }]];
      if (sql.includes('requiredPromptCount')) return [[{ requiredPromptCount: 2 }]];
      if (sql.includes('completedPromptCount')) return [[{ completedPromptCount: 1 }]];
      throw new Error('Unexpected query');
    },
  };
  const result = await ensureWorkshopRsvpForCompletedPrompts({ connection: rsvpPool(connection), notificationQueue: {}, userId: 10, workshopId: 54 });
  assert.equal(result.eligible, false);
  assert.equal(queries.some((sql) => sql.includes('INSERT INTO workshop_rsvps')), false);
});

test('RSVP is created once after every workshop prompt is answered', async () => {
  let inserts = 0;
  const connection = {
    query: async (sql) => {
      if (sql.includes('emptyModuleCount')) return [[{ moduleCount: 2, emptyModuleCount: 0 }]];
      if (sql.includes('requiredPromptCount')) return [[{ requiredPromptCount: 3 }]];
      if (sql.includes('completedPromptCount')) return [[{ completedPromptCount: 3 }]];
      if (sql.includes('SELECT 1 FROM workshop_rsvps')) return [[]];
      if (sql.includes('INSERT INTO workshop_rsvps')) { inserts++; return [{ affectedRows: 1 }]; }
      throw new Error('Unexpected query');
    },
  };
  const jobs = [];
  const notificationQueue = { add: async (name, data) => jobs.push({ name, data }) };
  const result = await ensureWorkshopRsvpForCompletedPrompts({ connection: rsvpPool(connection), notificationQueue, userId: 10, workshopId: 54 });
  assert.equal(result.created, true);
  assert.equal(inserts, 1);
  assert.equal(jobs.length, 1);
});

test('a concurrent RSVP insert does not create a second RSVP or notice', async () => {
  const connection = {
    query: async (sql) => {
      if (sql.includes('emptyModuleCount')) return [[{ moduleCount: 2, emptyModuleCount: 0 }]];
      if (sql.includes('requiredPromptCount')) return [[{ requiredPromptCount: 3 }]];
      if (sql.includes('completedPromptCount')) return [[{ completedPromptCount: 3 }]];
      if (sql.includes('SELECT 1 FROM workshop_rsvps')) return [[]];
      if (sql.includes('INSERT INTO workshop_rsvps')) throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
      throw new Error('Unexpected query');
    },
  };
  let notices = 0;
  const result = await ensureWorkshopRsvpForCompletedPrompts({
    connection: rsvpPool(connection), notificationQueue: { add: async () => { notices++; } }, userId: 10, workshopId: 54,
  });
  assert.equal(result.alreadyExists, true);
  assert.equal(result.created, false);
  assert.equal(notices, 0);
});
