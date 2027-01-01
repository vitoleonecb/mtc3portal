import { recordActivity } from './activityService.js';
import { activityTransaction } from './activityTransaction.js';

export async function ensureWorkshopRsvpForCompletedPrompts(options) {
  const result = options.inTransaction
    ? await earnRsvp(options)
    : await activityTransaction(options.connection, db => earnRsvp({ ...options, connection: db }));
  // Never queue inside the guest-save transaction. Its caller sends the guest notice after commit.
  if (result.created && options.notifyOnCreate !== false && !options.inTransaction) {
    try {
      await options.notificationQueue.add('workshopRsvpUnconfirmed', {
        userId: Number(options.userId), workshopId: Number(options.workshopId),
      });
    } catch { console.error('[rsvp] notification enqueue failed'); }
  }
  return result;
}

async function earnRsvp({
  connection,
  userId,
  workshopId,
  requestId,
}) {
  const normalizedWorkshopId = Number(workshopId);
  const normalizedUserId = Number(userId);

  if (!normalizedWorkshopId || !normalizedUserId) {
    return { eligible: false, created: false, reason: 'missing_user_or_workshop' };
  }

  // Serialize earning for one participant; also coordinate with guest upgrades/saves.
  await connection.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [normalizedUserId]);

  const [[{ moduleCount, emptyModuleCount }]] = await connection.query(
    `SELECT COUNT(DISTINCT wm.workshop_module_id) AS moduleCount,
            COUNT(DISTINCT CASE WHEN wp.workshop_prompt_id IS NULL THEN wm.workshop_module_id END) AS emptyModuleCount
     FROM workshop_modules wm
     LEFT JOIN workshop_prompts wp ON wp.workshop_module_id = wm.workshop_module_id
     WHERE wm.workshop_id = ?`,
    [normalizedWorkshopId]
  );

  const [[{ requiredPromptCount }]] = await connection.query(
    `SELECT COUNT(DISTINCT wp.workshop_prompt_id) AS requiredPromptCount
     FROM workshop_modules wm
     JOIN workshop_prompts wp ON wp.workshop_module_id = wm.workshop_module_id
     WHERE wm.workshop_id = ?`,
    [normalizedWorkshopId]
  );

  const [[{ completedPromptCount }]] = await connection.query(
    `SELECT COUNT(DISTINCT wr.workshop_prompt_id) AS completedPromptCount
     FROM workshop_responses wr
     JOIN workshop_prompts wp ON wp.workshop_prompt_id = wr.workshop_prompt_id
     JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
     WHERE wr.user_id = ?
       AND wm.workshop_id = ?`,
    [normalizedUserId, normalizedWorkshopId]
  );

  const required = Number(requiredPromptCount || 0);
  const completed = Number(completedPromptCount || 0);

  if (Number(moduleCount) === 0 || Number(emptyModuleCount) > 0 || required === 0 || completed < required) {
    return {
      eligible: false,
      created: false,
      requiredPromptCount: required,
      completedPromptCount: completed,
    };
  }

  const [existingRsvp] = await connection.query(
    'SELECT 1 FROM workshop_rsvps WHERE user_id = ? AND workshop_id = ? LIMIT 1',
    [normalizedUserId, normalizedWorkshopId]
  );

  if (existingRsvp.length > 0) {
    return {
      eligible: true,
      created: false,
      alreadyExists: true,
      requiredPromptCount: required,
      completedPromptCount: completed,
    };
  }

  try {
    await connection.query(
      'INSERT INTO workshop_rsvps (user_id, workshop_id) VALUES (?, ?)',
      [normalizedUserId, normalizedWorkshopId]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return {
        eligible: true,
        created: false,
        alreadyExists: true,
        requiredPromptCount: required,
        completedPromptCount: completed,
      };
    }
    throw error;
  }

  await recordActivity(connection, { eventType: 'rsvp.earned', actorKind: 'system',
    userId: normalizedUserId, workshopId: normalizedWorkshopId, requestId, metadata: {} });

  return {
    eligible: true,
    created: true,
    requiredPromptCount: required,
    completedPromptCount: completed,
  };
}

export async function updateWorkshopRsvp(pool, { userId, workshopId, action, actorUserId, actorKind, requestId }) {
  if (!['confirm', 'unconfirm', 'checkin'].includes(action)) throw new Error('Invalid RSVP action');
  return activityTransaction(pool, async db => {
    const [[row]] = await db.query(`SELECT rsvp_confirmation_status, checked_in FROM workshop_rsvps
      WHERE user_id = ? AND workshop_id = ? FOR UPDATE`, [userId, workshopId]);
    if (!row) return { found: false, changed: false };
    let changed = false;
    if (action === 'checkin') {
      changed = !row.checked_in;
      if (changed) await db.query(`UPDATE workshop_rsvps SET checked_in = 1, checked_in_at = UTC_TIMESTAMP()
        WHERE user_id = ? AND workshop_id = ?`, [userId, workshopId]);
    } else {
      if (action === 'confirm' && row.rsvp_confirmation_status !== 'confirmed') {
        await db.query(`UPDATE workshop_rsvps SET rsvp_confirmation_status = 'confirmed' WHERE user_id = ? AND workshop_id = ?`, [userId, workshopId]);
      } else if (action === 'unconfirm') {
        await db.query(`UPDATE workshop_rsvps SET rsvp_confirmation_status = DEFAULT WHERE user_id = ? AND workshop_id = ?`, [userId, workshopId]);
      }
      const [[updated]] = await db.query(`SELECT rsvp_confirmation_status FROM workshop_rsvps WHERE user_id = ? AND workshop_id = ?`, [userId, workshopId]);
      changed = updated.rsvp_confirmation_status !== row.rsvp_confirmation_status;
    }
    if (changed) await recordActivity(db, { eventType: { confirm: 'rsvp.confirmed', unconfirm: 'rsvp.unconfirmed', checkin: 'rsvp.checked_in' }[action],
      actorKind, actorUserId, userId, workshopId, requestId, metadata: {} });
    return { found: true, changed };
  });
}
