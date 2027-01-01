import { getPromptContext, promptMatchesRoute } from './workshopAccessPolicy.js';
import { recordActivity } from './activityService.js';

async function transaction(pool, action) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await action(db);
    if (result.error) await db.rollback();
    else await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally { db.release(); }
}

export async function saveOpenPromptResponse(pool, { workshopId, moduleId, promptId, userId, content, requestId, isAdmin = false }) {
  return transaction(pool, async db => {
    // Serialize submissions for this module with lifecycle updates. Recheck status
    // under this lock, so a response cannot be committed after processing starts.
    await db.query(`SELECT workshop_module_id FROM workshop_modules
      WHERE workshop_module_id = ? AND workshop_id = ? FOR UPDATE`, [moduleId, workshopId]);
    const prompt = await getPromptContext(db, promptId);
    if (!promptMatchesRoute(prompt, workshopId, moduleId)) return { status: 404, error: 'Prompt not found in this module' };
    if (prompt.moduleStatus !== 'open') return { status: 409, error: 'This module is no longer open for responses' };
    if (content == null) return { status: 400, error: 'Response content is required' };
    const [existing] = await db.query(`SELECT workshop_response_id, moderation_status
      FROM workshop_responses WHERE user_id = ? AND workshop_prompt_id = ?
      ORDER BY workshop_response_id DESC LIMIT 1 FOR UPDATE`, [userId, promptId]);
    if (existing.length && existing[0].moderation_status !== 'declined') return { status: 409, error: 'A response already exists for this prompt' };
    const storedContent = typeof content === 'string' ? content : JSON.stringify(content);
    const moderationStatus = existing.length ? 'pending' : [1, 3, 6, 7, 9].includes(Number(prompt.templateId)) ? 'approved' : 'pending';
    let responseId = existing[0]?.workshop_response_id;
    if (existing.length) {
      await db.execute(`UPDATE workshop_responses SET workshop_response_content = ?,
        workshop_response_acceptance = 0, moderation_status = 'pending' WHERE workshop_response_id = ?`, [storedContent, responseId]);
    } else {
      const [insert] = await db.execute(`INSERT INTO workshop_responses
        (user_id, workshop_prompt_id, workshop_response_content, workshop_response_acceptance, moderation_status)
        VALUES (?, ?, ?, ?, ?)`, [userId, promptId, storedContent, moderationStatus === 'approved' ? 1 : 0, moderationStatus]);
      responseId = insert.insertId;
    }
    await recordActivity(db, { eventType: existing.length ? 'response.revised' : 'response.submitted',
      actorKind: isAdmin ? 'admin' : 'user', actorUserId: userId, userId,
      workshopId, moduleId, promptId, responseId, requestId, metadata: { moderationStatus } });
    return { status: 201, promptId: Number(promptId), revised: existing.length > 0, moderationStatus };
  });
}

export async function moderateResponse(pool, { responseId, status, actorUserId, requestId }) {
  if (!['pending', 'approved', 'declined'].includes(status)) throw new Error('Invalid moderation state');
  return transaction(pool, async db => {
    // Lock only the response before reading its context, avoiding a join lock on
    // the module in the opposite order to the participant submission path.
    const [[row]] = await db.query(`SELECT user_id, workshop_prompt_id, moderation_status
      FROM workshop_responses WHERE workshop_response_id = ? FOR UPDATE`, [responseId]);
    if (!row) return { status: 404, error: 'Response not found' };
    if (row.moderation_status === status) return { changed: false, moderationStatus: status };
    const prompt = await getPromptContext(db, row.workshop_prompt_id);
    if (!prompt) throw new Error('Missing response context');
    await db.execute(`UPDATE workshop_responses SET moderation_status = ?, workshop_response_acceptance = ?
      WHERE workshop_response_id = ?`, [status, status === 'approved' ? 1 : 0, responseId]);
    await recordActivity(db, { eventType: 'response.moderated', actorKind: 'admin', actorUserId,
      userId: row.user_id, workshopId: prompt.workshopId, moduleId: prompt.moduleId,
      promptId: row.workshop_prompt_id, responseId, requestId,
      metadata: { from: row.moderation_status, to: status } });
    return { changed: true, moderationStatus: status };
  });
}
