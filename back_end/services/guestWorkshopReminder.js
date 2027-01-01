// Caller owns the save transaction. A later save never moves the original due time.
export async function saveGuestReminderChoice(db, { userId, workshopId, optedIn, completed }) {
  if (completed || optedIn === false) {
    await db.query('UPDATE guest_workshop_reminders SET opted_in=FALSE WHERE user_id=? AND workshop_id=?', [userId, workshopId]);
  } else if (optedIn === true) {
    await db.query(`INSERT INTO guest_workshop_reminders (user_id,workshop_id,opted_in,due_at)
      VALUES (?,?,TRUE,UTC_TIMESTAMP(3) + INTERVAL 24 HOUR)
      ON DUPLICATE KEY UPDATE opted_in=IF(status='pending',TRUE,opted_in)`, [userId, workshopId]);
  }
  return readGuestReminder(db, userId, workshopId);
}
export async function readGuestReminder(db, userId, workshopId) {
  const [[row]] = await db.query(`SELECT reminder_id, opted_in, status,
    GREATEST(0, TIMESTAMPDIFF(MICROSECOND,UTC_TIMESTAMP(3),due_at)/1000) delay_ms
    FROM guest_workshop_reminders WHERE user_id=? AND workshop_id=?`, [userId, workshopId]);
  return row;
}
export const reminderEnabled = row => Boolean(row?.opted_in) && row.status === 'pending';
export async function enqueueGuestReminder(queue, row, userId, workshopId) {
  if (!reminderEnabled(row)) return null;
  return queue.add('guestWorkshopReminder', { reminderId: row.reminder_id, userId, workshopId }, {
    jobId: `guest-workshop-reminder-${row.reminder_id}`, delay: Math.ceil(Number(row.delay_ms)),
    attempts: 3, backoff: { type: 'exponential', delay: 60000 },
  });
}

// Serialize duplicate consumers using the reminder row. Mark sent only after
// provider acceptance. Provider acceptance followed by commit failure remains an
// ambiguous delivery; this does not promise exactly-once external delivery.
export async function deliverGuestReminder(pool, { reminderId, userId, workshopId }, send) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const [[user]] = await db.query('SELECT user_id,user_type,email,first_name FROM users WHERE user_id=? FOR UPDATE', [userId]);
    const [[row]] = await db.query(`SELECT *, due_at<=UTC_TIMESTAMP(3) is_due FROM guest_workshop_reminders
      WHERE reminder_id=? AND user_id=? AND workshop_id=? FOR UPDATE`, [reminderId, userId, workshopId]);
    const skip = async reason => {
      if (row?.status === 'pending') await db.query("UPDATE guest_workshop_reminders SET status='skipped' WHERE reminder_id=?", [reminderId]);
      await db.commit(); return { skipped: reason };
    };
    if (!row) return await skip('missing_record');
    if (row.status !== 'pending') return await skip('already_completed');
    if (!row.opted_in) return await skip('preferences');
    if (!user || user.user_type !== 'guest') return await skip('state_changed');
    if (!row.is_due) throw new Error('Guest reminder is not due yet');
    const [[workshop]] = await db.query(`SELECT workshop_id,workshop_name FROM workshops
      WHERE workshop_date>UTC_TIMESTAMP() ORDER BY workshop_date,workshop_id DESC LIMIT 1`);
    if (Number(workshop?.workshop_id) !== Number(workshopId)) return await skip('state_changed');
    const [[rsvp]] = await db.query('SELECT 1 FROM workshop_rsvps WHERE user_id=? AND workshop_id=? LIMIT 1', [userId,workshopId]);
    if (rsvp) return await skip('already_completed');
    const [[progress]] = await db.query(`SELECT
      SUM(wr.workshop_response_id IS NOT NULL) answered,
      SUM(wr.workshop_response_id IS NULL AND wm.workshop_module_status='open') available
      FROM workshop_prompts wp JOIN workshop_modules wm ON wm.workshop_module_id=wp.workshop_module_id
      LEFT JOIN workshop_responses wr ON wr.workshop_prompt_id=wp.workshop_prompt_id AND wr.user_id=?
      WHERE wm.workshop_id=?`, [userId,workshopId]);
    if (!Number(progress.answered) || !Number(progress.available)) return await skip('state_changed');
    const result = await send({ user, workshop });
    if (result?.status !== 'provider_accepted') throw new Error('Guest reminder email was not accepted');
    await db.query("UPDATE guest_workshop_reminders SET status='sent',sent_at=UTC_TIMESTAMP(3) WHERE reminder_id=?", [reminderId]);
    await db.commit();
    return { sent: true };
  } catch (error) { await db.rollback(); throw error; }
  finally { db.release(); }
}
