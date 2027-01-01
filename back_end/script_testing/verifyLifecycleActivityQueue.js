// Real BullMQ/Redis and disposable MySQL; no notification consumer is started.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
if (!process.env.ACTIVITY_TEST_SOCKET || !process.env.ACTIVITY_TEST_REDIS_SOCKET) throw new Error('Disposable sockets required');
const database = `activity_journey_${randomUUID().replaceAll('-', '')}`;
const db = await mysql.createConnection({ socketPath: process.env.ACTIVITY_TEST_SOCKET, user: 'root', multipleStatements: true, timezone: 'Z' });
process.env.ACTIVITY_TEST_DATABASE = database;
process.env.DISABLE_NOTIFICATION_JOBS = 'false';
register('./activityAudit/realQueueLoader.js', import.meta.url);
let worker, queue, notices, events;
try {
  await db.query(`CREATE DATABASE ${database}`); await db.query(`USE ${database}`);
  await db.query(`CREATE TABLE workshops (workshop_id INT PRIMARY KEY);
    CREATE TABLE workshop_modules (workshop_module_id INT PRIMARY KEY, workshop_id INT, workshop_module_status VARCHAR(20));
    CREATE TABLE workshop_prompts (workshop_prompt_id INT PRIMARY KEY, workshop_module_id INT);
    CREATE TABLE workshop_responses (user_id INT, workshop_prompt_id INT);
    INSERT INTO workshops VALUES (1);
    INSERT INTO workshop_modules VALUES (2, 1, 'pending');`);
  for (const file of ['create_activity_events.sql', 'add_activity_ticket_references.sql', 'create_cycle_tables.sql']) {
    await db.query(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const { QueueEvents } = await import('bullmq');
  events = new QueueEvents('moduleQueue', { connection: { path: process.env.ACTIVITY_TEST_REDIS_SOCKET } });
  await events.waitUntilReady();
  queue = (await import('../queues/moduleQueue.js')).default;
  notices = (await import('../queues/notificationQueue.js')).default;
  worker = (await import('../workers/moduleWorker.js')).default;
  await worker.waitUntilReady();
  const requestId = randomUUID();
  const enqueue = async name => {
    const id = randomUUID();
    await db.execute(`INSERT INTO cycle_jobs (workshop_id, module_id, bullmq_job_id, job_name, scheduled_for) VALUES (1, 2, ?, ?, UTC_TIMESTAMP())`, [id, name]);
    return queue.add(name, { moduleId: 2, workshopId: 1, _activity: { requestId } }, { jobId: id });
  };
  const finish = async name => { const job = await enqueue(name); await job.waitUntilFinished(events, 10000); return job; };
  const phase = async () => (await db.query('SELECT workshop_module_status AS phase FROM workshop_modules'))[0][0].phase;
  await finish('openModule');
  await finish('openModule');
  assert.equal(await phase(), 'open');
  assert.equal((await notices.getJobs(['waiting'])).filter(job => job.name === 'moduleOpen').length, 1);
  await db.query(`CREATE TRIGGER fail_activity BEFORE INSERT ON activity_events FOR EACH ROW BEGIN IF NEW.event_type = 'module.status_changed' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fixture failure'; END IF; END`);
  const failed = await enqueue('processModule');
  await assert.rejects(failed.waitUntilFinished(events, 10000), /fixture failure/);
  assert.equal(await phase(), 'open');
  assert.equal((await db.query('SELECT status FROM cycle_jobs WHERE bullmq_job_id = ?', [failed.id]))[0][0].status, 'pending');
  await db.query('DROP TRIGGER fail_activity');
  // Completion can become due while processing is still awaiting retry.
  // It must remain scheduled, not be consumed as a stale transition.
  const earlyCompletion = await enqueue('completeModule');
  for (let count = 0; count < 100 && await earlyCompletion.getState() !== 'delayed'; count++) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(await earlyCompletion.getState(), 'delayed');
  assert.equal(await phase(), 'open');
  assert.equal((await db.query('SELECT status FROM cycle_jobs WHERE bullmq_job_id = ?', [earlyCompletion.id]))[0][0].status, 'pending');
  // Retry the same failed job after restoring history storage.
  await failed.retry();
  await failed.waitUntilFinished(events, 10000);
  assert.equal(await phase(), 'processing');
  await earlyCompletion.promote();
  await earlyCompletion.waitUntilFinished(events, 10000);
  await finish('completeModule');
  await finish('openModule');
  assert.equal(await phase(), 'completed');
  const [history] = await db.query("SELECT * FROM activity_events WHERE event_type = 'module.status_changed' ORDER BY id");
  assert.deepEqual(history.map(row => row.metadata.to), ['open', 'processing', 'completed']);
  assert.ok(history.every(row => row.request_id === requestId && row.job_id && row.actor_kind === 'system'));
  assert.equal((await db.query("SELECT * FROM cycle_jobs WHERE status <> 'completed'"))[0].length, 0);
  assert.equal((await notices.getJobs(['waiting'])).filter(job => job.name === 'moduleOpen').length, 1);
  console.log('PASS: real lifecycle worker, exact cycle tracking, rollback + same-job retry, correlation, stale/repeated job protection');
} finally {
  await worker?.close(); await queue?.close(); await notices?.close(); await events?.close();
  const { clients } = await import('./activityAudit/realRedis.js');
  for (const client of clients) client.disconnect();
  const { pools } = await import('./activityAudit/mysql.js');
  await Promise.all(pools.map(pool => pool.end()));
  await db.query(`DROP DATABASE IF EXISTS ${database}`); await db.end();
}
