import { activityTransaction } from './activityTransaction.js';
import { recordActivity } from './activityService.js';
import { isValidShowcaseTicketPayment } from './showcaseTicketPayment.js';

async function ticketEvent(db, ticket, context, eventType, from, to) {
  await recordActivity(db, { eventType, actorKind: context.actorKind, actorUserId: context.actorUserId,
    userId: ticket.user_id, showcaseId: ticket.showcase_id, ticketId: ticket.ticket_id,
    requestId: context.requestId, jobId: context.jobId, metadata: { ticketType: ticket.ticket_type, from, to, source: context.source } });
}
async function lockShowcase(db, showcaseId) {
  const [[showcase]] = await db.query(`SELECT showcase_id, (showcase_date > UTC_TIMESTAMP()) AS claimsOpen
    FROM showcases WHERE showcase_id = ? FOR UPDATE`, [showcaseId]);
  return showcase;
}

export async function createPaidTicket(pool, { showcaseId, userId, intent, ...context }) {
  if (!isValidShowcaseTicketPayment(intent, showcaseId, userId)) throw new Error('Unverified ticket payment');
  return activityTransaction(pool, async db => {
    // Lock order is shared by paid, claim and batch creation paths.
    if (!await lockShowcase(db, showcaseId)) return { conflict: true };
    const [[owner]] = await db.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [userId]);
    if (!owner) return { conflict: true };
    const [[existing]] = await db.query('SELECT * FROM showcase_tickets WHERE showcase_id = ? AND user_id = ? FOR UPDATE', [showcaseId, userId]);
    if (existing) return existing.ticket_status === 'cancelled' ? { conflict: true } : { created: false, ticket: existing };
    let result;
    try {
      [result] = await db.execute(`INSERT INTO showcase_tickets
        (showcase_id, user_id, ticket_type, ticket_status, stripe_payment_intent_id, price_paid)
        VALUES (?, ?, 'one_off', 'confirmed', ?, 30.00)`, [showcaseId, userId, intent.id]);
    } catch (error) { if (error.code === 'ER_DUP_ENTRY') return { conflict: true }; throw error; }
    const ticket = { ticket_id: result.insertId, user_id: userId, showcase_id: showcaseId, ticket_type: 'one_off', ticket_status: 'confirmed' };
    await ticketEvent(db, ticket, context, 'ticket.created', 'none', 'confirmed');
    return { created: true, ticket };
  });
}

export async function changeTicketStatus(pool, { ticketId, userId, action, ...context }) {
  const next = { confirm: 'confirmed', unconfirm: 'unconfirmed', cancel: 'cancelled' }[action];
  if (!next) throw new Error('Invalid ticket action');
  return activityTransaction(pool, async db => {
    const [[ticket]] = await db.query('SELECT * FROM showcase_tickets WHERE ticket_id = ? AND user_id = ? FOR UPDATE', [ticketId, userId]);
    if (!ticket) return { changed: false };
    const before = ticket.ticket_status;
    const allowed = action === 'cancel' ? before !== 'cancelled' : action === 'confirm' ? before === 'unconfirmed' : before === 'confirmed';
    if (!allowed) return { changed: false };
    await db.execute('UPDATE showcase_tickets SET ticket_status = ? WHERE ticket_id = ?', [next, ticketId]);
    await ticketEvent(db, ticket, context, `ticket.${next}`, before, next);
    return { changed: true };
  });
}

export async function claimMembershipTicket(pool, { showcaseId, userId, ...context }) {
  return activityTransaction(pool, async db => {
    const showcase = await lockShowcase(db, showcaseId);
    if (!showcase) return { error: 'Showcase not found', status: 404 };
    if (!showcase.claimsOpen) return { error: 'Ticket claims have ended for this showcase.', status: 410 };
    await db.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [userId]);
    const [[sub]] = await db.query(`SELECT subscription_id FROM user_subscriptions WHERE user_id = ? AND status = 'active' LIMIT 1`, [userId]);
    if (!sub) return { error: 'Active membership required', status: 403 };
    const [[existing]] = await db.query('SELECT * FROM showcase_tickets WHERE showcase_id = ? AND user_id = ? FOR UPDATE', [showcaseId, userId]);
    if (existing?.ticket_status === 'confirmed') return { created: false, ticket: existing };
    let ticket = existing;
    if (existing) await db.execute("UPDATE showcase_tickets SET ticket_status = 'confirmed' WHERE ticket_id = ?", [existing.ticket_id]);
    else {
      const [result] = await db.execute(`INSERT INTO showcase_tickets (showcase_id, user_id, ticket_type, ticket_status, price_paid)
        VALUES (?, ?, 'membership', 'confirmed', 0.00)`, [showcaseId, userId]);
      ticket = { ticket_id: result.insertId, user_id: userId, showcase_id: showcaseId, ticket_type: 'membership' };
    }
    await ticketEvent(db, ticket, context, 'ticket.claimed', existing?.ticket_status || 'none', 'confirmed');
    return { created: !existing, ticket: { ...ticket, ticket_status: 'confirmed' } };
  });
}

export async function createMembershipBatch(pool, { showcaseId, ...context }) {
  return activityTransaction(pool, async db => {
    const showcase = await lockShowcase(db, showcaseId);
    if (!showcase) return { error: 'Showcase not found', status: 404 };
    if (!showcase.claimsOpen) return { error: 'Ticket claims have ended for this showcase.', status: 410 };
    const [users] = await db.query(`SELECT DISTINCT us.user_id FROM user_subscriptions us
      WHERE us.status = 'active' AND NOT EXISTS (SELECT 1 FROM showcase_tickets st WHERE st.showcase_id = ? AND st.user_id = us.user_id)
      ORDER BY us.user_id`, [showcaseId]);
    for (const user of users) {
      const [result] = await db.execute(`INSERT INTO showcase_tickets (showcase_id, user_id, ticket_type, ticket_status, price_paid)
        VALUES (?, ?, 'membership', 'unconfirmed', 0.00)`, [showcaseId, user.user_id]);
      await ticketEvent(db, { ticket_id: result.insertId, user_id: user.user_id, showcase_id: showcaseId, ticket_type: 'membership' },
        context, 'ticket.created', 'none', 'unconfirmed');
    }
    return { userIds: users.map(user => user.user_id) };
  });
}
