// ACTIVITY_TEST_SOCKET=/private/path/mysql.sock node script_testing/verifyJourneyActivityMysql.js
// Actual API/worker code, disposable MySQL, in-memory queues, recording providers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { state } from './notificationAudit/state.js';
import { createGuestWorkshopToken } from '../services/guestWorkshopLinks.js';
if (!process.env.ACTIVITY_TEST_SOCKET) throw new Error('Explicit disposable MySQL socket required');
const database = `activity_journey_${randomUUID().replaceAll('-', '')}`;
const db = await mysql.createConnection({ socketPath: process.env.ACTIVITY_TEST_SOCKET, user: 'root', multipleStatements: true, timezone: 'Z' });
process.env.ACTIVITY_TEST_DATABASE = database;
process.env.DISABLE_APP_LISTEN = 'true';
process.env.DISABLE_NOTIFICATION_JOBS = 'false';
process.env.ACCESS_TOKEN_SECRET = 'disposable-activity-fixture';
process.env.APP_BASE_URL = 'http://localhost:5173';
register('./activityAudit/mockLoader.js', import.meta.url);
let server;
try {
  await db.query(`CREATE DATABASE ${database}`);
  await db.query(`USE ${database}`);
  await db.query(`
    CREATE TABLE users (user_id INT PRIMARY KEY AUTO_INCREMENT, username VARCHAR(255) UNIQUE, email VARCHAR(255) UNIQUE,
      first_name VARCHAR(255), last_name VARCHAR(255), user_password VARCHAR(255), user_type VARCHAR(20),
      user_phone VARCHAR(50), avatar_config JSON, notification_settings JSON, email_verified BOOLEAN DEFAULT FALSE) ENGINE=InnoDB;
    CREATE TABLE workshops (workshop_id INT PRIMARY KEY, workshop_date DATETIME, workshop_name VARCHAR(100),
      workshop_description TEXT, workshop_location VARCHAR(255)) ENGINE=InnoDB;
    CREATE TABLE workshop_modules (workshop_module_id INT PRIMARY KEY, workshop_id INT, workshop_module_status VARCHAR(20), workshop_module_name VARCHAR(100)) ENGINE=InnoDB;
    CREATE TABLE workshop_prompts (workshop_prompt_id INT PRIMARY KEY, workshop_module_id INT, prompt_template_id INT) ENGINE=InnoDB;
    CREATE TABLE workshop_responses (workshop_response_id INT PRIMARY KEY AUTO_INCREMENT, user_id INT, workshop_prompt_id INT,
      workshop_response_content JSON, workshop_response_acceptance INT, moderation_status VARCHAR(20)) ENGINE=InnoDB;
    CREATE TABLE workshop_rsvps (user_id INT, workshop_id INT, rsvp_confirmation_status VARCHAR(20) DEFAULT 'unconfirmed',
      checked_in BOOLEAN DEFAULT FALSE, checked_in_at DATETIME, UNIQUE KEY (user_id, workshop_id)) ENGINE=InnoDB;
    INSERT INTO workshops VALUES (1, UTC_TIMESTAMP() + INTERVAL 30 DAY, 'Fixture', '', 'Private venue');
    INSERT INTO workshop_modules VALUES (2, 1, 'open', 'Fixture module');
    INSERT INTO workshop_prompts VALUES (3, 2, 4), (4, 2, 4);
    INSERT INTO users (user_id, username, email, user_type, email_verified) VALUES (1, 'admin', 'admin@example.invalid', 'admin', TRUE);`);
  await db.query(await readFile(new URL('../migrations/create_activity_events.sql', import.meta.url), 'utf8'));
  await db.query(await readFile(new URL('../migrations/add_activity_ticket_references.sql', import.meta.url), 'utf8'));
  await db.query(await readFile(new URL('../migrations/create_guest_workshop_reminders.sql', import.meta.url), 'utf8'));
  const { app } = await import('../app.js');
  await import('../workers/notificationWorker.js');
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, body, token, method = 'POST') => {
    const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
    const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = raw; }
    return { status: response.status, data, requestId: response.headers.get('x-request-id') };
  };
  const history = async () => (await db.query('SELECT * FROM activity_events ORDER BY id'))[0];
  const count = async type => (await history()).filter(e => e.event_type === type).length;
  const health = await fetch(`${base}/health`); assert.equal((await health.json()).ok, true);
  const email = 'private-guest@example.invalid';
  const responses = [{ promptId: 3, content: { answer: 'PRIVATE_ANSWER' } }, { promptId: 4, content: { answer: 'PRIVATE_ANSWER_2' } }];
  // An activity failure rolls back the guest account and all saved answers.
  const reject = async type => db.query(`CREATE TRIGGER fail_activity BEFORE INSERT ON activity_events FOR EACH ROW
    BEGIN IF NEW.event_type = '${type}' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fixture failure'; END IF; END`);
  const allow = () => db.query('DROP TRIGGER fail_activity');
  await reject('guest.responses_saved');
  assert.equal((await call('/homepage/responses', { email, workshopId: 1, responses: [responses[0]] })).status, 500);
  assert.equal((await db.query('SELECT * FROM users WHERE email = ?', [email]))[0].length, 0);
  assert.equal((await db.query('SELECT * FROM workshop_responses'))[0].length, 0);
  await allow();
  const partial = await call('/homepage/responses', { email, workshopId: 1, responses: [responses[0]] });
  assert.equal(partial.status, 201); assert.equal(partial.data.rsvpEarned, false);
  const userId = partial.data.userId;
  assert.equal(await count('guest.responses_saved'), 1); assert.equal(await count('rsvp.earned'), 0);
  const partialEvent = (await history()).find(e => e.event_type === 'guest.responses_saved');
  assert.deepEqual(partialEvent.metadata, { savedCount: 1 }); assert.equal(partialEvent.request_id, partial.requestId);
  const job = state.jobs.find(j => j.name === 'guestRegistrationInvite');
  assert.equal(job.data._activity.requestId, partial.requestId);
  await state.workers.get('notificationQueue')(job);
  assert.equal(state.emails.length, 1); assert.equal(state.texts.length, 0);
  const accepted = (await history()).find(e => e.event_type === 'notification.provider_accepted');
  assert.equal(accepted.user_id, userId); assert.equal(accepted.request_id, partial.requestId); assert.equal(accepted.job_id, job.id);
  const guestToken = createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET, { userId, email, workshopId: 1 });
  assert.equal((await call('/homepage/responses', { email, workshopId: 1, responses })).data.status, 'guest_link_required');
  assert.equal((await call('/homepage/responses', { guestToken: 'invalid', workshopId: 1, responses })).status, 403);
  const repeat = await call('/homepage/responses', { guestToken, workshopId: 1, responses: [responses[0]] });
  assert.equal(repeat.data.insertedCount, 0); assert.equal(await count('guest.responses_saved'), 1);
  await reject('rsvp.earned');
  assert.equal((await call('/homepage/responses', { guestToken, workshopId: 1, responses })).status, 500);
  assert.equal(await count('guest.responses_saved'), 1);
  assert.equal((await db.query('SELECT * FROM workshop_responses WHERE user_id = ?', [userId]))[0].length, 1);
  assert.equal((await db.query('SELECT * FROM workshop_rsvps WHERE user_id = ?', [userId]))[0].length, 0);
  await allow();
  const finish = await Promise.all([1, 2].map(() => call('/homepage/responses', { guestToken, workshopId: 1, responses })));
  assert.ok(finish.every(r => r.status === 201)); assert.deepEqual(finish.map(r => r.data.insertedCount).sort(), [0, 1]);
  assert.equal(await count('guest.responses_saved'), 2); assert.equal(await count('rsvp.earned'), 1);
  const registration = { username: 'fixture-upgrade', email, first_name: 'Fixture', last_name: 'Guest', user_password: 'private-test-password', user_phone: '0000000000', guestToken, notification_settings: { channel: 'none' } };
  await reject('guest.upgraded');
  assert.equal((await call('/users/registration', registration)).status, 500);
  assert.equal((await db.query('SELECT user_type FROM users WHERE user_id = ?', [userId]))[0][0].user_type, 'guest');
  await allow();
  const upgrades = await Promise.all([1, 2].map(() => call('/users/registration', registration)));
  assert.equal(upgrades.filter(r => r.status === 201).length, 1);
  assert.equal(await count('guest.upgraded'), 1);
  assert.equal((await db.query('SELECT * FROM workshop_responses WHERE user_id = ?', [userId]))[0].length, 2);
  assert.equal((await db.query('SELECT * FROM workshop_rsvps WHERE user_id = ?', [userId]))[0].length, 1);
  const token = jwt.sign({ user_id: userId, email }, process.env.ACCESS_TOKEN_SECRET);
  const adminToken = jwt.sign({ user_id: 1, email: 'admin@example.invalid' }, process.env.ACCESS_TOKEN_SECRET);
  const updatePath = `/workshops/1/rsvp/${userId}/update`;
  const confirms = await Promise.all([1, 2].map(() => call(updatePath, { confirmed: true }, token, 'PUT')));
  assert.ok(confirms.every(r => r.status === 200)); assert.equal(await count('rsvp.confirmed'), 1);
  await call(updatePath, { confirmed: false }, token, 'PUT'); await call(updatePath, { confirmed: false }, token, 'PUT');
  assert.equal(await count('rsvp.unconfirmed'), 1);
  await reject('rsvp.confirmed');
  assert.equal((await call(updatePath, { confirmed: true }, token, 'PUT')).status, 500);
  assert.equal((await db.query('SELECT rsvp_confirmation_status FROM workshop_rsvps WHERE user_id = ?', [userId]))[0][0].rsvp_confirmation_status, 'unconfirmed');
  await allow();
  const checkinToken = jwt.sign({ type: 'rsvp_checkin', workshop_id: 1, user_id: userId }, process.env.ACCESS_TOKEN_SECRET);
  await reject('rsvp.checked_in');
  assert.equal((await call(`/workshops/rsvp/checkin/${checkinToken}`, {}, adminToken)).status, 500);
  assert.equal((await db.query('SELECT checked_in FROM workshop_rsvps WHERE user_id = ?', [userId]))[0][0].checked_in, 0);
  await allow();
  const checkins = await Promise.all([1, 2].map(() => call(`/workshops/rsvp/checkin/${checkinToken}`, {}, adminToken)));
  assert.ok(checkins.every(r => r.status === 200)); assert.equal(await count('rsvp.checked_in'), 1);
  const checked = (await history()).find(e => e.event_type === 'rsvp.checked_in');
  assert.equal(checked.actor_user_id, 1); assert.equal(checked.user_id, userId);
  await state.workers.get('notificationQueue')(job); // Upgraded guest: skip stale invite.
  assert.equal(state.emails.length, 1);
  assert.ok((await history()).some(e => e.event_type === 'notification.skipped' && e.metadata.reason === 'state_changed'));
  const queue = (await import('../queues/notificationQueue.js')).default;
  process.env.DISABLE_NOTIFICATION_JOBS = 'true';
  assert.equal(await queue.add('confirmEmail', { userId, email, confirmToken: 'PRIVATE_TOKEN' }), null);
  assert.ok((await history()).some(e => e.metadata.reason === 'disabled'));
  const read = await call(`/admin/activity?userId=${userId}`, {}, adminToken, 'GET');
  assert.equal(read.status, 200);
  assert.ok(read.data.events.some(e => e.eventType === 'guest.upgraded'));
  assert.equal((await call('/admin/activity', {}, token, 'GET')).status, 403);
  await db.query("UPDATE users SET user_type = 'user' WHERE user_id = 1");
  assert.equal((await call('/admin/activity', {}, adminToken, 'GET')).status, 403);
  const serialized = JSON.stringify(await history());
  for (const secret of [email, 'PRIVATE_ANSWER', 'PRIVATE_TOKEN', guestToken, 'private-test-password']) assert.ok(!serialized.includes(secret));
  console.log('PASS: real API/worker guest save+upgrade, rollback, concurrency, RSVP transitions, notification correlation/skips, admin read permissions and privacy');
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  const { pools } = await import('./activityAudit/mysql.js');
  await Promise.all(pools.map(pool => pool.end()));
  await db.query(`DROP DATABASE IF EXISTS ${database}`);
  await db.end();
}
