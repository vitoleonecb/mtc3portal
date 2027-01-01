import { changeModuleStatus } from '../services/moduleActivityService.js';
import { withActivityContext } from '../services/activityContext.js';
import { Worker, DelayedError } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import notificationQueue from '../queues/notificationQueue.js';
import { scheduleNextCycle } from '../services/cycleService.js';

dotenv.config({ path: '../.env' });

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  multipleStatements: true,
  waitForConnections: true,
});

const connection = new IORedis({ maxRetriesPerRequest: null });

const moduleWorker = new Worker(
  'moduleQueue',
  async (job, token) => withActivityContext({ requestId: job.data?._activity?.requestId }, async () => {
    console.log(`[moduleWorker] job: ${job.name}, id=${job.id}`);

    const { moduleId } = job.data;

    let newStatus;

    switch (job.name) {
      case 'openModule':
        newStatus = 'open';
        break;

      case 'processModule':
        newStatus = 'processing';
        break;

      case 'completeModule':
        newStatus = 'completed';
        break;

      default:
        return;
    }

    const transition = await changeModuleStatus(db, { moduleId, workshopId: job.data.workshopId,
      newStatus, jobId: job.id, jobName: job.name, requestId: job.data?._activity?.requestId });
    if (transition.error) throw new Error(transition.error);
    if (transition.deferred) {
      await job.moveToDelayed(Date.now() + 30000, token);
      throw new DelayedError();
    }
    if (!transition.changed) return;

    // ── Notification: module opened ──
    if (newStatus === 'open' && job.data.workshopId) {
      try {
        await notificationQueue.add('moduleOpen', { moduleId, workshopId: job.data.workshopId });
        console.log(`Enqueued moduleOpen notification for module ${moduleId}`);
      } catch (e) {
        console.error('Failed to enqueue moduleOpen notification:', e.message);
      }
    }

    // Auto-repeat: when all modules in the workshop are completed, schedule next cycle
    if (newStatus === 'completed' && job.data.workshopId) {
      try {
        const [remaining] = await db.query(
          `SELECT COUNT(*) AS cnt FROM workshop_modules
           WHERE workshop_id = ? AND workshop_module_status != 'completed'`,
          [job.data.workshopId]
        );
        if (Number(remaining[0].cnt) === 0) {
          console.log(`All modules completed for workshop ${job.data.workshopId}, checking auto-repeat...`);
          await scheduleNextCycle(job.data.workshopId);

          // ── Notification: materials ready ──
          // Find users who responded to ALL modules in this workshop
          try {
            const workshopId = job.data.workshopId;
            const [modules] = await db.query(
              'SELECT workshop_module_id FROM workshop_modules WHERE workshop_id = ?',
              [workshopId]
            );
            const moduleIds = modules.map(m => m.workshop_module_id);
            const totalModules = moduleIds.length;

            if (totalModules > 0) {
              // Users who have at least one response in every module
              const [eligibleRows] = await db.query(
                `SELECT wr.user_id, COUNT(DISTINCT wp.workshop_module_id) AS modules_responded
                 FROM workshop_responses wr
                 JOIN workshop_prompts wp ON wr.workshop_prompt_id = wp.workshop_prompt_id
                 WHERE wp.workshop_module_id IN (?)
                 GROUP BY wr.user_id
                 HAVING modules_responded = ?`,
                [moduleIds, totalModules]
              );
              const eligibleUserIds = eligibleRows.map(r => r.user_id);
              if (eligibleUserIds.length > 0) {
                await notificationQueue.add('materialsReady', { workshopId, eligibleUserIds });
                console.log(`Enqueued materialsReady notification for ${eligibleUserIds.length} users`);
              }
            }
          } catch (notifErr) {
            console.error('Failed to enqueue materialsReady notification:', notifErr.message);
          }
        }
      } catch (e) {
        console.error('Auto-repeat check error:', e);
      }
    }
  }),
  { connection }
);

export default moduleWorker;
