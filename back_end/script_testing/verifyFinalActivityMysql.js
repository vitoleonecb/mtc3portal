// Full API/worker audit on disposable MySQL. Stripe, Redis and delivery providers
// are replaced by fail-closed / recording mocks via the explicit fixture loader.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import dayjs from 'dayjs';
import { state } from './notificationAudit/state.js';
import { paymentFixtures } from './activityAudit/stripe.js';
if (!process.env.ACTIVITY_TEST_SOCKET) throw new Error('Explicit disposable MySQL socket required');
const database = `activity_journey_${randomUUID().replaceAll('-', '')}`;
const db = await mysql.createConnection({ socketPath: process.env.ACTIVITY_TEST_SOCKET, user: 'root', multipleStatements: true, timezone: 'Z' });
Object.assign(process.env, { ACTIVITY_TEST_DATABASE: database, DISABLE_APP_LISTEN: 'true', DISABLE_NOTIFICATION_JOBS: 'false',
  ACCESS_TOKEN_SECRET: 'activity-fixture-secret', STRIPE_SECRET_KEY: 'sk_test_fixture', STRIPE_WEBHOOK_SECRET: 'fixture-only' });
register('./activityAudit/mockLoader.js', import.meta.url);
let server;
try {
  await db.query(`CREATE DATABASE ${database}`); await db.query(`USE ${database}`);
  await db.query(`
    CREATE TABLE users (user_id INT PRIMARY KEY AUTO_INCREMENT, username VARCHAR(255) UNIQUE, email VARCHAR(255) UNIQUE,
      first_name VARCHAR(255), last_name VARCHAR(255), user_password VARCHAR(255), user_type VARCHAR(20),
      user_phone VARCHAR(50), avatar_config JSON, notification_settings JSON, email_verified BOOLEAN DEFAULT FALSE) ENGINE=InnoDB;
    CREATE TABLE workshops (workshop_id INT PRIMARY KEY, workshop_date DATETIME, workshop_name VARCHAR(100)) ENGINE=InnoDB;
    CREATE TABLE workshop_modules (workshop_module_id INT PRIMARY KEY, workshop_id INT, workshop_module_status VARCHAR(20), workshop_module_name VARCHAR(100)) ENGINE=InnoDB;
    CREATE TABLE workshop_prompts (workshop_prompt_id INT PRIMARY KEY, workshop_module_id INT, prompt_template_id INT) ENGINE=InnoDB;
    CREATE TABLE workshop_responses (workshop_response_id INT PRIMARY KEY AUTO_INCREMENT, user_id INT, workshop_prompt_id INT,
      workshop_response_acceptance INT DEFAULT 0) ENGINE=InnoDB;
    CREATE TABLE showcases (showcase_id INT PRIMARY KEY, showcase_date DATETIME, showcase_name VARCHAR(100)) ENGINE=InnoDB;
    CREATE TABLE showcase_tickets (ticket_id INT PRIMARY KEY AUTO_INCREMENT, showcase_id INT, user_id INT,
      ticket_type VARCHAR(20), ticket_status VARCHAR(20), price_paid DECIMAL(8,2), stripe_payment_intent_id VARCHAR(100) UNIQUE,
      UNIQUE KEY (showcase_id, user_id)) ENGINE=InnoDB;
    CREATE TABLE user_subscriptions (subscription_id INT PRIMARY KEY AUTO_INCREMENT, user_id INT, status VARCHAR(20)) ENGINE=InnoDB;
    CREATE TABLE monthly_showcase_notifications (\`year_month\` VARCHAR(7) PRIMARY KEY, status VARCHAR(20), showcase_id INT, sent_at DATETIME) ENGINE=InnoDB;
    INSERT INTO workshops VALUES (1, UTC_TIMESTAMP() + INTERVAL 30 DAY, 'Fixture'), (2, UTC_TIMESTAMP() + INTERVAL 40 DAY, 'Other');
    INSERT INTO workshop_modules VALUES (2, 1, 'pending', 'Fixture module');
    INSERT INTO users (user_id, username, email, user_type, email_verified) VALUES (1, 'admin', 'admin@example.invalid', 'admin', TRUE);`);
  for (const file of ['create_activity_events.sql', 'add_activity_ticket_references.sql', 'create_cycle_tables.sql']) {
    await db.query(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  for (let id = 10; id <= 17; id++) await db.query('INSERT INTO showcases VALUES (?, UTC_TIMESTAMP() + INTERVAL 30 DAY, ?)', [id, 'Fixture']);
  await db.query('UPDATE showcases SET showcase_date = UTC_TIMESTAMP() - INTERVAL 1 DAY WHERE showcase_id = 16');
  const { app } = await import('../app.js');
  await import('../workers/moduleWorker.js'); await import('../workers/notificationWorker.js');
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, body, token, method = 'POST') => {
    const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
    const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = raw; }
    return { status: response.status, data, requestId: response.headers.get('x-request-id') };
  };
  const history = async type => (await db.query('SELECT * FROM activity_events WHERE event_type = ? ORDER BY id', [type]))[0];
  const reject = type => db.query(`CREATE TRIGGER fail_activity BEFORE INSERT ON activity_events FOR EACH ROW BEGIN IF NEW.event_type = '${type}' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fixture failure'; END IF; END`);
  const allow = () => db.query('DROP TRIGGER fail_activity');
  const tokenFor = (id, email) => jwt.sign({ user_id: id, email }, process.env.ACCESS_TOKEN_SECRET);
  const admin = tokenFor(1, 'admin@example.invalid');
  assert.equal((await (await fetch(`${base}/health`)).json()).ok, true);

  const registration = { username: 'fixture-user', email: 'PRIVATE@example.invalid', first_name: 'Fixture', last_name: 'User', user_password: 'PRIVATE_PASSWORD', user_phone: '0000000000' };
  await reject('account.created');
  assert.equal((await call('/users/registration', registration)).status, 500);
  assert.equal((await db.query('SELECT * FROM users WHERE email = ?', [registration.email]))[0].length, 0);
  await allow();
  const registered = await call('/users/registration', registration); assert.equal(registered.status, 201);
  const userId = registered.data.insertId;
  assert.equal((await history('account.created')).length, 1);
  assert.equal((await call('/users/registration', registration)).status, 400);
  assert.equal((await call('/users/login', { email: 'UNKNOWN@example.invalid', password: 'PRIVATE' })).status, 401);
  assert.equal((await call('/users/login', { email: registration.email, password: 'WRONG' })).status, 401);
  assert.equal((await call('/users/login', {})).status, 400);
  const login = await call('/users/login', { email: registration.email, password: registration.user_password });
  assert.equal(login.status, 200); const token = login.data.accessToken;
  assert.equal((await history('auth.login_failed')).length, 3);
  assert.equal((await history('auth.login_failed'))[0].user_id, null);
  assert.equal((await history('auth.login_failed'))[1].actor_user_id, null);
  assert.equal((await history('auth.login_succeeded')).length, 1);
  await reject('auth.login_succeeded');
  assert.equal((await call('/users/login', { email: registration.email, password: registration.user_password })).status, 200);
  await allow();
  const proof = jwt.sign({ type: 'email_confirm', user_id: userId }, process.env.ACCESS_TOKEN_SECRET);
  assert.equal((await call('/users/confirm-email?token=invalid', {}, undefined, 'GET')).status, 400);
  await reject('account.email_verified');
  assert.equal((await call(`/users/confirm-email?token=${proof}`, {}, undefined, 'GET')).status, 500);
  assert.equal((await db.query('SELECT email_verified FROM users WHERE user_id = ?', [userId]))[0][0].email_verified, 0);
  await allow();
  const verified = await Promise.all([1, 2].map(() => call(`/users/confirm-email?token=${proof}`, {}, undefined, 'GET')));
  assert.ok(verified.every(r => r.status === 200)); assert.equal((await history('account.email_verified')).length, 1);

  assert.equal((await call('/workshops/2/modules/2', { newStatus: 'open' }, admin, 'PUT')).status, 404);
  assert.equal((await call('/workshops/1/modules/2', { newStatus: 'invalid' }, admin, 'PUT')).status, 400);
  assert.equal((await call('/workshops/1/modules/2', { newStatus: 'open' }, token, 'PUT')).status, 403);
  const manual = await Promise.all([1, 2].map(() => call('/workshops/1/modules/2', { newStatus: 'open' }, admin, 'PUT')));
  assert.ok(manual.every(r => r.status === 201)); assert.equal((await history('module.status_changed')).length, 1);
  await call('/workshops/1/modules/2', { newStatus: 'pending' }, admin, 'PUT');
  const moduleWorker = state.workers.get('moduleQueue');
  const contextId = randomUUID();
  for (const [id, name] of [['open-fixture', 'openModule'], ['process-fixture', 'processModule'], ['complete-fixture', 'completeModule']]) {
    await db.query("INSERT INTO cycle_jobs (workshop_id,module_id,bullmq_job_id,job_name,scheduled_for,status) VALUES (1,2,?,?,UTC_TIMESTAMP(),'pending')", [id, name]);
  }
  const job = (id, name) => ({ id, name, data: { moduleId: 2, workshopId: 1, _activity: { requestId: contextId } } });
  await moduleWorker(job('open-fixture', 'openModule')); await moduleWorker(job('open-fixture', 'openModule'));
  assert.equal(state.jobs.filter(j => j.name === 'moduleOpen').length, 1);
  await reject('module.status_changed');
  await assert.rejects(moduleWorker(job('process-fixture', 'processModule')));
  assert.equal((await db.query('SELECT workshop_module_status FROM workshop_modules WHERE workshop_module_id=2'))[0][0].workshop_module_status, 'open');
  assert.equal((await db.query("SELECT status FROM cycle_jobs WHERE bullmq_job_id='process-fixture'"))[0][0].status, 'pending');
  await allow();
  await moduleWorker(job('process-fixture', 'processModule')); await moduleWorker(job('complete-fixture', 'completeModule'));
  await moduleWorker(job('open-fixture', 'openModule'));
  assert.equal((await history('module.status_changed')).length, 5);
  assert.equal((await history('module.status_changed')).at(-1).request_id, contextId);

  // Manual AI action: HTTP authorization, phase/approval gates and queue reuse.
  // No AI worker/provider runs in this fixture.
  await db.query("INSERT INTO workshop_modules VALUES (8,1,'open','AI fixture'); INSERT INTO workshop_prompts VALUES (30,8,4)");
  const analysisPath = '/workshops/1/modules/8/prompts/30/ai-analysis';
  assert.equal((await call(analysisPath, {})).status, 401);
  assert.equal((await call(analysisPath, {}, token)).status, 403);
  assert.equal((await call('/workshops/1/modules/2/prompts/30/ai-analysis', {}, admin)).status, 404);
  assert.equal((await call(analysisPath, {}, admin)).status, 409);
  await db.query("UPDATE workshop_modules SET workshop_module_status='processing' WHERE workshop_module_id=8");
  assert.equal((await call(analysisPath, {}, admin)).status, 409);
  await db.query('INSERT INTO workshop_responses (user_id,workshop_prompt_id,workshop_response_acceptance) VALUES (?,30,1)', [userId]);
  const analysisRequests = await Promise.all([call(analysisPath, {}, admin), call(analysisPath, {}, admin)]);
  assert.ok(analysisRequests.every(result => result.status === 202 && result.data.jobId === 'manual-ai-30'));
  assert.equal(state.jobs.filter(job => job.queue === 'aiAnalysisQueue').length, 1);

  await db.query("INSERT INTO users (user_id,username,email,user_type,email_verified) VALUES (200,'guest','guest@example.invalid','guest',FALSE),(201,'member','member@example.invalid','user',TRUE)");
  await db.query("INSERT INTO user_subscriptions (user_id,status) VALUES (?,'active'),(201,'active')", [userId]);
  const member = tokenFor(201, 'member@example.invalid');
  const intent = (id, showcaseId, owner = userId, email) => ({ id, status: 'succeeded', currency: 'usd', amount: 3000, amount_received: 3000,
    metadata: { type: 'showcase_ticket', showcase_id: String(showcaseId), user_id: String(owner), ...(email ? { email } : {}) } });
  const webhook = async (pi, signature = 'fixture-signature') => {
    const response = await fetch(`${base}/api/stripe/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': signature }, body: JSON.stringify({ type: 'payment_intent.succeeded', data: { object: pi } }) });
    return response.status;
  };
  paymentFixtures.set('pi_invalid', { ...intent('pi_invalid', 10), currency: 'eur' });
  assert.equal((await call('/stripe/confirm-ticket/10', { paymentIntentId: 'pi_invalid' }, token)).status, 422);
  assert.equal((await history('payment.confirmation_rejected')).length, 1);
  const paid = intent('pi_paid', 10); paymentFixtures.set(paid.id, paid);
  const race = await Promise.all([call('/stripe/confirm-ticket/10', { paymentIntentId: paid.id }, token), webhook(paid)]);
  assert.ok([200,201].includes(race[0].status)); assert.equal(race[1], 200);
  assert.equal((await history('ticket.created')).filter(e => e.showcase_id === 10).length, 1);
  assert.equal(state.jobs.filter(j => j.name === 'showcaseTicket' && j.data.showcaseId === 10).length, 1);
  const ticketNotice = state.jobs.find(j => j.name === 'showcaseTicket' && j.data.showcaseId === 10);
  await db.query('UPDATE users SET notification_settings = ? WHERE user_id = ?', [JSON.stringify({ channel: 'email', showcase_ticket: true }), userId]);
  await state.workers.get('notificationQueue')({ ...ticketNotice, attemptsMade: 0 });
  const noticeHistory = (await history('notification.provider_accepted')).filter(e => e.showcase_id === 10);
  assert.equal(noticeHistory.length, 1);
  assert.equal(noticeHistory[0].ticket_id, ticketNotice.data.ticketId);
  assert.equal(noticeHistory[0].request_id, ticketNotice.data._activity.requestId);
  assert.equal(await webhook(paid), 200);
  const publicPaid = intent('pi_public', 11, 200, 'guest@example.invalid'); paymentFixtures.set(publicPaid.id, publicPaid);
  assert.equal((await call('/stripe/public/confirm-ticket/11', { email: 'wrong@example.invalid', paymentIntentId: publicPaid.id })).status, 422);
  assert.equal((await call('/stripe/public/confirm-ticket/11', { email: 'guest@example.invalid', paymentIntentId: publicPaid.id })).status, 201);
  assert.equal(await webhook(publicPaid), 200);
  assert.equal((await history('ticket.created')).filter(e => e.showcase_id === 11).length, 1);
  const retry = intent('pi_retry', 12);
  assert.equal(await webhook(retry, 'invalid'), 400);
  await reject('ticket.created'); assert.equal(await webhook(retry), 500);
  assert.equal((await db.query('SELECT * FROM showcase_tickets WHERE showcase_id=12'))[0].length, 0); await allow();
  assert.equal(await webhook(retry), 200); assert.equal(await webhook(retry), 200);
  assert.equal(state.jobs.filter(j => j.name === 'showcaseTicket' && j.data.showcaseId === 12).length, 1);

  const claims = await Promise.all([1, 2].map(() => call('/showcases/13/claim-membership-ticket', {}, token)));
  assert.deepEqual(claims.map(r => r.status).sort(), [200, 201]);
  const ticketId = claims[0].data.ticket.ticket_id;
  assert.equal((await history('ticket.claimed')).length, 1);
  assert.equal((await call(`/showcases/tickets/${ticketId}/cancel`, {}, member, 'PUT')).status, 404);
  await call(`/showcases/tickets/${ticketId}/unconfirm`, {}, token, 'PUT');
  await call(`/showcases/tickets/${ticketId}/confirm`, {}, token, 'PUT');
  await reject('ticket.cancelled');
  assert.equal((await call(`/showcases/tickets/${ticketId}/cancel`, {}, token, 'PUT')).status, 500); await allow();
  assert.equal((await db.query('SELECT ticket_status FROM showcase_tickets WHERE ticket_id=?', [ticketId]))[0][0].ticket_status, 'confirmed');
  await call(`/showcases/tickets/${ticketId}/cancel`, {}, token, 'PUT');
  assert.equal((await call(`/showcases/tickets/${ticketId}/cancel`, {}, token, 'PUT')).status, 404);
  await call('/showcases/13/claim-membership-ticket', {}, token);
  assert.equal((await history('ticket.cancelled')).length, 1); assert.equal((await history('ticket.claimed')).length, 2);
  const batch = await call('/showcases/14/batch-tickets', {}, admin); assert.equal(batch.data.ticketsCreated, 2);
  assert.equal((await call('/showcases/14/batch-tickets', {}, admin)).data.ticketsCreated, 0);
  assert.equal((await call('/showcases/16/claim-membership-ticket', {}, token)).status, 410);
  await db.query("INSERT INTO monthly_showcase_notifications (\`year_month\`,status) VALUES (?,'pending')", [dayjs().format('YYYY-MM')]);
  const fallback = { id: 'batch-fixture', name: 'showcaseCreatedFallback', data: { showcaseId: 15 }, attemptsMade: 0 };
  await state.workers.get('notificationQueue')(fallback); await state.workers.get('notificationQueue')(fallback);
  assert.equal((await history('ticket.created')).filter(e => e.showcase_id === 15).length, 2);
  assert.ok((await history('ticket.created')).filter(e => e.showcase_id === 15).every(e => e.job_id === 'batch-fixture' && e.actor_kind === 'system'));
  const read = await call(`/admin/activity?showcaseId=13&ticketId=${ticketId}`, {}, admin, 'GET');
  assert.equal(read.status, 200); assert.equal(read.data.events.length, 5);
  const allHistory = JSON.stringify((await db.query('SELECT * FROM activity_events'))[0]);
  for (const secret of ['PRIVATE', 'UNKNOWN@example', 'guest@example', 'pi_paid', 'pi_public', proof, token]) assert.ok(!allHistory.includes(secret));
  console.log('PASS: account/login/verification, manual+scheduled lifecycle, paid/public/webhook race+retry, ticket claims/batches/status changes, filters and privacy');
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  const { pools } = await import('./activityAudit/mysql.js'); await Promise.all(pools.map(pool => pool.end()));
  await db.query(`DROP DATABASE IF EXISTS ${database}`); await db.end();
}
