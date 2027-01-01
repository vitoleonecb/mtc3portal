// N-007, real local routes/worker with isolated queue and provider mocks.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, access } from 'node:fs/promises';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { state } from './state.js';

dotenv.config();
assert.ok(['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST), 'Local DB required');
process.env.PORT = '3037';
process.env.DISABLE_NOTIFICATION_JOBS = 'false';
delete process.env.DISABLE_APP_LISTEN;
register('./mockLoader.js', import.meta.url);
const f = JSON.parse(await readFile('/tmp/mtc-notification-audit-fixture.json', 'utf8'));
const prepare = process.argv.includes('--prepare-ui');
const upgradePartial = process.argv.includes('--upgrade-partial');
const manifest = upgradePartial ? '/tmp/mtc-notification-partial-upgrade-fixture.json' : '/tmp/mtc-notification-partial-fixture.json';
if (prepare) {
  const exists = await access(manifest).then(() => true, () => false);
  assert.equal(exists, false, 'Clean up previous partial UI fixture first');
}
const runId = randomUUID();
const email = `audit-partial-${runId}@example.invalid`;
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z' });
let userId;
let keep = false;
const api = async (path, body, token) => {
  const response = await fetch(`http://127.0.0.1:3037/api${path}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
};
const counts = async () => {
  const [[row]] = await db.query(`SELECT
    (SELECT COUNT(*) FROM workshop_responses WHERE user_id=?) responses,
    (SELECT COUNT(*) FROM workshop_rsvps WHERE user_id=?) rsvps`, [userId,userId]);
  return row;
};
try {
  const [[current]] = await db.query('SELECT workshop_id FROM workshops WHERE workshop_date>UTC_TIMESTAMP() ORDER BY workshop_date,workshop_id DESC LIMIT 1');
  assert.equal(current?.workshop_id, f.workshopId, 'Fixture must still be current');
  const [modules] = await db.query('SELECT workshop_module_id,workshop_module_name,workshop_module_status FROM workshop_modules WHERE workshop_id=?', [f.workshopId]);
  assert.equal(modules.length, 1);
  assert.equal(modules[0].workshop_module_id, f.moduleId);
  assert.equal(modules[0].workshop_module_name, `N-001 Notification Audit ${f.runId}`);
  assert.equal(modules[0].workshop_module_status, 'open');
  const [prompts] = await db.query('SELECT workshop_prompt_id FROM workshop_prompts WHERE workshop_module_id=? ORDER BY workshop_prompt_id', [f.moduleId]);
  assert.deepEqual(prompts.map(p=>p.workshop_prompt_id), f.promptIds);
  const responses = f.promptIds.map((promptId,i) => ({ moduleId: f.moduleId, promptId,
    content: [{ questionText: `Notification audit question ${i+1}`, answer: `N-007 saved answer ${i+1}` }] }));
  await import('../../app.js');
  await import('../../workers/notificationWorker.js');
  const partial = await api('/homepage/responses', { email, workshopId:f.workshopId, responses:responses.slice(0,1) });
  assert.equal(partial.status, 201);
  userId = partial.data.userId;
  assert.equal(partial.data.insertedCount, 1);
  assert.equal(partial.data.rsvpEarned, false);
  assert.deepEqual(await counts(), { responses:1, rsvps:0 });
  const invites = () => state.jobs.filter(j=>j.name==='guestRegistrationInvite' && j.data.userId===userId);
  assert.equal(invites().length,1);
  assert.equal(invites()[0].data.rsvpEarned,false);
  await state.workers.get('notificationQueue')(invites()[0]);
  assert.equal(state.emails.length,1);
  const mail = state.emails[0];
  assert.equal(mail.To,email);
  assert.match(mail.TextBody,/Complete the remaining workshop modules/);
  assert.doesNotMatch(mail.TextBody,/you have earned a workshop RSVP/i);
  const urls=mail.TextBody.match(/https?:\/\/[^\s]+/g);
  const continueUrl=urls.find(url=>new URL(url).pathname==='/' && new URL(url).searchParams.has('guestToken'));
  const registrationUrl=urls.find(url=>new URL(url).pathname==='/register');
  assert.ok(continueUrl);
  assert.ok(registrationUrl);
  const guestToken=new URL(continueUrl).searchParams.get('guestToken');
  assert.equal(new URL(continueUrl).searchParams.get('workshopId'),String(f.workshopId));
  const progress=await api('/homepage/guest-progress',{guestToken});
  assert.equal(progress.status,200);
  assert.equal(progress.data.rsvpEarned,false);
  assert.equal(progress.data.responses.length,1);
  assert.deepEqual(progress.data.responses[0].content,responses[0].content);
  assert.equal(progress.data.email,email);
  const replay=await api('/homepage/responses',{guestToken,workshopId:f.workshopId,responses:responses.slice(0,1)});
  assert.equal(replay.status,201);
  assert.equal(replay.data.insertedCount,0);
  assert.equal(invites().length,1);
  if(prepare) {
    const previewPath=upgradePartial ? '/tmp/mtc-notification-partial-upgrade-email.html' : '/tmp/mtc-notification-partial-email.html';
    await writeFile(previewPath,mail.HtmlBody,{mode:0o600});
    await writeFile(manifest,JSON.stringify({runId,email,userId,workshopId:f.workshopId,moduleId:f.moduleId,promptIds:f.promptIds,continueUrl,registrationUrl,previewPath}),{mode:0o600});
    keep=true;
    console.log(`${upgradePartial ? 'N-008' : 'N-007'} UI READY: guest ${userId}, workshop ${f.workshopId}, module ${f.moduleId}; first answer saved, second unanswered, no RSVP. Captured email ${previewPath}.`);
  } else if (upgradePartial) {
    const [before] = await db.query('SELECT workshop_response_id,workshop_response_content FROM workshop_responses WHERE user_id=?',[userId]);
    const password = `Audit-${randomUUID()}!`;
    const upgraded = await api('/users/registration', { guestToken,email,username:`n008_${runId.slice(0,8)}`,
      first_name:'Partial',last_name:'Audit',user_password:password,user_phone:'',notification_settings:{channel:'none'} });
    assert.equal(upgraded.status,201);
    assert.equal(upgraded.data.insertId,userId);
    assert.equal(upgraded.data.emailVerified,true);
    const [[account]] = await db.query('SELECT user_type,email_verified FROM users WHERE user_id=?',[userId]);
    assert.equal(account.user_type,'user');
    assert.equal(Number(account.email_verified),1);
    const [after] = await db.query('SELECT workshop_response_id,workshop_response_content FROM workshop_responses WHERE user_id=?',[userId]);
    assert.deepEqual(after,before);
    assert.deepEqual(await counts(),{responses:1,rsvps:0});
    assert.equal(state.jobs.filter(j=>j.name==='confirmEmail').length,0);
    assert.equal(invites().length,1);
    assert.equal((await api('/homepage/guest-progress',{guestToken})).status,403);
    const login=await api('/users/login',{email,password});
    assert.equal(login.status,200);
    assert.ok(login.data.accessToken);
    const finished=await api(`/workshops/${f.workshopId}/modules/${f.moduleId}/prompts/${f.promptIds[1]}/response`,
      {workshop_response_content:responses[1].content},login.data.accessToken);
    assert.equal(finished.status,201);
    assert.equal(finished.data.rsvpCreated,true);
    assert.deepEqual(await counts(),{responses:2,rsvps:1});
    const [[rsvp]]=await db.query('SELECT rsvp_confirmation_status FROM workshop_rsvps WHERE user_id=?',[userId]);
    assert.equal(rsvp.rsvp_confirmation_status,'on hold');
    console.log(`N-008 API PASS run=${runId}, user=${userId}: same account verified, saved response unchanged, no premature RSVP or second confirmation, login works, old guest link revoked; answering remaining prompt creates one unconfirmed RSVP.`);
  } else {
    const finish=await api('/homepage/responses',{guestToken,workshopId:f.workshopId,responses});
    assert.equal(finish.status,201);
    assert.equal(finish.data.userId,userId);
    assert.equal(finish.data.insertedCount,1);
    assert.equal(finish.data.rsvpEarned,true);
    assert.deepEqual(await counts(),{responses:2,rsvps:1});
    assert.equal(invites().length,2);
    assert.equal(invites()[1].data.rsvpEarned,true);
    await state.workers.get('notificationQueue')(invites()[1]);
    assert.equal(state.emails.length,2);
    assert.match(state.emails[1].TextBody,/you have earned a workshop RSVP/i);
    assert.doesNotMatch(state.emails[1].TextBody,/Complete the remaining workshop modules/);
    const repeat=await api('/homepage/responses',{guestToken,workshopId:f.workshopId,responses});
    assert.equal(repeat.status,201);
    assert.equal(repeat.data.insertedCount,0);
    assert.equal(invites().length,2);
    assert.deepEqual(await counts(),{responses:2,rsvps:1});
    const [[rsvp]]=await db.query('SELECT rsvp_confirmation_status FROM workshop_rsvps WHERE user_id=?',[userId]);
    assert.equal(rsvp.rsvp_confirmation_status,'on hold');
    const complete=await api('/homepage/guest-progress',{guestToken});
    assert.equal(complete.data.responses.length,2);
    assert.equal(complete.data.rsvpEarned,true);
    assert.deepEqual(complete.data.responses.find(r=>r.promptId===f.promptIds[0]).content,responses[0].content);
    console.log(`N-007 API/mock PASS run=${runId}, user=${userId}: partial save/restoration, no early RSVP, deduplicated repeat, completion preserves first answer and creates one unconfirmed RSVP/earned notice.`);
  }
  assert.equal(state.texts.length,0);
  assert.equal(state.jobs.filter(j=>j.name==='workshopRsvpUnconfirmed').length,upgradePartial && !prepare ? 1 : 0);
} finally {
  if(!keep) {
    const [[u]]=await db.query('SELECT user_id FROM users WHERE email=?',[email]);
    if(u) {
      await db.query('DELETE FROM workshop_responses WHERE user_id=?',[u.user_id]);
      await db.query('DELETE FROM workshop_rsvps WHERE user_id=?',[u.user_id]);
      await db.query('DELETE FROM users WHERE user_id=? AND email=?',[u.user_id,email]);
    }
  }
  await db.end();
}
process.exit(0);
