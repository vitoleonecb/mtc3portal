// Uses the real LOCAL schema with owned temporary fixtures. No live providers,
// no real Redis, no global failure triggers, no writes to existing participants.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { state } from './notificationAudit/state.js';
import { paymentFixtures, createdPayments } from './activityAudit/localStripe.js';
dotenv.config();
assert.ok(['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST));
assert.equal(process.env.DB_DATABASE, 'mtc3_dev');
Object.assign(process.env, { DISABLE_APP_LISTEN: 'true', DISABLE_NOTIFICATION_JOBS: 'false',
  ACCESS_TOKEN_SECRET: 'local-activity-audit-only', STRIPE_SECRET_KEY: 'sk_test_fixture', STRIPE_WEBHOOK_SECRET: 'fixture-only',
  POSTMARK_SERVER_TOKEN: 'fixture', TWILIO_ACCOUNT_SID: 'fixture', TWILIO_AUTH_TOKEN: 'fixture', TWILIO_FROM_NUMBER: '+10000000000' });
register('./activityAudit/localLoader.js', import.meta.url);
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z' });
const run = randomUUID();
const email = `activity-${run}@example.invalid`;
const guestEmail = `activity-guest-${run}@example.invalid`;
const username = `audit_${run.slice(0, 12)}`;
const requests = new Set();
const showcases = [];
let server, userId, adminId, workshopId, moduleId;
try {
  const [columns] = await db.query('SHOW COLUMNS FROM activity_events');
  assert.ok(['showcase_id', 'ticket_id'].every(name => columns.some(c => c.Field === name)), 'Apply ticket-reference migration first');
  const { app } = await import('../app.js');
  await import('../workers/notificationWorker.js');
  await import('../workers/moduleWorker.js');
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, body, token, method = 'POST') => {
    const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
    requests.add(response.headers.get('x-request-id'));
    const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = raw; }
    return { status: response.status, data, requestId: response.headers.get('x-request-id') };
  };
  const events = async type => (await db.query('SELECT * FROM activity_events WHERE user_id = ? AND event_type = ? ORDER BY id', [userId, type]))[0];
  const deliver = async job => { assert.ok(job, 'Expected queued notice'); await state.workers.get('notificationQueue')({ ...job, attemptsMade: 0 }); };
  assert.equal((await (await fetch(`${base}/health`)).json()).ok, true);
  const registration = await call('/users/registration', { username, email, first_name: 'Logging', last_name: 'Fixture', user_password: 'PRIVATE_TEST_PASSWORD', user_phone: '0000000000', notification_settings: { channel: 'both', showcase_ticket: true } });
  assert.equal(registration.status, 201); userId = registration.data.insertId;
  await deliver(state.jobs.find(j => j.name === 'confirmEmail' && j.data.userId === userId));
  assert.equal((await events('account.created')).length, 1);
  const login = await call('/users/login', { email, password: 'PRIVATE_TEST_PASSWORD' });
  assert.equal(login.status, 200); const token = login.data.accessToken;
  assert.equal((await call('/users/login', { email, password: 'wrong' })).status, 401);
  const confirmation = state.jobs.find(j => j.name === 'confirmEmail' && j.data.userId === userId);
  for (let i = 0; i < 2; i++) assert.equal((await call(`/users/confirm-email?token=${confirmation.data.confirmToken}`, undefined, undefined, 'GET')).status, 200);
  assert.equal((await events('account.email_verified')).length, 1);
  const [admin] = await db.execute(`INSERT INTO users (username,email,first_name,last_name,user_password,user_phone,user_type,email_verified)
    VALUES (?,?,'Logging','Admin',?,'0000000000','admin',TRUE)`, [`admin_${run.slice(0,12)}`, `admin-${email}`, 'x'.repeat(60)]);
  adminId = admin.insertId;
  const adminToken = jwt.sign({ user_id: adminId, email: `admin-${email}` }, process.env.ACCESS_TOKEN_SECRET);
  const searchPath = `/admin/activity/accounts?${new URLSearchParams({ q: email })}`;
  assert.equal((await call(searchPath, undefined, undefined, 'GET')).status, 401);
  assert.equal((await call(searchPath, undefined, token, 'GET')).status, 403);
  for (const q of [email, username]) {
    const found = await call(`/admin/activity/accounts?${new URLSearchParams({ q })}`, undefined, adminToken, 'GET');
    assert.equal(found.status, 200);
    assert.deepEqual(found.data, { accounts: [{ id: String(userId), username, email, userType: 'user' }], hasMore: false });
  }
  const participantHistory = await call(`/admin/activity?userId=${userId}`, undefined, adminToken, 'GET');
  assert.equal(participantHistory.status, 200);
  assert.ok(participantHistory.data.events.some(event => event.eventType === 'account.created'));
  assert.ok(participantHistory.data.events.every(event => event.userId === String(userId)));
  const [workshop] = await db.execute(`INSERT INTO workshops (workshop_name, workshop_description,workshop_date,workshop_location,workshop_public)
    VALUES (?, 'Temporary logging fixture', UTC_TIMESTAMP() + INTERVAL 30 DAY, 'Fixture', 0)`, [username]);
  workshopId = workshop.insertId;
  const [module] = await db.execute("INSERT INTO workshop_modules (workshop_id,workshop_module_name) VALUES (?, 'Logging fixture')", [workshopId]);
  moduleId = module.insertId;
  assert.equal((await call(`/workshops/${workshopId}/modules/${moduleId}`, { newStatus: 'open' }, adminToken, 'PUT')).status, 201);
  const requestId = randomUUID(); requests.add(requestId);
  for (const name of ['processModule', 'completeModule', 'openModule']) {
    const id = `local-${run}-${name}`;
    await db.execute('INSERT INTO cycle_jobs (workshop_id,module_id,bullmq_job_id,job_name,scheduled_for) VALUES (?,?,?,?,UTC_TIMESTAMP())', [workshopId,moduleId,id,name]);
    await state.workers.get('moduleQueue')({ id, name, data: { moduleId, workshopId, _activity: { requestId } } });
  }
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM activity_events WHERE module_id=? AND event_type='module.status_changed'", [moduleId]))[0][0].n, 3);
  for (let i=0; i<3; i++) {
    const [show] = await db.execute("INSERT INTO showcases (showcase_name,showcase_date,showcase_location) VALUES (?,UTC_TIMESTAMP() + INTERVAL 30 DAY,'Fixture')", [username]);
    showcases.push(show.insertId);
  }
  const purchases = await Promise.all([1,2].map(() => call(`/stripe/buy-ticket/${showcases[0]}`, {}, token)));
  assert.ok(purchases.every(p => p.status === 200));
  assert.equal(purchases[0].data.clientSecret, purchases[1].data.clientSecret);
  assert.equal(createdPayments.length, 1);
  const paid = paymentFixtures.get(createdPayments[0].id);
  assert.equal((await call(`/stripe/confirm-ticket/${showcases[0]}`, { paymentIntentId: paid.id }, token)).status, 422);
  paid.status = 'succeeded'; paid.amount_received = paid.amount;
  const webhook = async intent => {
    const response = await fetch(`${base}/api/stripe/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': 'fixture-signature' }, body: JSON.stringify({ type: 'payment_intent.succeeded', data: { object: intent } }) });
    requests.add(response.headers.get('x-request-id')); return response.status;
  };
  const confirmed = await Promise.all([call(`/stripe/confirm-ticket/${showcases[0]}`, { paymentIntentId: paid.id }, token), webhook(paid)]);
  assert.ok([200,201].includes(confirmed[0].status)); assert.equal(confirmed[1], 200);
  assert.equal(await webhook(paid), 200);
  const paidNotices = state.jobs.filter(j => j.name === 'showcaseTicket' && j.data.showcaseId === showcases[0]);
  assert.equal(paidNotices.length, 1); const notice = paidNotices[0];
  await deliver(notice);
  assert.equal((await events('notification.provider_accepted')).filter(e => e.ticket_id === notice.data.ticketId).length, 2);
  state.failEmail = true; await deliver(notice); state.failEmail = false;
  assert.equal((await events('notification.failed')).filter(e => e.ticket_id === notice.data.ticketId).length, 1);
  await db.execute('UPDATE users SET notification_settings=? WHERE user_id=?', [JSON.stringify({channel:'none'}),userId]);
  await deliver(notice);
  assert.ok((await events('notification.skipped')).some(e => e.ticket_id === notice.data.ticketId && e.metadata.reason === 'preferences'));
  const publicBuy = await call(`/stripe/public/buy-ticket/${showcases[1]}`, { email: guestEmail });
  assert.equal(publicBuy.status, 200);
  const publicPaid = paymentFixtures.get(createdPayments[1].id); publicPaid.status='succeeded'; publicPaid.amount_received=publicPaid.amount;
  assert.equal((await call(`/stripe/public/confirm-ticket/${showcases[1]}`, { email: guestEmail, paymentIntentId: publicPaid.id })).status, 201);
  assert.equal(await webhook(publicPaid), 200);
  await deliver(state.jobs.find(j => j.name === 'showcaseTicket' && j.data.showcaseId === showcases[1]));
  await db.execute("INSERT INTO user_subscriptions (user_id,status) VALUES (?,'active')", [userId]);
  const claim = await call(`/showcases/${showcases[2]}/claim-membership-ticket`, {}, token); assert.equal(claim.status,201);
  const ticketId = claim.data.ticket.ticket_id;
  for(const action of ['unconfirm','confirm']) assert.equal((await call(`/showcases/tickets/${ticketId}/${action}`, {}, token, 'PUT')).status,200);
  // Existing local schema also permits checked_in. Cancellation must preserve
  // that prior state in history without making a previously valid action fail.
  await db.execute("UPDATE showcase_tickets SET ticket_status='checked_in' WHERE ticket_id=? AND user_id=?", [ticketId,userId]);
  assert.equal((await call(`/showcases/tickets/${ticketId}/cancel`, {}, token, 'PUT')).status,200);
  assert.equal((await events('ticket.cancelled'))[0].metadata.from, 'checked_in');
  assert.equal((await call(`/showcases/tickets/${ticketId}/cancel`, {}, token, 'PUT')).status,404);
  const path = `/admin/activity?showcaseId=${showcases[0]}&ticketId=${notice.data.ticketId}`;
  assert.equal((await call(path,undefined,undefined,'GET')).status,401);
  assert.equal((await call(path,undefined,token,'GET')).status,403);
  const listing = await call(path,undefined,adminToken,'GET'); assert.equal(listing.status,200);
  assert.ok(JSON.stringify(listing.data).includes('ticket.created'));
  assert.ok(JSON.stringify(listing.data).includes('notification.provider_accepted'));
  const [history] = await db.query('SELECT * FROM activity_events WHERE user_id=? OR actor_user_id=? OR workshop_id=? OR showcase_id IN (?)', [userId,adminId,workshopId,showcases]);
  assert.ok(!JSON.stringify(history).includes('PRIVATE_TEST_PASSWORD'));
  assert.ok(!JSON.stringify(history).includes('@example.invalid'));
  console.log('PASS: local schema; registration/login/verification; admin + worker lifecycle; concurrent payment creation; paid/public/webhook confirmation; membership/status actions; mock email/SMS acceptance/failure/preferences; correlated admin reads and privacy');
  console.log(JSON.stringify({ database: process.env.DB_DATABASE, events: history.length, mockPayments: createdPayments.length, mockEmails: state.emails.length, mockSms: state.texts.length }));
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  const { pools } = await import('./activityAudit/localMysql.js');
  await Promise.all(pools.map(pool => pool.end()));
  // Exact owned IDs/emails only; never truncate or remove another audit's data.
  const [users] = await db.query('SELECT user_id FROM users WHERE email IN (?,?,?)', [email,guestEmail,`admin-${email}`]);
  const userIds = users.map(u=>u.user_id);
  if (requests.size) await db.query('DELETE FROM activity_events WHERE request_id IN (?)', [[...requests].filter(Boolean)]);
  if (userIds.length) {
    await db.query('DELETE FROM activity_events WHERE user_id IN (?) OR actor_user_id IN (?)', [userIds,userIds]);
    await db.query('DELETE FROM showcase_tickets WHERE user_id IN (?)', [userIds]);
    await db.query('DELETE FROM showcase_ticket_payment_attempts WHERE user_id IN (?)', [userIds]);
    await db.query('DELETE FROM user_subscriptions WHERE user_id IN (?)', [userIds]);
    await db.query('DELETE FROM users WHERE user_id IN (?)', [userIds]);
  }
  if (workshopId) {
    await db.query('DELETE FROM cycle_jobs WHERE workshop_id=?', [workshopId]);
    await db.query('DELETE FROM workshop_modules WHERE workshop_id=?', [workshopId]);
    await db.query('DELETE FROM workshops WHERE workshop_id=?', [workshopId]);
  }
  if(showcases.length) await db.query('DELETE FROM showcases WHERE showcase_id IN (?)', [showcases]);
  await db.end();
  console.log('Local audit fixtures and their history removed; existing data retained.');
}
