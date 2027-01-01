// Run from back_end: node script_testing/notificationAudit/runGuestAudit.js
// Uses the configured LOCAL development DB. Real API routes and worker handler;
// queue/Redis are in-memory doubles and Postmark/Twilio only record messages.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { state } from './state.js';

dotenv.config();
assert.ok(['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST), 'Local DB required');
process.env.PORT = '3037';
process.env.DISABLE_NOTIFICATION_JOBS = 'false';
delete process.env.DISABLE_APP_LISTEN;
register('./mockLoader.js', import.meta.url);

const db = await mysql.createConnection({
  host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z',
});
const runId = randomUUID();
const email = `audit-notifications-${runId}@example.invalid`;
const standardEmail = `audit-standard-${runId}@example.invalid`;
let moduleId;
let ownsModule = false;
let userId;
let keepFixture = false;
const prepareExpiredUi = process.argv.includes('--prepare-expired-ui');
const prepareUi = process.argv.includes('--prepare-ui') || prepareExpiredUi;
const baseline = process.argv.includes('--baseline');
const reuseUiFixture = process.argv.includes('--reuse-ui-fixture');
assert.ok(!(reuseUiFixture && prepareUi), 'Reuse is only for disposable API regression runs');
const api = async (path, body) => {
  const response = await fetch(`http://127.0.0.1:3037/api${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const raw = await response.text();
  let data; try { data = JSON.parse(raw); } catch { data = raw; }
  return { status: response.status, data };
};
try {
  const [[workshop]] = await db.query(
    'SELECT workshop_id FROM workshops WHERE workshop_date>UTC_TIMESTAMP() ORDER BY workshop_date,workshop_id DESC LIMIT 1'
  );
  assert.ok(workshop, 'Need a current workshop');
  const workshopId = workshop.workshop_id;
  const [[{ count }]] = await db.query('SELECT COUNT(*) count FROM workshop_modules WHERE workshop_id=?', [workshopId]);
  const responses = [];
  if (reuseUiFixture) {
    const fixture = JSON.parse(await readFile('/tmp/mtc-notification-audit-fixture.json', 'utf8'));
    assert.equal(workshopId, fixture.workshopId);
    assert.equal(count, 1);
    const [[mod]] = await db.query('SELECT workshop_module_name,workshop_module_status FROM workshop_modules WHERE workshop_module_id=? AND workshop_id=?', [fixture.moduleId, workshopId]);
    assert.equal(mod.workshop_module_name, `N-001 Notification Audit ${fixture.runId}`);
    assert.equal(mod.workshop_module_status, 'open');
    const [prompts] = await db.query('SELECT workshop_prompt_id FROM workshop_prompts WHERE workshop_module_id=? ORDER BY workshop_prompt_id', [fixture.moduleId]);
    assert.deepEqual(prompts.map(p=>p.workshop_prompt_id), fixture.promptIds);
    moduleId = fixture.moduleId;
    for (const prompt of prompts) responses.push({ moduleId, promptId: prompt.workshop_prompt_id, content: [{ questionText: 'Isolated replay audit', answer: 'Audit answer' }] });
  } else {
  assert.equal(count, 0, 'Use an empty current test workshop; do not change existing work');
  const [mod] = await db.query(
    "INSERT INTO workshop_modules (workshop_id,workshop_module_name,workshop_module_status) VALUES (?,?,'open')",
    [workshopId, `N-001 Notification Audit ${runId}`]
  );
  moduleId = mod.insertId;
  ownsModule = true;
  for (let i = 1; i <= 2; i++) {
    const questionText = `Notification audit question ${i}`;
    const [prompt] = await db.query(
      'INSERT INTO workshop_prompts (workshop_module_id,prompt_template_id,workshop_prompt_options) VALUES (?,4,?)',
      [moduleId, JSON.stringify({ questions: [{ questionText }] })]
    );
    responses.push({ moduleId, promptId: prompt.insertId, content: [{ questionText, answer: `Audit answer ${i}` }] });
  }
  }
  await import('../../app.js');
  await import('../../workers/notificationWorker.js');
  const save = await api('/homepage/responses', { email, workshopId, responses });
  assert.equal(save.status, 201);
  userId = save.data.userId;
  assert.equal(save.data.insertedCount, 2);
  assert.equal(save.data.rsvpEarned, true);
  const repeatWithoutProof = await api('/homepage/responses', { email, workshopId, responses });
  assert.equal(repeatWithoutProof.data.status, 'guest_link_required');
  const invitations = () => state.jobs.filter(j => j.name === 'guestRegistrationInvite' && j.data.userId === userId);
  assert.equal(invitations().length, 1);
  assert.equal(state.jobs.filter(j => j.name === 'workshopRsvpUnconfirmed').length, 0);
  await state.workers.get('notificationQueue')(invitations()[0]);
  assert.equal(state.emails.length, 1);
  assert.equal(state.texts.length, 0);
  const mail = state.emails[0];
  assert.equal(mail.To, email);
  assert.match(mail.TextBody, /earned a workshop RSVP/i);
  assert.match(mail.TextBody, /Create your account/);
  assert.doesNotMatch(mail.TextBody, /Complete the remaining/);
  const link = mail.TextBody.match(/https?:\/\/[^\s]+/g).find(url => url.includes('/register?'));
  const guestToken = new URL(link).searchParams.get('guestToken');
  assert.ok(guestToken);
  const repeatWithProof = await api('/homepage/responses', { guestToken, workshopId, responses });
  assert.equal(repeatWithProof.status, 201);
  assert.equal(repeatWithProof.data.insertedCount, 0);
  assert.equal(invitations().length, 1);
  const [[counts]] = await db.query(
    `SELECT (SELECT COUNT(*) FROM users WHERE email=?) users,
      (SELECT COUNT(*) FROM workshop_responses WHERE user_id=?) responses,
      (SELECT COUNT(*) FROM workshop_rsvps WHERE user_id=? AND workshop_id=?) rsvps`,
    [email, userId, userId, workshopId]
  );
  assert.deepEqual(counts, { users: 1, responses: 2, rsvps: 1 });
  const [[rsvp]] = await db.query('SELECT rsvp_confirmation_status FROM workshop_rsvps WHERE user_id=? AND workshop_id=?', [userId, workshopId]);
  assert.notEqual(rsvp.rsvp_confirmation_status, 'confirmed');
  console.log(`AUDIT fixture run=${runId}, workshop=${workshopId}, module=${moduleId}, prompts=${responses.map(r => r.promptId).join(',')}, user=${userId}`);
  console.log('AUDIT N-001 PASS: one guest, two responses, one unconfirmed RSVP, one invitation; both repeats deduplicated; real worker captured one email and zero SMS.');
  if (prepareUi) {
    let expiredUrl;
    let freshUrl = link;
    if (prepareExpiredUi) {
      const payload = jwt.decode(guestToken);
      const expired = jwt.sign({ ...payload, exp: Math.floor(Date.now()/1000)-60 }, process.env.ACCESS_TOKEN_SECRET);
      const invalidProgress = await api('/homepage/guest-progress', { guestToken: expired });
      assert.equal(invalidProgress.status, 403);
      const invalidRegistration = await api('/users/registration', {
        guestToken: expired, email, username: `expired_${runId.slice(0,8)}`,
        user_password: `Audit-${randomUUID()}!`, user_phone: '',
      });
      assert.equal(invalidRegistration.status, 403);
      const beforeRequest = invitations().length;
      const recovered = await api('/homepage/guest-link', { email, workshopId });
      assert.equal(recovered.status, 200);
      assert.equal(invitations().length, beforeRequest + 1);
      await state.workers.get('notificationQueue')(invitations().at(-1));
      const freshMail = state.emails.at(-1);
      freshUrl = freshMail.TextBody.match(/https?:\/\/[^\s]+/g).find(url => url.includes('/register?'));
      const freshProgress = await api('/homepage/guest-progress', { guestToken: new URL(freshUrl).searchParams.get('guestToken') });
      assert.equal(freshProgress.status, 200);
      assert.equal(freshProgress.data.responses.length, 2);
      assert.equal(freshProgress.data.emailOwnershipProof, true);
      const [[unchangedGuest]] = await db.query('SELECT user_type,email_verified FROM users WHERE user_id=?', [userId]);
      assert.equal(unchangedGuest.user_type, 'guest');
      assert.equal(Number(unchangedGuest.email_verified), 0);
      const url = new URL(link);
      url.searchParams.set('guestToken', expired);
      url.searchParams.set('email', email);
      expiredUrl = url.toString();
      console.log('AUDIT N-003 recovery API PASS: expired progress/registration 403 without upgrade; requested fresh email captured; fresh proof restores both answers, user still guest/unverified. UI pending.');
    }
    const previewPath = '/tmp/mtc-notification-audit-guest.html';
    await writeFile(previewPath, mail.HtmlBody, { mode: 0o600 });
    await writeFile('/tmp/mtc-notification-audit-fixture.json', JSON.stringify({ runId, workshopId, moduleId, userId, promptIds: responses.map(r => r.promptId), email, previewPath, registrationUrl: freshUrl, expiredUrl }), { mode: 0o600 });
    keepFixture = true;
    console.log(`AUDIT UI fixture retained: workshop=${workshopId}, module=${moduleId}, user=${userId}; captured email at ${previewPath}`);
  } else {
    // The same guest credential can also be issued by the decline worker. Verify
    // that this email ownership proof is never placed in its SMS counterpart.
    const [[sampleResponse]] = await db.query('SELECT workshop_response_id FROM workshop_responses WHERE user_id=? LIMIT 1', [userId]);
    await db.query("UPDATE workshop_responses SET moderation_status='declined' WHERE workshop_response_id=?", [sampleResponse.workshop_response_id]);
    await db.query('UPDATE users SET notification_settings=?,user_phone=? WHERE user_id=?', [JSON.stringify({ channel: 'both' }), '5550000000', userId]);
    await state.workers.get('notificationQueue')({ name: 'responseDeclined', data: { responseId: sampleResponse.workshop_response_id } });
    assert.match(state.emails.at(-1).TextBody, /guestToken=/);
    assert.equal(state.texts.length, 1);
    if (!baseline) assert.doesNotMatch(state.texts[0].body, /guestToken=|\/register\?/);
    await db.query("UPDATE workshop_responses SET moderation_status='pending' WHERE workshop_response_id=?", [sampleResponse.workshop_response_id]);
    await db.query('UPDATE users SET notification_settings=DEFAULT,user_phone=? WHERE user_id=?', ['0000000000', userId]);
    const body = { guestToken, email, username: `audit_${runId.slice(0,8)}`, first_name: 'Notification', last_name: 'Audit', user_password: `Audit-${randomUUID()}!`, user_phone: '', notification_settings: { channel: 'none' } };
    let upgrade;
    let winningPassword = body.user_password;
    if (baseline) {
      upgrade = await api('/users/registration', body);
    } else {
      const payload = jwt.decode(guestToken);
      const expired = jwt.sign({ ...payload, exp: Math.floor(Date.now()/1000)-60 }, process.env.ACCESS_TOKEN_SECRET);
      const wrongPurpose = jwt.sign({ ...payload, purpose: 'unrelated' }, process.env.ACCESS_TOKEN_SECRET);
      const wrongAccount = jwt.sign({ ...payload, userId: payload.userId + 1000000 }, process.env.ACCESS_TOKEN_SECRET);
      const { emailOwnershipProof, ...legacyPayload } = payload;
      assert.equal(emailOwnershipProof, true);
      const legacy = jwt.sign(legacyPayload, process.env.ACCESS_TOKEN_SECRET);
      for (const invalidBody of [
        { ...body, guestToken: 'invalid' }, { ...body, guestToken: expired },
        { ...body, guestToken: wrongPurpose }, { ...body, guestToken: wrongAccount },
        { ...body, guestToken: legacy },
        { ...body, email: standardEmail },
      ]) {
        const invalid = await api('/users/registration', invalidBody);
        assert.equal(invalid.status, 403);
      }
      const [[unchanged]] = await db.query('SELECT user_type,email_verified FROM users WHERE user_id=?', [userId]);
      assert.equal(unchanged.user_type, 'guest');
      assert.equal(Number(unchanged.email_verified), 0);
      const contenders = [body, { ...body, username: `${body.username}_race`, user_password: `Audit-${randomUUID()}!` }];
      const concurrent = await Promise.all(contenders.map(candidate => api('/users/registration', candidate)));
      assert.equal(concurrent.filter(r => r.status === 201).length, 1);
      const winnerIndex = concurrent.findIndex(r => r.status === 201);
      const loser = concurrent[1-winnerIndex];
      assert.ok([400,409].includes(loser.status));
      upgrade = concurrent[winnerIndex];
      winningPassword = contenders[winnerIndex].user_password;
      const [[stored]] = await db.query('SELECT username,user_password FROM users WHERE user_id=?', [userId]);
      assert.equal(stored.username, contenders[winnerIndex].username);
      assert.ok(await bcrypt.compare(contenders[winnerIndex].user_password, stored.user_password));
      assert.equal(await bcrypt.compare(contenders[1-winnerIndex].user_password, stored.user_password), false);
      console.log('AUDIT N-003/004 API variants PASS: invalid/expired/wrong-purpose/wrong-account/changed-email rejected; simultaneous upgrade has one winner with no credential overwrite. Full cases still need their remaining variants/UI.');
    }
    assert.equal(upgrade.status, 201);
    const [[upgraded]] = await db.query('SELECT user_id,user_type,email_verified FROM users WHERE user_id=?', [userId]);
    assert.equal(upgraded.user_type, 'user');
    const confirmations = state.jobs.filter(j => j.name === 'confirmEmail' && j.data.userId === userId).length;
    if (baseline) {
      assert.equal(Number(upgraded.email_verified), 0);
      assert.equal(confirmations, 1);
      console.log('AUDIT N-002 baseline FAIL reproduced: guest upgrade is unverified and queues a second confirmation email.');
    } else {
      assert.equal(Number(upgraded.email_verified), 1);
      assert.equal(confirmations, 0);
      assert.equal(upgrade.data.insertId, userId);
      const repeat = await api('/users/registration', body);
      assert.notEqual(repeat.status, 201);
      const oldProgress = await api('/homepage/guest-progress', { guestToken });
      assert.equal(oldProgress.status, 403);
      const [savedBefore] = await db.query('SELECT workshop_response_id,workshop_response_content FROM workshop_responses WHERE user_id=? ORDER BY workshop_response_id', [userId]);
      const jobsBefore = state.jobs.length;
      const oldSave = await api('/homepage/responses', { guestToken, workshopId, responses: responses.map(r=>({ ...r, content: [{ answer: 'Must not overwrite' }] })) });
      assert.equal(oldSave.data.status, 'existing_user');
      assert.equal(state.jobs.length, jobsBefore);
      const [savedAfter] = await db.query('SELECT workshop_response_id,workshop_response_content FROM workshop_responses WHERE user_id=? ORDER BY workshop_response_id', [userId]);
      assert.deepEqual(savedAfter, savedBefore);
      const [[accountCount]] = await db.query('SELECT COUNT(*) count FROM users WHERE email=?', [email]);
      assert.equal(accountCount.count, 1);
      const [[after]] = await db.query('SELECT COUNT(*) count FROM workshop_rsvps WHERE user_id=? AND workshop_id=? AND rsvp_confirmation_status<>\'confirmed\'', [userId, workshopId]);
      assert.equal(after.count, 1);
      const [[answerCount]] = await db.query('SELECT COUNT(*) count FROM workshop_responses WHERE user_id=?', [userId]);
      assert.equal(answerCount.count, 2);
      assert.equal(invitations().length, 1);
      console.log('AUDIT N-004 PASS: one concurrent winner, rejected registration replay, old guest save cannot alter answers or enqueue notices, one account/two responses/one RSVP retained.');
      const login = await api('/users/login', { email, password: winningPassword });
      assert.equal(login.status, 200);
      const rsvpView = await fetch(`http://127.0.0.1:3037/api/workshops/${workshopId}/rsvp/${userId}`, {
        headers: { Authorization: `Bearer ${login.data.accessToken}` },
      });
      assert.equal(rsvpView.status, 203); // Existing RSVP route's successful response.
      const rsvpPayload = await rsvpView.json();
      assert.equal(rsvpPayload.length, 1);
      assert.notEqual(rsvpPayload[0].rsvp_confirmation_status, 'confirmed');
      const standard = await api('/users/registration', { ...body, guestToken: undefined, email: standardEmail, username: `standard_${runId.slice(0,8)}` });
      assert.equal(standard.status, 201);
      const [[ordinary]] = await db.query('SELECT user_id,email_verified FROM users WHERE email=?', [standardEmail]);
      assert.equal(Number(ordinary.email_verified), 0);
      assert.equal(state.jobs.filter(j => j.name === 'confirmEmail' && j.data.userId === ordinary.user_id).length, 1);
      console.log('AUDIT N-002 API PASS: same guest upgraded and verified, no second confirmation; login 200 and RSVP access 203; RSVP stays unconfirmed; replay/old guest access denied. UI remains pending.');
      console.log('AUDIT email-proof channel check PASS: guest decline email contains account proof; SMS contains only a public workshop link.');
      console.log('AUDIT ordinary registration regression PASS: still unverified with one confirmation job.');
    }
  }
} finally {
  if (!keepFixture) {
    const [guests] = await db.query('SELECT user_id FROM users WHERE email IN (?,?)', [email, standardEmail]);
    for (const guest of guests) {
      await db.query('DELETE FROM workshop_rsvps WHERE user_id=?', [guest.user_id]);
      await db.query('DELETE FROM workshop_responses WHERE user_id=?', [guest.user_id]);
      await db.query('DELETE FROM users WHERE user_id=?', [guest.user_id]);
    }
    if (moduleId && ownsModule) {
      await db.query('DELETE FROM workshop_prompts WHERE workshop_module_id=?', [moduleId]);
      await db.query('DELETE FROM workshop_modules WHERE workshop_module_id=?', [moduleId]);
    }
    console.log('AUDIT disposable fixture removed.');
  }
  await db.end();
}
process.exit(0);
