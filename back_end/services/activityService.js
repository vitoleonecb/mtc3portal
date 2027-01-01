// No app import: callers supply the transaction/connection, including workers.
export const ACTIVITY_RETENTION_DAYS = 90;
const DAY = 86400000;
export const EVENT_TYPES = ['response.submitted', 'response.revised', 'response.moderated',
  'guest.responses_saved', 'guest.upgraded', 'rsvp.earned', 'rsvp.confirmed', 'rsvp.unconfirmed', 'rsvp.checked_in',
  'account.created', 'account.email_verified', 'auth.login_succeeded', 'auth.login_failed',
  'module.status_changed', 'ticket.created', 'ticket.claimed', 'ticket.confirmed', 'ticket.unconfirmed', 'ticket.cancelled',
  'payment.confirmation_rejected',
  'notification.queued', 'notification.skipped', 'notification.provider_accepted', 'notification.failed'];
export const NOTIFICATION_TYPES = ['responseDeclined', 'moduleOpen', 'lastDayReminder', 'materialsReady',
  'workshopRsvpUnconfirmed', 'monthlyShowcaseCheck', 'showcaseRsvpUnconfirmed', 'showcaseTicket',
  'newShowcase', 'confirmEmail', 'resetPassword', 'guestRegistrationInvite', 'guestWorkshopReminder', 'showcaseCreatedFallback', 'unknown'];
export const NOTIFICATION_REASONS = ['disabled', 'enqueue_error', 'provider_error', 'missing_destination',
  'preferences', 'missing_record', 'state_changed', 'already_completed', 'no_recipients', 'no_action', 'processing_error', 'unknown_job'];
const STATES = ['pending', 'approved', 'declined'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JOB = /^[a-zA-Z0-9:_-]{1,100}$/;
const FILTERS = {
  userId: 'user_id', actorUserId: 'actor_user_id', workshopId: 'workshop_id',
  showcaseId: 'showcase_id', ticketId: 'ticket_id',
  eventType: 'event_type', outcome: 'outcome', requestId: 'request_id', jobId: 'job_id',
};

export class ActivityInputError extends Error {}
function invalid() { throw new ActivityInputError('Invalid activity parameters'); }
export function activityId(value) {
  const id = String(value);
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) invalid();
  return id;
}
function optionalId(value) { return value == null ? null : activityId(value); }
function iso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) invalid();
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) invalid();
  return value;
}
function mysqlTime(value) { return value.replace('T', ' ').replace('Z', ''); }

export function canReadActivity(user) {
  return user?.is_admin === true && user?.user_type === 'admin';
}
export function requireActivityRead(req, res, next) {
  if (!canReadActivity(req.user)) return res.status(403).json({ error: 'Activity access denied' });
  next();
}

