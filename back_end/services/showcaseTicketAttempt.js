import { randomUUID } from 'crypto';
import { SHOWCASE_TICKET_AMOUNT } from './showcaseTicketPayment.js';

export class TicketPurchaseConflict extends Error {
    constructor(message) {
        super(message);
        this.name = 'TicketPurchaseConflict';
    }
}

// A MySQL named lock covers concurrent requests on separate API processes.
// The persisted key also makes a retry after a Stripe timeout reuse its intent.
export async function getOrCreateTicketPayment({ pool, stripe, showcaseId, userId, email, getCustomerId }) {
    const db = await pool.getConnection();
    const lockName = `showcase-ticket:${showcaseId}:${userId}`;
    let locked = false;
    try {
        const [[lockResult]] = await db.query('SELECT GET_LOCK(?, 15) AS acquired', [lockName]);
        if (lockResult.acquired !== 1) throw new Error('Ticket purchase lock timed out');
        locked = true;

        const [[ticket]] = await db.query(
            'SELECT ticket_id FROM showcase_tickets WHERE showcase_id = ? AND user_id = ?',
            [showcaseId, userId]
        );
        if (ticket) throw new TicketPurchaseConflict('A ticket record already exists for this showcase. Contact the team before purchasing again.');

        const [[attempt]] = await db.query(
            `SELECT stripe_payment_intent_id, stripe_idempotency_key
             FROM showcase_ticket_payment_attempts WHERE showcase_id = ? AND user_id = ?`,
            [showcaseId, userId]
        );
        if (attempt?.stripe_payment_intent_id) {
            const intent = await stripe.paymentIntents.retrieve(attempt.stripe_payment_intent_id);
            if (intent.status === 'succeeded' || intent.status === 'processing') {
                throw new TicketPurchaseConflict('This payment is already being completed. Please check your ticket before trying again.');
            }
            if (intent.status !== 'canceled') return intent;
        }

        const idempotencyKey = attempt && !attempt.stripe_payment_intent_id
            ? attempt.stripe_idempotency_key : randomUUID();
        await db.query(
            `INSERT INTO showcase_ticket_payment_attempts
                (showcase_id, user_id, stripe_idempotency_key, stripe_payment_intent_id)
             VALUES (?, ?, ?, NULL)
             ON DUPLICATE KEY UPDATE stripe_idempotency_key = VALUES(stripe_idempotency_key),
                                     stripe_payment_intent_id = NULL`,
            [showcaseId, userId, idempotencyKey]
        );

        const customerId = await getCustomerId();
        const params = {
            amount: SHOWCASE_TICKET_AMOUNT,
            currency: 'usd',
            customer: customerId,
            metadata: {
                type: 'showcase_ticket',
                showcase_id: String(showcaseId),
                user_id: String(userId),
            },
        };
        if (email) {
            params.receipt_email = email;
            params.metadata.email = email;
        }
        const intent = await stripe.paymentIntents.create(params, { idempotencyKey });
        await db.query(
            `UPDATE showcase_ticket_payment_attempts SET stripe_payment_intent_id = ?
             WHERE showcase_id = ? AND user_id = ?`,
            [intent.id, showcaseId, userId]
        );
        return intent;
    } finally {
        if (locked) {
            try { await db.query('SELECT RELEASE_LOCK(?)', [lockName]); }
            finally { db.release(); }
        } else {
            db.release();
        }
    }
}
