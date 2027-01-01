import { readFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
dotenv.config();
assert.ok(['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST));
const path = '/tmp/mtc-notification-audit-fixture.json';
const f = JSON.parse(await readFile(path, 'utf8'));
assert.ok(f.email.startsWith(`audit-notifications-${f.runId}@`));
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
try {
  await db.beginTransaction();
  const [[u]] = await db.query('SELECT user_id,email,user_type,email_verified FROM users WHERE user_id=? FOR UPDATE', [f.userId]);
  assert.equal(u.email, f.email);
  const [[m]] = await db.query('SELECT workshop_module_name,workshop_id FROM workshop_modules WHERE workshop_module_id=? FOR UPDATE', [f.moduleId]);
  assert.equal(m.workshop_module_name, `N-001 Notification Audit ${f.runId}`);
  assert.equal(m.workshop_id, f.workshopId);
  const [prompts] = await db.query('SELECT workshop_prompt_id FROM workshop_prompts WHERE workshop_module_id=? FOR UPDATE', [f.moduleId]);
  assert.deepEqual(prompts.map(p=>p.workshop_prompt_id).sort(), [...f.promptIds].sort());
  const [responses] = await db.query('SELECT user_id,workshop_prompt_id FROM workshop_responses WHERE user_id=? OR workshop_prompt_id IN (?) FOR UPDATE', [f.userId,f.promptIds]);
  assert.equal(responses.length, 2);
  assert.ok(responses.every(r=>r.user_id===f.userId && f.promptIds.includes(r.workshop_prompt_id)));
  const [rsvps] = await db.query('SELECT workshop_id,rsvp_confirmation_status FROM workshop_rsvps WHERE user_id=? FOR UPDATE', [f.userId]);
  assert.equal(rsvps.length, 1);
  assert.equal(rsvps[0].workshop_id, f.workshopId);
  console.log(JSON.stringify({ userId:u.user_id,type:u.user_type,emailVerified:Boolean(u.email_verified),responses:responses.length,rsvp:rsvps[0].rsvp_confirmation_status }));
  await db.query('DELETE FROM workshop_responses WHERE user_id=?', [f.userId]);
  await db.query('DELETE FROM workshop_rsvps WHERE user_id=?', [f.userId]);
  await db.query('DELETE FROM workshop_prompts WHERE workshop_module_id=?', [f.moduleId]);
  await db.query('DELETE FROM workshop_modules WHERE workshop_module_id=?', [f.moduleId]);
  await db.query('DELETE FROM users WHERE user_id=?', [f.userId]);
  await db.commit();
  await unlink(path);
  await unlink(f.previewPath);
  console.log(`Cleaned user ${f.userId}, module ${f.moduleId}, prompts ${f.promptIds.join(',')}; workshop ${f.workshopId} preserved.`);
} catch(error) {
  await db.rollback();
  throw error;
} finally { await db.end(); }