export async function recordActivity(db, event) {
  if (!EVENT_TYPES.includes(event.eventType)) invalid();
  if (!['user', 'admin', 'guest', 'system', 'anonymous'].includes(event.actorKind)) invalid();
  if (!['system', 'anonymous'].includes(event.actorKind) && event.actorUserId == null) invalid();
  if (event.requestId != null && !UUID.test(event.requestId)) invalid();
  if (event.jobId != null && !JOB.test(event.jobId)) invalid();
  const metadata = event.metadata ?? {};
  let validators;
  let outcome = 'succeeded';
  if (event.eventType === 'response.moderated') validators = { from: v => STATES.includes(v), to: v => STATES.includes(v) };
  else if (event.eventType.startsWith('response.')) validators = { moderationStatus: v => STATES.includes(v) };
  else if (event.eventType === 'guest.responses_saved') validators = { savedCount: v => Number.isSafeInteger(v) && v > 0 };
  else if (event.eventType === 'account.email_verified') validators = { method: v => ['confirmation_token', 'guest_proof'].includes(v) };
  else if (event.eventType === 'auth.login_succeeded') validators = { method: v => ['password', 'password_reset'].includes(v) };
  else if (event.eventType === 'auth.login_failed') {
    outcome = 'failed';
    validators = { reason: v => ['invalid_credentials', 'invalid_request', 'internal_error'].includes(v) };
  } else if (event.eventType === 'module.status_changed') {
    const phase = v => ['pending', 'open', 'processing', 'completed'].includes(v);
    validators = { from: phase, to: phase, source: v => ['admin', 'scheduled'].includes(v) };
  } else if (event.eventType.startsWith('ticket.')) {
    validators = { ticketType: v => ['membership', 'one_off'].includes(v),
      from: v => ['none', 'confirmed', 'unconfirmed', 'checked_in', 'cancelled'].includes(v),
      to: v => ['confirmed', 'unconfirmed', 'cancelled'].includes(v),
      source: v => ['api', 'public', 'webhook', 'membership_claim', 'admin_batch', 'scheduled_batch'].includes(v) };
  } else if (event.eventType === 'payment.confirmation_rejected') {
    outcome = 'rejected';
    validators = { reason: v => ['invalid_reference', 'lookup_failed', 'payment_mismatch', 'owner_mismatch', 'ticket_conflict', 'missing_owner'].includes(v),
      source: v => ['api', 'public', 'webhook'].includes(v) };
  }
  else if (event.eventType.startsWith('notification.')) {
    outcome = event.eventType === 'notification.failed' ? 'failed' : event.eventType === 'notification.skipped' ? 'skipped' : 'succeeded';
    validators = { messageType: v => NOTIFICATION_TYPES.includes(v), stage: v => ['queue', 'delivery', 'job'].includes(v),
      channel: v => ['email', 'sms', 'none'].includes(v), attempt: v => Number.isSafeInteger(v) && v >= 0 };
    if (['failed', 'skipped'].includes(outcome)) validators.reason = v => NOTIFICATION_REASONS.includes(v);
  } else validators = {};
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
      || Object.keys(metadata).length !== Object.keys(validators).length
      || Object.entries(validators).some(([key, validate]) => !Object.hasOwn(metadata, key) || !validate(metadata[key]))) invalid();
  const [result] = await db.execute(
    `INSERT INTO activity_events
      (occurred_at, event_type, outcome, actor_kind, actor_user_id, user_id,
       workshop_id, module_id, prompt_id, response_id, request_id, job_id, showcase_id, ticket_id, metadata)
     VALUES (UTC_TIMESTAMP(3), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [event.eventType, outcome, event.actorKind, optionalId(event.actorUserId), optionalId(event.userId),
      optionalId(event.workshopId), optionalId(event.moduleId), optionalId(event.promptId),
      optionalId(event.responseId), event.requestId ?? null, event.jobId ?? null, optionalId(event.showcaseId), optionalId(event.ticketId), JSON.stringify(metadata)]
  );
  return String(result.insertId);
}

// CAST IDs to strings to avoid BIGINT rounding in JS and preserve cursor ties.
const PROJECTION = `CAST(id AS CHAR) AS id,
  DATE_FORMAT(occurred_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS occurredAt,
  event_type AS eventType, outcome, actor_kind AS actorKind,
  CAST(actor_user_id AS CHAR) AS actorUserId, CAST(user_id AS CHAR) AS userId,
  CAST(workshop_id AS CHAR) AS workshopId, CAST(module_id AS CHAR) AS moduleId,
  CAST(prompt_id AS CHAR) AS promptId, CAST(response_id AS CHAR) AS responseId,
  request_id AS requestId, job_id AS jobId, metadata,
  CAST(showcase_id AS CHAR) AS showcaseId, CAST(ticket_id AS CHAR) AS ticketId`;
function present(row) {
  return { ...row, occurredAt: row.occurredAt.replace(/(\.\d{3})\d{3}Z$/, '$1Z'),
    metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata };
}

export function parseActivityQuery(query, now = new Date()) {
  const keys = [...Object.keys(FILTERS), 'from', 'to', 'limit', 'cursor'];
  if (Object.keys(query).some(key => !keys.includes(key) || typeof query[key] !== 'string')) invalid();
  const filters = {};
  for (const key of Object.keys(FILTERS)) {
    if (query[key] === undefined) continue;
    const value = query[key];
    if (key.endsWith('UserId') || key === 'userId' || key === 'workshopId' || key === 'showcaseId' || key === 'ticketId') activityId(value);
    if (key === 'eventType' && !EVENT_TYPES.includes(value)) invalid();
    if (key === 'outcome' && !['succeeded', 'rejected', 'failed', 'skipped'].includes(value)) invalid();
    if (key === 'requestId' && !UUID.test(value)) invalid();
    if (key === 'jobId' && !JOB.test(value)) invalid();
    filters[key] = value;
  }
  let cursor;
  if (query.cursor !== undefined) {
    if (query.cursor.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(query.cursor)) invalid();
    try { cursor = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')); }
    catch { invalid(); }
    if (!cursor || cursor.v !== 1 || JSON.stringify(cursor.filters) !== JSON.stringify(filters)) invalid();
    iso(cursor.at); activityId(cursor.id); iso(cursor.from); iso(cursor.to);
    if ((query.from && query.from !== cursor.from) || (query.to && query.to !== cursor.to)) invalid();
  }
  const to = iso(query.to ?? cursor?.to ?? now.toISOString());
  const from = iso(query.from ?? cursor?.from ?? new Date(new Date(to).getTime() - 7 * DAY).toISOString());
  if (from >= to || new Date(to) - new Date(from) > ACTIVITY_RETENTION_DAYS * DAY
      || new Date(to) > now) invalid();
  if (cursor && (cursor.at < from || cursor.at > to)) invalid();
  const limit = query.limit === undefined ? 50 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) invalid();
  return { from, to, filters, limit, cursor };
}

export async function listActivity(db, query, now = new Date()) {
  const parsed = parseActivityQuery(query, now);
  const { from, to, filters, limit, cursor } = parsed;
  const clauses = ['occurred_at >= ?', 'occurred_at <= ?', 'occurred_at >= ?'];
  const values = [mysqlTime(from), mysqlTime(to), mysqlTime(new Date(now.getTime() - ACTIVITY_RETENTION_DAYS * DAY).toISOString())];
  for (const [key, value] of Object.entries(filters)) { clauses.push(`${FILTERS[key]} = ?`); values.push(value); }
  if (cursor) {
    clauses.push('(occurred_at < ? OR (occurred_at = ? AND id < ?))');
    values.push(mysqlTime(cursor.at), mysqlTime(cursor.at), cursor.id);
  }
  const [rows] = await db.query(`SELECT ${PROJECTION} FROM activity_events
    WHERE ${clauses.join(' AND ')} ORDER BY occurred_at DESC, id DESC LIMIT ?`, [...values, limit + 1]);
  const events = rows.slice(0, limit).map(present);
  const last = events.at(-1);
  return { events, window: { from, to }, retentionDays: ACTIVITY_RETENTION_DAYS,
    recordedEventTypes: EVENT_TYPES,
    nextCursor: rows.length > limit && last ? Buffer.from(JSON.stringify({ v: 1, from, to, filters,
      at: last.occurredAt, id: last.id })).toString('base64url') : null };
}

export async function getActivity(db, id) {
  const [rows] = await db.query(`SELECT ${PROJECTION} FROM activity_events
    WHERE id = ? AND occurred_at >= UTC_TIMESTAMP(3) - INTERVAL 90 DAY`, [activityId(id)]);
  return rows[0] ? present(rows[0]) : null;
}

export async function pruneActivity(db, { maxBatches = 100 } = {}) {
  if (!Number.isInteger(maxBatches) || maxBatches < 1 || maxBatches > 100) invalid();
  let deleted = 0;
  for (let batch = 0; batch < maxBatches; batch++) {
    const [result] = await db.query(`DELETE FROM activity_events
      WHERE occurred_at < UTC_TIMESTAMP(3) - INTERVAL 90 DAY ORDER BY occurred_at, id LIMIT 1000`);
    deleted += result.affectedRows;
    if (result.affectedRows < 1000) return { deleted, batchLimitReached: false };
  }
  return { deleted, batchLimitReached: true };
}
