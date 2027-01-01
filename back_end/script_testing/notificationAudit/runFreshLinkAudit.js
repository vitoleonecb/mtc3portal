// N-006: real local API/worker, recording delivery mocks, no live Redis/providers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { state } from './state.js';

dotenv.config();
assert.ok(['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST), 'Local DB required');
process.env.PORT = '3037';
process.env.DISABLE_NOTIFICATION_JOBS = 'false';
delete process.env.DISABLE_APP_LISTEN;
register('./mockLoader.js', import.meta.url);
const fixture = JSON.parse(await readFile('/tmp/mtc-notification-audit-fixture.json', 'utf8'));
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z' });
const runId = randomUUID();
const owned = [];
const extra = process.argv.includes('--ineligible');
const snapshot = async () => {
  const [users] = await db.query('SELECT * FROM users WHERE user_id IN (?) ORDER BY user_id', [[fixture.userId, ...owned.map(u => u.id)]]);
  const [responses] = await db.query('SELECT * FROM workshop_responses WHERE user_id=? ORDER BY workshop_response_id', [fixture.userId]);
  const [rsvps] = await db.query('SELECT * FROM workshop_rsvps WHERE user_id=?', [fixture.userId]);
  return { users, responses, rsvps };
};
const api = async (path, body) => {
  const response = await fetch(`http://127.0.0.1:3037/api${path}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const raw = await response.text();
  let data; try { data = JSON.parse(raw); } catch { data = raw; }
  return { status: response.status, data, retryAfter: response.headers.get('retry-after') };
};
try {
  const [[guest]] = await db.query('SELECT email,user_type,email_verified FROM users WHERE user_id=?', [fixture.userId]);
  assert.equal(guest.email, fixture.email);
  assert.equal(guest.user_type, 'guest');
  assert.equal(Number(guest.email_verified), 0);
  const passwordHash = await bcrypt.hash(randomUUID(), 10);
  for (const kind of ['verified', 'unverified', 'emptyGuest']) {
    const email = `audit-n006-${kind}-${runId}@example.invalid`.toLowerCase();
    const [insert] = await db.query(`INSERT INTO users
      (username,email,first_name,last_name,user_password,user_type,user_phone,email_verified)
      VALUES (?,?,?,?,?,?,?,?)`, [`n006_${kind}_${runId.slice(0,8)}`, email, 'Link', 'Audit',
      passwordHash, kind === 'emptyGuest' ? 'guest' : 'user', '0000000000', kind === 'verified' ? 1 : 0]);
    owned.push({ id: insert.insertId, email, kind });
  }
  const before = await snapshot();
  await import('../../app.js');
  await import('../../workers/notificationWorker.js');
  const initialJobs = state.jobs.length;
  const request = (email, workshopId = fixture.workshopId) => api('/homepage/guest-link', { email, workshopId });
  const unknown = `audit-n006-unknown-${runId}@example.invalid`;
  if (extra) {
    const [[{ count }]] = await db.query('SELECT COUNT(*) count FROM workshops WHERE workshop_id=2147483647');
    assert.equal(count, 0);
    const empty = await request(owned.find(u => u.kind === 'emptyGuest').email);
    const unrelated = await request(fixture.email, 2147483647);
    assert.equal(empty.status, 200);
    assert.deepEqual(unrelated.data, empty.data);
    assert.equal(unrelated.status, 200);
    assert.equal((await request('not-an-email')).status, 400);
    assert.equal((await request(fixture.email, -1)).status, 400);
    assert.equal(state.jobs.length, initialJobs);
    console.log('N-006 extra API PASS: guest without saved work and unrelated workshop get generic 200 with no jobs; invalid input 400.');
  } else {
    const inputs = [fixture.email.toUpperCase(), unknown,
      owned.find(u => u.kind === 'verified').email,
      owned.find(u => u.kind === 'unverified').email, fixture.email];
    const replies = [];
    for (const email of inputs) replies.push(await request(` ${email} `));
    for (const reply of replies) { assert.equal(reply.status, 200); assert.deepEqual(reply.data, replies[0].data); }
    const jobs = state.jobs.slice(initialJobs);
    assert.deepEqual(jobs.map(j => j.name), ['guestRegistrationInvite', 'confirmEmail', 'guestRegistrationInvite']);
    assert.equal(jobs[0].data.email, fixture.email);
    assert.equal(jobs[2].data.email, fixture.email);
    assert.equal(jobs[1].data.email, owned.find(u => u.kind === 'unverified').email);
    for (const job of jobs) await state.workers.get('notificationQueue')(job);
    assert.equal(state.emails.length, 3);
    assert.equal(state.texts.length, 0);
    assert.deepEqual(state.emails.map(m => m.To), jobs.map(j => j.data.email));
    const oldProgress = await api('/homepage/guest-progress', { guestToken: new URL(fixture.registrationUrl).searchParams.get('guestToken') });
    assert.equal(oldProgress.status, 200);
    for (const mail of [state.emails[0], state.emails[2]]) {
      const link = mail.TextBody.match(/https?:\/\/[^\s]+/g).find(url => url.includes('/register?'));
      const token = new URL(link).searchParams.get('guestToken');
      const payload = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
      assert.equal(payload.exp - payload.iat, 7 * 24 * 3600);
      assert.equal(payload.emailOwnershipProof, true);
      const progress = await api('/homepage/guest-progress', { guestToken: token });
      assert.equal(progress.status, 200);
      assert.deepEqual(progress.data, oldProgress.data);
      assert.equal(progress.data.responses.length, 2);
      assert.equal(progress.data.rsvpEarned, true);
    }
    assert.match(state.emails[1].TextBody, /\/confirm-email\?token=/);
    const confirmation = jwt.verify(jobs[1].data.confirmToken, process.env.ACCESS_TOKEN_SECRET);
    assert.equal(confirmation.type, 'email_confirm');
    assert.equal(confirmation.user_id, owned.find(u => u.kind === 'unverified').id);
    const limited = await request(fixture.email);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.retryAfter) > 0 && Number(limited.retryAfter) <= 3600);
    assert.equal(state.jobs.length, initialJobs + 3);
    assert.equal((await request(unknown)).status, 429);
    assert.equal(state.jobs.length, initialJobs + 3);
    console.log('N-006 API/mock PASS: identical five responses; two requested guest emails and one unverified-account confirmation; zero email to unknown/verified accounts and zero SMS. Requests 6/7 return 429 with Retry-After and no jobs.');
    console.log('N-006 existing replacement behavior: old and freshly issued seven-day links all remain usable before upgrade; resends do not revoke earlier links. Policy decision remains open.');
  }
  assert.deepEqual(await snapshot(), before);
  const [[{ count }]] = await db.query('SELECT COUNT(*) count FROM users WHERE email=?', [unknown]);
  assert.equal(count, 0);
  console.log(`N-006 DB PASS: account fields, passwords, responses and RSVP unchanged. Run ${runId}; disposable users ${owned.map(u => u.id)}; retained guest ${fixture.userId}.`);
} finally {
  for (const user of owned) await db.query('DELETE FROM users WHERE user_id=? AND email=?', [user.id, user.email]);
  await db.end();
}
process.exit(0);
