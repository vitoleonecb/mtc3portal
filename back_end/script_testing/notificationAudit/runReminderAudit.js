// Disposable DB copied from local schema; real routes/worker, mock providers/queue.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import {state} from './state.js';
import {createGuestWorkshopToken} from '../../services/guestWorkshopLinks.js';
import {saveGuestReminderChoice,enqueueGuestReminder} from '../../services/guestWorkshopReminder.js';
dotenv.config();assert.equal(process.env.DB_HOST,'localhost');assert.equal(process.env.DB_DATABASE,'mtc3_dev');
const source=process.env.DB_DATABASE;
const database=`n010_audit_${randomUUID().replaceAll('-','')}`;
assert.ok(process.env.N010_MYSQL_SOCKET,'Disposable MySQL socket required');
const sourceDb=await mysql.createConnection({host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:source,timezone:'Z'});
const db=await mysql.createConnection({socketPath:process.env.N010_MYSQL_SOCKET,user:'root',timezone:'Z'});
let created=false;
const f=JSON.parse(await readFile('/tmp/mtc-notification-audit-fixture.json','utf8'));
const realQueue=process.argv.includes('--real-queue');
if(realQueue)assert.ok(process.env.N010_REDIS_SOCKET,'Isolated Redis socket required');
process.env.DB_DATABASE=database;process.env.PORT='3037';process.env.DISABLE_NOTIFICATION_JOBS='false';delete process.env.DISABLE_APP_LISTEN;
process.env.N010_REAL_QUEUE=realQueue?'true':'false';
register('./reminderQueueLoader.js',import.meta.url);
let worker,queue,events;
const api=async(path,body)=>{const r=await fetch(`http://127.0.0.1:3037/api${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
const response={moduleId:f.moduleId,promptId:f.promptIds[0],content:[{questionText:'Notification audit question 1',answer:'N010 saved answer'}]};
const second={moduleId:f.moduleId,promptId:f.promptIds[1],content:[{questionText:'Notification audit question 2',answer:'N010 final answer'}]};
const token=u=>createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET,{userId:u.id,email:u.email,workshopId:f.workshopId});
const rows=async id=>(await db.query('SELECT *, TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),due_at) seconds_left FROM guest_workshop_reminders WHERE user_id=?',[id]))[0];
const due=async u=>db.query('UPDATE guest_workshop_reminders SET due_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE user_id=?',[u.id]);
const reminderMails=()=>state.emails.filter(m=>m.Subject==='Your workshop is waiting — MTC3');
async function seed(label){const email=`n010-${label}@example.invalid`;const [u]=await db.query(`INSERT INTO users (username,email,first_name,last_name,user_password,user_type,user_phone) VALUES (?,?,'Reminder','Audit','test-only-no-login','guest','0000000000')`,[`n010_${label}`,email]);await db.query('INSERT INTO workshop_responses (user_id,workshop_prompt_id,workshop_response_content,workshop_response_acceptance,moderation_status) VALUES (?,?,?,0,\'pending\')',[u.insertId,f.promptIds[0],JSON.stringify(response.content)]);return {id:u.insertId,email};}
async function schedule(u){const row=await saveGuestReminderChoice(db,{userId:u.id,workshopId:f.workshopId,optedIn:true,completed:false});await enqueueGuestReminder(queue,row,u.id,f.workshopId);return {id:`test-reminder-${u.id}`,name:'guestWorkshopReminder',data:{reminderId:row.reminder_id,userId:u.id,workshopId:f.workshopId}};}
async function suppress(label,change){const u=await seed(label);const job=await schedule(u);await due(u);await change(u);const before=reminderMails().length;await worker(job);assert.equal(reminderMails().length,before,label);assert.equal((await rows(u.id))[0].status,'skipped');}
try {
 await db.query(`CREATE DATABASE ${database}`);created=true;await db.query(`USE ${database}`);
 for(const table of ['users','workshops','workshop_modules','workshop_prompts','workshop_responses','workshop_rsvps','activity_events']) {
 const [[ddl]]=await sourceDb.query(`SHOW CREATE TABLE ${table}`);
 const sql=ddl['Create Table'].split('\n').filter(line=>!line.trim().startsWith('CONSTRAINT ')).join('\n').replace(/,\n\)/g,'\n)');
 await db.query(sql);
 }
 await db.query(await readFile('migrations/create_guest_workshop_reminders.sql','utf8'));
 const copyRows=async(table,where,params)=>{const [rows]=await sourceDb.query(`SELECT * FROM ${table} WHERE ${where}`,params);for(const row of rows){for(const k of Object.keys(row))if(row[k] && typeof row[k]==='object' && !(row[k] instanceof Date) && !Buffer.isBuffer(row[k]))row[k]=JSON.stringify(row[k]);await db.query(`INSERT INTO ${table} SET ?`,row);}};
 await copyRows('workshops','workshop_id=?',[f.workshopId]);
 await db.query('UPDATE workshops SET workshop_date=UTC_TIMESTAMP()+INTERVAL 3 DAY');
 await copyRows('workshop_modules','workshop_module_id=?',[f.moduleId]);
 await copyRows('workshop_prompts','workshop_module_id=?',[f.moduleId]);
 await import('../../app.js');const actualWorker=(await import('../../workers/notificationWorker.js')).default;queue=(await import('../../queues/notificationQueue.js')).default;
 if(realQueue){
  worker=actualWorker;await worker.waitUntilReady();const {QueueEvents}=await import('bullmq');events=new QueueEvents('notificationQueue',{connection:{path:process.env.N010_REDIS_SOCKET}});await events.waitUntilReady();
  const u=await seed('realredis');const row=await saveGuestReminderChoice(db,{userId:u.id,workshopId:f.workshopId,optedIn:true,completed:false});
  const job=await enqueueGuestReminder(queue,row,u.id,f.workshopId);assert.equal(await job.getState(),'delayed');assert.ok(job.opts.delay>86390000 && job.opts.delay<=86400000);
  const duplicate=await enqueueGuestReminder(queue,row,u.id,f.workshopId);assert.equal(duplicate.id,job.id);
  await due(u);await job.changeDelay(0);await job.waitUntilFinished(events,10000);assert.equal(reminderMails().length,1);assert.equal((await rows(u.id))[0].status,'sent');
  const retry=await queue.add('guestWorkshopReminder',job.data);await retry.waitUntilFinished(events,10000);assert.equal(reminderMails().length,1);
  console.log('N-010 real Redis PASS: actual 24h delayed job, stable job ID deduplication, accelerated isolated due time, actual worker sends once, replay suppressed.');
 }else{
  worker=state.workers.get('notificationQueue');
  const invalid=await api('/homepage/responses',{email:'invalid@example.invalid',workshopId:f.workshopId,responses:[response],reminderOptIn:'true'});assert.equal(invalid.status,400);
  const out=await api('/homepage/responses',{email:'optout@example.invalid',workshopId:f.workshopId,responses:[response],reminderOptIn:false});assert.equal(out.status,201);assert.equal(out.data.reminderOptIn,false);assert.equal((await rows(out.data.userId)).length,0);
  const absent=await api('/homepage/responses',{email:'absent@example.invalid',workshopId:f.workshopId,responses:[response]});assert.equal(absent.status,201);assert.equal((await rows(absent.data.userId)).length,0);
  const opted=await api('/homepage/responses',{email:'optin@example.invalid',workshopId:f.workshopId,responses:[response],reminderOptIn:true});assert.equal(opted.status,201);assert.equal(opted.data.reminderOptIn,true);const u={id:opted.data.userId,email:'optin@example.invalid'};
  const [row]=await rows(u.id);assert.ok(row.seconds_left>=86398 && row.seconds_left<=86400);
  const job=state.jobs.find(j=>j.name==='guestWorkshopReminder'&&j.data.userId===u.id);assert.ok(job.opts.delay>86390000&&job.opts.delay<=86400000);assert.equal(job.opts.attempts,3);
  const repeat=await api('/homepage/responses',{guestToken:token(u),workshopId:f.workshopId,responses:[response],reminderOptIn:true});assert.equal(repeat.status,201);assert.equal((await rows(u.id))[0].due_at.getTime(),row.due_at.getTime());assert.equal((await rows(u.id)).length,1);
  assert.equal((await api('/homepage/guest-progress',{guestToken:token(u)})).data.reminderOptIn,true);
  await assert.rejects(worker(job),/not due yet/);assert.equal(reminderMails().length,0);assert.equal((await rows(u.id))[0].status,'pending');
  await due(u);await Promise.all([worker(job),worker(job)]);assert.equal(reminderMails().length,1);assert.equal((await rows(u.id))[0].status,'sent');
  const mail=reminderMails()[0];assert.equal(mail.To,u.email);assert.match(mail.TextBody,/Finish the remaining prompts/);assert.doesNotMatch(mail.TextBody,/you (have )?earned an? (workshop )?RSVP/i);
  const continueUrl=mail.TextBody.match(/https?:\/\/[^\s]+/g).find(url=>url.includes('guestToken='));assert.ok(continueUrl);assert.equal(new URL(continueUrl).searchParams.get('workshopId'),String(f.workshopId));assert.equal((await api('/homepage/guest-progress',{guestToken:new URL(continueUrl).searchParams.get('guestToken')})).data.responses.length,1);
  await worker(job);assert.equal(reminderMails().length,1);
  await suppress('cancel',async v=>{const r=await api('/homepage/guest-reminder',{guestToken:token(v),reminderOptIn:false});assert.equal(r.status,200);assert.equal((await api('/homepage/guest-progress',{guestToken:token(v)})).data.reminderOptIn,false);});
  assert.equal((await api('/homepage/guest-reminder',{guestToken:'invalid',reminderOptIn:false})).status,403);
  const completedChoice=await seed('completedchoice');
  const noReminder=await saveGuestReminderChoice(db,{userId:completedChoice.id,workshopId:f.workshopId,optedIn:true,completed:true});assert.equal(noReminder,undefined);
  await suppress('earned',async v=>{const {ensureWorkshopRsvpForCompletedPrompts}=await import('../../services/rsvpService.js');await db.query('INSERT INTO workshop_responses (user_id,workshop_prompt_id,workshop_response_content,workshop_response_acceptance,moderation_status) VALUES (?,?,?,0,\'pending\')',[v.id,f.promptIds[1],JSON.stringify(second.content)]);await db.beginTransaction();const result=await ensureWorkshopRsvpForCompletedPrompts({connection:db,inTransaction:true,userId:v.id,workshopId:f.workshopId,notificationQueue:queue,notifyOnCreate:false});await db.commit();assert.equal(result.eligible,true);});
  await suppress('upgraded',v=>db.query("UPDATE users SET user_type='user',email_verified=TRUE WHERE user_id=?",[v.id]));
  await suppress('complete',async v=>{await db.query('INSERT INTO workshop_responses (user_id,workshop_prompt_id,workshop_response_content,workshop_response_acceptance,moderation_status) VALUES (?,?,?,0,\'pending\')',[v.id,f.promptIds[1],JSON.stringify(second.content)]);});
  await suppress('closed',()=>db.query("UPDATE workshop_modules SET workshop_module_status='processing'"));await db.query("UPDATE workshop_modules SET workshop_module_status='open'");
  await suppress('pending',()=>db.query("UPDATE workshop_modules SET workshop_module_status='pending'"));await db.query("UPDATE workshop_modules SET workshop_module_status='open'");
  await suppress('completed',()=>db.query("UPDATE workshop_modules SET workshop_module_status='completed'"));await db.query("UPDATE workshop_modules SET workshop_module_status='open'");
  await suppress('past',()=>db.query('UPDATE workshops SET workshop_date=UTC_TIMESTAMP()-INTERVAL 1 MINUTE'));await db.query('UPDATE workshops SET workshop_date=UTC_TIMESTAMP()+INTERVAL 3 DAY');
  await suppress('missing',v=>db.query('DELETE FROM users WHERE user_id=?',[v.id]));
  const failed=await seed('providerfail');const failedJob=await schedule(failed);await due(failed);state.failEmail=true;await assert.rejects(worker(failedJob),/not accepted/);state.failEmail=false;assert.equal((await rows(failed.id))[0].status,'pending');await worker(failedJob);assert.equal((await rows(failed.id))[0].status,'sent');
  assert.equal(state.texts.length,0);
  console.log('N-010 API/worker PASS: opt-in defaults/validation, exact 24h due time, repeat save preserves due time, no early send, concurrent/replay deduplication, restored consent, cancellation, completion, account upgrade, all closed phases, cutoff/missing account, failed provider remains retryable, working Continue link, zero SMS.');
 }
}finally{
 if(realQueue){await worker?.close?.();await queue?.close?.();await events?.close?.();}
 if(created)await db.query(`DROP DATABASE IF EXISTS ${database}`);await db.end();await sourceDb.end();
}
process.exit(0);
