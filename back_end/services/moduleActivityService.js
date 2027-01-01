import { activityTransaction } from './activityTransaction.js';
import { recordActivity } from './activityService.js';
export const MODULE_PHASES = ['pending', 'open', 'processing', 'completed'];

export async function changeModuleStatus(pool, { moduleId, workshopId, newStatus, actorUserId, requestId, jobId, jobName }) {
  if (!MODULE_PHASES.includes(newStatus)) return { error: 'Invalid module status', status: 400 };
  return activityTransaction(pool, async db => {
    const [[module]] = await db.query(`SELECT workshop_id, workshop_module_status FROM workshop_modules
      WHERE workshop_module_id = ? FOR UPDATE`, [moduleId]);
    if (!module || (workshopId != null && Number(workshopId) !== Number(module.workshop_id))) return { error: 'Module not found', status: 404 };
    const scheduled = jobName != null;
    let cycle;
    if (scheduled) {
      [[cycle]] = await db.query(`SELECT status FROM cycle_jobs WHERE module_id = ? AND bullmq_job_id = ? AND job_name = ? FOR UPDATE`, [moduleId, String(jobId), jobName]);
      if (cycle && cycle.status !== 'pending') return { changed: false, workshopId: module.workshop_id };
    }
    const before = module.workshop_module_status;
    // Old/delayed jobs must not reopen a later phase. Legacy jobs without a
    // cycle row still get the expected-phase check and transactional history.
    const expected = { openModule: 'pending', processModule: 'open', completeModule: 'processing' }[jobName];
    // A prerequisite may still be delayed or awaiting retry. Do not consume
    // this job as stale until the module has actually reached/passed its phase.
    if (scheduled && MODULE_PHASES.indexOf(before) < MODULE_PHASES.indexOf(expected)) {
      return { changed: false, deferred: true, workshopId: module.workshop_id };
    }
    const changed = before !== newStatus && (!scheduled || before === expected);
    if (changed) {
      await db.execute('UPDATE workshop_modules SET workshop_module_status = ? WHERE workshop_module_id = ?', [newStatus, moduleId]);
      await recordActivity(db, { eventType: 'module.status_changed', actorKind: scheduled ? 'system' : 'admin',
        actorUserId: scheduled ? undefined : actorUserId, workshopId: module.workshop_id, moduleId, requestId,
        jobId: jobId == null ? undefined : String(jobId), metadata: { from: before, to: newStatus, source: scheduled ? 'scheduled' : 'admin' } });
    }
    if (scheduled && cycle) await db.execute(`UPDATE cycle_jobs SET status = 'completed'
      WHERE module_id = ? AND bullmq_job_id = ? AND job_name = ? AND status = 'pending'`, [moduleId, String(jobId), jobName]);
    return { changed, workshopId: module.workshop_id };
  });
}
