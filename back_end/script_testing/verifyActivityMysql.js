// Uses an explicit disposable socket; never reads .env or the application DB.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { saveOpenPromptResponse, moderateResponse } from '../services/responseActivityService.js';
import { listActivity, getActivity, pruneActivity } from '../services/activityService.js';
if (!process.env.ACTIVITY_TEST_SOCKET) throw new Error('An explicit disposable MySQL socket is required');
const config = { socketPath: process.env.ACTIVITY_TEST_SOCKET, user: 'root', timezone: 'Z', multipleStatements: true };
const admin = await mysql.createConnection(config);
const database = `activity_test_${randomUUID().replaceAll('-', '')}`;
let pool;
try {
  await admin.query(`CREATE DATABASE ${database}`);
  pool = mysql.createPool({ ...config, database, connectionLimit: 4 });
  await pool.query(`
    CREATE TABLE workshops (workshop_id INT PRIMARY KEY, workshop_date DATETIME) ENGINE=InnoDB;
    CREATE TABLE workshop_modules (workshop_module_id INT PRIMARY KEY, workshop_id INT, workshop_module_status VARCHAR(20)) ENGINE=InnoDB;
    CREATE TABLE workshop_prompts (workshop_prompt_id INT PRIMARY KEY, workshop_module_id INT, prompt_template_id INT) ENGINE=InnoDB;
    CREATE TABLE workshop_responses (workshop_response_id INT PRIMARY KEY AUTO_INCREMENT, user_id INT, workshop_prompt_id INT,
      workshop_response_content JSON, workshop_response_acceptance INT, moderation_status VARCHAR(20)) ENGINE=InnoDB;
    INSERT INTO workshops VALUES (1, '2030-01-01');
    INSERT INTO workshop_modules VALUES (2, 1, 'open');
    INSERT INTO workshop_prompts VALUES (3, 2, 4);`);
  await pool.query(await readFile(new URL('../migrations/create_activity_events.sql', import.meta.url), 'utf8'));
  await pool.query(await readFile(new URL('../migrations/add_activity_ticket_references.sql', import.meta.url), 'utf8'));
  const input = { workshopId: 1, moduleId: 2, promptId: 3, userId: 5, content: { answer: 'PRIVATE' }, requestId: randomUUID() };
  const submitted = await Promise.all([saveOpenPromptResponse(pool, input), saveOpenPromptResponse(pool, input)]);
  assert.deepEqual(submitted.map(x => x.status).sort(), [201, 409]);
  let history = await listActivity(pool, {});
  assert.equal(history.events.length, 1);
  assert.equal(history.events[0].eventType, 'response.submitted');
  assert.ok(!JSON.stringify(history).includes('PRIVATE'));
  const responseId = history.events[0].responseId;
  const results = await Promise.all([1, 2].map(() => moderateResponse(pool, { responseId, status: 'declined', actorUserId: 8 })));
  assert.equal(results.filter(x => x.changed).length, 1);
  history = await listActivity(pool, { userId: '5' });
  assert.equal(history.events.length, 2);
  assert.equal(history.events[0].actorUserId, '8');
  assert.deepEqual(history.events[0].metadata, { from: 'pending', to: 'declined' });
  await pool.query("CREATE TRIGGER reject_activity BEFORE INSERT ON activity_events FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'test writer failure'");
  await assert.rejects(saveOpenPromptResponse(pool, { ...input, content: { answer: 'REPLACED' } }));
  const [[unchanged]] = await pool.query('SELECT moderation_status, workshop_response_content FROM workshop_responses WHERE workshop_response_id = ?', [responseId]);
  assert.equal(unchanged.moderation_status, 'declined');
  assert.equal(unchanged.workshop_response_content.answer, 'PRIVATE');
  await pool.query('DROP TRIGGER reject_activity');
  await saveOpenPromptResponse(pool, input);
  await pool.query('UPDATE activity_events SET occurred_at = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND');
  const page1 = await listActivity(pool, { limit: '1', userId: '5' });
  const page2 = await listActivity(pool, { limit: '1', userId: '5', cursor: page1.nextCursor });
  assert.notEqual(page1.events[0].id, page2.events[0].id);
  assert.ok(BigInt(page1.events[0].id) > BigInt(page2.events[0].id));
  assert.equal((await getActivity(pool, page1.events[0].id)).id, page1.events[0].id);
  await pool.query('UPDATE activity_events SET occurred_at = UTC_TIMESTAMP(3) - INTERVAL 91 DAY WHERE id = ?', [page1.events[0].id]);
  assert.equal(await getActivity(pool, page1.events[0].id), null);
  assert.equal((await listActivity(pool, {})).events.length, 2);
  assert.deepEqual(await pruneActivity(pool), { deleted: 1, batchLimitReached: false });
  console.log('PASS: migration, concurrent submissions/moderation, atomic rollback, privacy, cursor ties, detail and retention on disposable MySQL');
} finally {
  await pool?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${database}`);
  await admin.end();
}
