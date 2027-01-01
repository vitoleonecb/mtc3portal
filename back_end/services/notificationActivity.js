import { bestEffortActivityRecord as bestEffortNotificationRecord } from './activityRecorder.js';
export { bestEffortActivityRecord as bestEffortNotificationRecord, closeActivityRecorderPool as closeNotificationActivityPool } from './activityRecorder.js';
import { NOTIFICATION_TYPES } from './activityService.js';
import { activityContext, withActivityContext } from './activityContext.js';

const safeId = value => /^[1-9]\d*$/.test(String(value)) ? value : undefined;
const safeRequestId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
const safeJobId = value => value != null && /^[a-zA-Z0-9:_-]{1,100}$/.test(String(value)) ? String(value) : undefined;
export function notificationContext(name, data = {}, job = {}) {
  return { messageType: NOTIFICATION_TYPES.includes(name) ? name : 'unknown',
    userId: safeId(data.userId), workshopId: safeId(data.workshopId), moduleId: safeId(data.moduleId),
    showcaseId: safeId(data.showcaseId), ticketId: safeId(data.ticketId),
    responseId: safeId(data.responseId), requestId: safeRequestId(data._activity?.requestId) || activityContext().requestId,
    jobId: safeJobId(job.id), attempt: Number.isSafeInteger(job.attemptsMade) ? job.attemptsMade + 1 : 0 };
}
// Enrich only the active job with references resolved from trusted database rows.
export function setNotificationResources(resources) {
  const context = activityContext();
  for (const key of ['userId', 'workshopId', 'moduleId', 'responseId', 'showcaseId', 'ticketId']) {
    if (safeId(resources[key]) !== undefined) context[key] = safeId(resources[key]);
  }
}
export async function notificationOutcome(kind, { stage = 'delivery', channel = 'none', reason, userId, context = activityContext() } = {}) {
  if (context.outcomes) context.outcomes.count++;
  const event = { eventType: `notification.${kind}`, actorKind: 'system',
    userId: safeId(userId ?? context.userId), workshopId: context.workshopId,
    showcaseId: context.showcaseId, ticketId: context.ticketId,
    moduleId: context.moduleId, responseId: context.responseId, requestId: context.requestId, jobId: context.jobId,
    metadata: { messageType: context.messageType || 'unknown', stage, channel, attempt: context.attempt || 0,
      ...(reason ? { reason } : {}) } };
  try { await (context.record || bestEffortNotificationRecord)(event); }
  catch { console.error('[activity] notification history write failed'); }
}
export const skipNotification = (reason, userId) => notificationOutcome('skipped', { stage: 'job', reason, userId });

export async function runNotificationJob(job, action, record = bestEffortNotificationRecord) {
  const context = { ...notificationContext(job.name, job.data, { id: job.id, attemptsMade: job.attemptsMade ?? 0 }), record, outcomes: { count: 0 } };
  return withActivityContext(context, async () => {
    try {
      const result = await action();
      if (context.outcomes.count === 0) await skipNotification('no_action');
      return result;
    } catch (error) {
      await notificationOutcome('failed', { stage: 'job', reason: 'processing_error' });
      throw error;
    }
  });
}

export async function enqueueNotification({ name, data = {}, opts, enqueue, disabled, record = bestEffortNotificationRecord }) {
  const context = { ...notificationContext(name, data), record, outcomes: activityContext().outcomes };
  const payload = { ...data };
  // Request context comes from server middleware; no raw request/job data enters history.
  if (context.requestId) payload._activity = { requestId: context.requestId };
  if (disabled) {
    await notificationOutcome('skipped', { stage: 'queue', reason: 'disabled', context });
    return null;
  }
  let job;
  try { job = await enqueue(name, payload, opts); }
  catch (error) {
    await notificationOutcome('failed', { stage: 'queue', reason: 'enqueue_error', context });
    throw error;
  }
  await notificationOutcome('queued', { stage: 'queue', context: { ...context, jobId: safeJobId(job?.id) } });
  return job;
}
