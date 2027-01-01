// N-009: actual API/worker, local disposable accounts, mocked queues/providers.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import {state} from './state.js';
import {createGuestWorkshopToken} from '../../services/guestWorkshopLinks.js';
dotenv.config();
assert.ok(['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST));
process.env.PORT='3037'; process.env.DISABLE_NOTIFICATION_JOBS='false'; delete process.env.DISABLE_APP_LISTEN;
register('./mockLoader.js',import.meta.url);
const f=JSON.parse(await readFile('/tmp/mtc-notification-audit-fixture.json','utf8'));
const db=await mysql.createConnection({host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_DATABASE,timezone:'Z'});
const runId=randomUUID(); const owned=[];
const api=async(path,body)=>{const r=await fetch(`http://127.0.0.1:3037/api${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
const responses=f.promptIds.map((promptId,i)=>({moduleId:f.moduleId,promptId,content:[{questionText:`Notification audit question ${i+1}`,answer:`Delayed audit ${i+1}`}]}));
const jobs=u=>state.jobs.filter(j=>j.name==='guestRegistrationInvite' && j.data.userId===u.id);
const mailCount=u=>state.emails.filter(m=>m.To===u.email).length;
let worker;
const skip=async(job,u)=>{const before=mailCount(u);await worker(job);assert.equal(mailCount(u),before,'Obsolete job must not send an email');};
async function create(label){
 const email=`audit-n009-${label}-${runId}@example.invalid`; const u={email}; owned.push(u);
 const save=await api('/homepage/responses',{email,workshopId:f.workshopId,responses:responses.slice(0,1)});
 assert.equal(save.status,201);u.id=save.data.userId;
 u.token=createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET,{userId:u.id,email,workshopId:f.workshopId});
 assert.equal(jobs(u).length,1);assert.equal(jobs(u)[0].data.rsvpEarned,false);return u;
}
async function complete(u){const r=await api('/homepage/responses',{guestToken:u.token,workshopId:f.workshopId,responses});assert.equal(r.status,201);assert.equal(r.data.rsvpEarned,true);assert.equal(jobs(u).length,2);}
async function upgrade(u){const r=await api('/users/registration',{guestToken:u.token,email:u.email,username:`n009_${u.id}_${runId.slice(0,5)}`,first_name:'Delayed',last_name:'Audit',user_password:`Audit-${randomUUID()}!`,user_phone:'',notification_settings:{channel:'none'}});assert.equal(r.status,201);}
try {
 const [[current]]=await db.query('SELECT workshop_id FROM workshops WHERE workshop_date>UTC_TIMESTAMP() ORDER BY workshop_date,workshop_id DESC LIMIT 1');assert.equal(current?.workshop_id,f.workshopId);
 const [mods]=await db.query('SELECT workshop_module_id,workshop_module_name,workshop_module_status FROM workshop_modules WHERE workshop_id=?',[f.workshopId]);assert.equal(mods.length,1);assert.equal(mods[0].workshop_module_id,f.moduleId);assert.equal(mods[0].workshop_module_name,`N-001 Notification Audit ${f.runId}`);assert.equal(mods[0].workshop_module_status,'open');
 await import('../../app.js');await import('../../workers/notificationWorker.js');worker=state.workers.get('notificationQueue');
 const a=await create('old-first');await complete(a);
 await skip(jobs(a)[0],a);await worker(jobs(a)[1]);assert.equal(mailCount(a),1);
 assert.match(state.emails.at(-1).TextBody,/you have earned a workshop RSVP/i);
 assert.doesNotMatch(state.emails.at(-1).TextBody,/Complete the remaining/);
 await skip(jobs(a)[0],a);
 console.log('N-009 PASS: delayed partial suppressed before/after earned delivery; one earned email.');
 const b=await create('new-first');await complete(b);
 await worker(jobs(b)[1]);await skip(jobs(b)[0],b);assert.equal(mailCount(b),1);
 await Promise.all([skip(jobs(b)[0],b),skip(jobs(b)[0],b)]);assert.equal(mailCount(b),1);
 console.log('N-009 PASS: reversed order and concurrent obsolete jobs send no extra notices.');
 const c=await create('partial-upgrade');
 await worker(jobs(c)[0]);assert.equal(mailCount(c),1);assert.match(state.emails.at(-1).TextBody,/Complete the remaining/);
 // Existing explicit resend semantics remain: eligible requested links may send again.
 const fresh=await api('/homepage/guest-link',{email:c.email,workshopId:f.workshopId});assert.equal(fresh.status,200);await worker(jobs(c).at(-1));assert.equal(mailCount(c),2);
 // A fabricated stale earned job must not claim an RSVP that does not exist.
 await skip({...jobs(c)[0],id:`stale-earned-${c.id}`,data:{...jobs(c)[0].data,rsvpEarned:true}},c);
 // Legacy jobs omit the workshop/RSVP snapshot. Still-partial guests can continue.
 const legacy={...jobs(c)[0],id:`legacy-${c.id}`,data:{userId:c.id,email:c.email}};
 await worker(legacy);assert.equal(mailCount(c),3);
 await upgrade(c);await skip(jobs(c)[0],c);await skip(jobs(c).at(-1),c);await skip(legacy,c);
 await upgrade(a);await skip(jobs(a)[0],a);await skip(jobs(a)[1],a);
 console.log('N-009 PASS: still-partial and explicitly requested links work; stale earned, partial-after-upgrade and earned-after-upgrade jobs suppressed; legacy partial jobs supported.');
 const [[missing]]=await db.query('SELECT COUNT(*) count FROM workshops WHERE workshop_id=2147483647');assert.equal(missing.count,0);
 await skip({...jobs(b)[1],id:`missing-workshop-${b.id}`,data:{...jobs(b)[1].data,workshopId:2147483647}},b);
 const old=jobs(b)[1];await db.query('DELETE FROM workshop_responses WHERE user_id=?',[b.id]);await db.query('DELETE FROM workshop_rsvps WHERE user_id=?',[b.id]);await db.query('DELETE FROM users WHERE user_id=? AND email=?',[b.id,b.email]);await skip(old,b);
 assert.equal(state.texts.length,0);
 const [skips]=await db.query("SELECT metadata FROM activity_events WHERE user_id IN (?) AND event_type='notification.skipped'",[owned.map(u=>u.id)]);
 assert.ok(skips.length>=10,'Suppressed jobs must have activity evidence');
 console.log(`N-009 PASS run=${runId}, users=${owned.map(u=>u.id)}: missing records suppressed, zero SMS, ${skips.length} suppression history rows. Queue/provider mocks only; same-current-state delivery retries belong to N-040–045.`);
} finally {
 for(const u of owned){const [[row]]=await db.query('SELECT user_id FROM users WHERE email=?',[u.email]);if(!row)continue;await db.query('DELETE FROM workshop_responses WHERE user_id=?',[row.user_id]);await db.query('DELETE FROM workshop_rsvps WHERE user_id=?',[row.user_id]);await db.query('DELETE FROM users WHERE user_id=? AND email=?',[row.user_id,u.email]);}
 await db.end();
}
process.exit(0);
