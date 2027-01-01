import { createPaidTicket } from './services/ticketActivityService.js';
import { bestEffortActivityRecord } from './services/activityRecorder.js';
import express from 'express';
import Stripe from 'stripe';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { authenticateToken, connection } from './app.js';
import notificationQueue from './queues/notificationQueue.js';
import { isValidShowcaseTicketPayment } from './services/showcaseTicketPayment.js';
import { getOrCreateTicketPayment, TicketPurchaseConflict } from './services/showcaseTicketAttempt.js';

let _stripe;
function getStripe() {
    if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    return _stripe;
}

export const stripeRouter = express.Router();
const SALT_ROUNDS = 10;

async function recordPaymentRejection(req, source, reason, userId, showcaseId = req.params.showcaseId) {
    const id = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
    await bestEffortActivityRecord({ eventType: 'payment.confirmation_rejected',
        actorKind: req.user ? (req.user.is_admin ? 'admin' : 'user') : source === 'webhook' ? 'system' : 'anonymous',
        actorUserId: req.user?.user_id, userId: id(userId), showcaseId: id(showcaseId),
        requestId: req.requestId, metadata: { source, reason } });
}
async function notifyCreatedTicket(result, showcaseId, userId) {
    if (!result.created) return;
    try { await notificationQueue.add('showcaseTicket', { showcaseId: Number(showcaseId), userId: Number(userId), ticketId: result.ticket.ticket_id }); }
    catch { console.error('[ticket] notice enqueue failed'); }
}


// ────────────────────────────────────────────────────────────
// Helper: get-or-create a Stripe Customer for the current user
// ────────────────────────────────────────────────────────────
async function getOrCreateStripeCustomer(userId, email) {
    const [[user]] = await connection.query(
        'SELECT stripe_customer_id FROM users WHERE user_id = ?',
        [userId]
    );

    if (user?.stripe_customer_id) {
        return user.stripe_customer_id;
    }

    const customer = await getStripe().customers.create({ email, metadata: { user_id: String(userId) } });

    await connection.execute(
        'UPDATE users SET stripe_customer_id = ? WHERE user_id = ?',
        [customer.id, userId]
    );

    return customer.id;
}

function normalizeEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function getOrCreateGuestUserByEmail(email) {
    const normalizedEmail = normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
        return { error: 'Please enter a valid email address.', status: 400 };
    }

    const [existingRows] = await connection.query(
        'SELECT user_id, user_type FROM users WHERE email = ? LIMIT 1',
        [normalizedEmail]
    );

    if (existingRows.length) {
        const existing = existingRows[0];
        if (existing.user_type !== 'guest') {
            return {
                error: 'An account with this email already exists. Please log in to buy this ticket.',
                status: 409,
                existingUser: true,
            };
        }
        return { userId: existing.user_id, email: normalizedEmail };
    }

    const emailPrefix = normalizedEmail.split('@')[0] || 'Guest';
    const guestUsername = `guest_${randomUUID().slice(0, 8)}`;
    const tempPassword = await bcrypt.hash(randomUUID(), SALT_ROUNDS);

    try {
        const [insertResult] = await connection.query(
            `INSERT INTO users (username, email, first_name, last_name, user_password, user_type, user_phone)
             VALUES (?, ?, ?, ?, ?, 'guest', '0000000000')`,
            [guestUsername, normalizedEmail, emailPrefix, '', tempPassword]
        );
        return { userId: insertResult.insertId, email: normalizedEmail };
    } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY') throw error;
        const [[existing]] = await connection.query(
            'SELECT user_id, user_type FROM users WHERE email = ? LIMIT 1', [normalizedEmail]
        );
        if (!existing) throw error;
        if (existing.user_type !== 'guest') {
            return {
                error: 'An account with this email already exists. Please log in to buy this ticket.',
                status: 409, existingUser: true,
            };
        }
        return { userId: existing.user_id, email: normalizedEmail };
    }
}

async function getTicketableShowcase(showcaseId) {
    const [[showcase]] = await connection.query(
        `SELECT showcase_id, showcase_date,
                (showcase_date > UTC_TIMESTAMP()) AS ticket_sales_open
         FROM showcases
         WHERE showcase_id = ?`,
        [showcaseId]
    );

    if (!showcase) {
        return { error: 'Showcase not found', status: 404 };
    }
    if (!showcase.ticket_sales_open) {
        return { error: 'Ticket sales have ended for this showcase.', status: 410 };
    }
    return { showcase };
}

async function getVerifiedTicketPayment(paymentIntentId, showcaseId, userId) {
    if (typeof paymentIntentId !== 'string' || !/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) {
        return { error: 'A valid payment reference is required.', status: 400, reason: 'invalid_reference' };
    }
    let intent;
    try {
        intent = await getStripe().paymentIntents.retrieve(paymentIntentId);
    } catch (error) {
        console.warn('[ticket] payment lookup failed');
        return { error: 'Payment could not be verified.', status: 422, reason: 'lookup_failed' };
    }
    if (!isValidShowcaseTicketPayment(intent, showcaseId, userId)) {
        return { error: 'Payment is not complete for this ticket.', status: 422, reason: 'payment_mismatch' };
    }
    return { intent };
}

// ────────────────────────────────────────────────────────────
// POST /api/stripe/create-subscription
// Step 1: Creates a SetupIntent so the frontend can collect
// payment details via Stripe Elements.  The actual subscription
// is created in /activate-subscription after the user's card is
// saved.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/create-subscription', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;
        const email = req.user.email;

        // Prevent double-subscribing
        const [[existing]] = await connection.query(
            'SELECT subscription_id, status FROM user_subscriptions WHERE user_id = ? AND status = "active"',
            [userId]
        );
        if (existing) {
            return res.status(400).json({ error: 'You already have an active subscription.' });
        }

        const customerId = await getOrCreateStripeCustomer(userId, email);

        // Create a SetupIntent to collect the payment method
        const setupIntent = await getStripe().setupIntents.create({
            customer: customerId,
            payment_method_types: ['card'],
            metadata: { user_id: String(userId) },
        });

        return res.status(200).json({
            clientSecret: setupIntent.client_secret,
            type: 'setup',
        });
    } catch (error) {
        console.error('create-subscription error:', error);
        return res.status(500).json({ error: 'Failed to start subscription setup' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/activate-subscription
// Step 2: Called by the frontend after the SetupIntent succeeds.
// Creates the actual subscription using the customer's saved
// payment method, which charges immediately.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/activate-subscription', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;
        const email = req.user.email;

        // Prevent double-subscribing
        const [[existing]] = await connection.query(
            'SELECT subscription_id, status FROM user_subscriptions WHERE user_id = ? AND status = "active"',
            [userId]
        );
        if (existing) {
            return res.status(400).json({ error: 'You already have an active subscription.' });
        }

        const customerId = await getOrCreateStripeCustomer(userId, email);

        // Retrieve the customer's most recent payment method
        const paymentMethods = await getStripe().paymentMethods.list({
            customer: customerId,
            type: 'card',
            limit: 1,
        });

        if (paymentMethods.data.length === 0) {
            return res.status(400).json({ error: 'No payment method found. Please try again.' });
        }

        const paymentMethodId = paymentMethods.data[0].id;

        // Set the default payment method on the customer
        await getStripe().customers.update(customerId, {
            invoice_settings: { default_payment_method: paymentMethodId },
        });

        // Create the subscription — charges immediately using the saved card
        const subscription = await getStripe().subscriptions.create({
            customer: customerId,
            items: [{ price: process.env.STRIPE_MEMBERSHIP_PRICE_ID }],
        });

        // Upsert local record
        await connection.query(
            `INSERT INTO user_subscriptions
                (user_id, stripe_customer_id, stripe_subscription_id, status)
             VALUES (?, ?, ?, 'active')
             ON DUPLICATE KEY UPDATE
                stripe_customer_id = VALUES(stripe_customer_id),
                stripe_subscription_id = VALUES(stripe_subscription_id),
                status = 'active'`,
            [userId, customerId, subscription.id]
        );

        return res.status(200).json({ ok: true, subscriptionId: subscription.id });
    } catch (error) {
        console.error('activate-subscription error:', error);
        return res.status(500).json({ error: 'Failed to activate subscription' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/buy-ticket/:showcaseId
// Creates a PaymentIntent ($30) for a one-off showcase ticket.
// The actual ticket row is created by the webhook when payment
// succeeds.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/buy-ticket/:showcaseId', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;
        const email = req.user.email;
        const { showcaseId } = req.params;

        const showcaseResult = await getTicketableShowcase(showcaseId);
        if (showcaseResult.error) {
            return res.status(showcaseResult.status).json({ error: showcaseResult.error });
        }

        const paymentIntent = await getOrCreateTicketPayment({
            pool: connection, stripe: getStripe(), showcaseId, userId,
            getCustomerId: () => getOrCreateStripeCustomer(userId, email),
        });

        return res.status(200).json({
            clientSecret: paymentIntent.client_secret,
        });
    } catch (error) {
        if (error instanceof TicketPurchaseConflict) return res.status(409).json({ error: error.message });
        console.error('buy-ticket error:', error);
        return res.status(500).json({ error: 'Failed to create payment' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/public/buy-ticket/:showcaseId
// Public guest ticket purchase. Requires email before creating
// the PaymentIntent; creates/reuses a guest user for ticket ownership.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/public/buy-ticket/:showcaseId', async (req, res) => {
    try {
        const { showcaseId } = req.params;
        const { email } = req.body;

        const showcaseResult = await getTicketableShowcase(showcaseId);
        if (showcaseResult.error) {
            return res.status(showcaseResult.status).json({ error: showcaseResult.error });
        }

        const guest = await getOrCreateGuestUserByEmail(email);
        if (guest.error) {
            return res.status(guest.status).json({
                error: guest.error,
                status: guest.existingUser ? 'existing_user' : undefined,
            });
        }

        const paymentIntent = await getOrCreateTicketPayment({
            pool: connection, stripe: getStripe(), showcaseId, userId: guest.userId,
            email: guest.email,
            getCustomerId: () => getOrCreateStripeCustomer(guest.userId, guest.email),
        });

        return res.status(200).json({
            clientSecret: paymentIntent.client_secret,
            userId: guest.userId,
            email: guest.email,
        });
    } catch (error) {
        if (error instanceof TicketPurchaseConflict) return res.status(409).json({ error: error.message });
        console.error('public buy-ticket error:', error);
        return res.status(500).json({ error: 'Failed to create payment' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/confirm-ticket/:showcaseId
// Called by the frontend after the PaymentIntent succeeds on
// the client side.  Creates the ticket row immediately so the
// user doesn't have to wait for the async webhook.
// Idempotent — the webhook's INSERT IGNORE will be a no-op.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/confirm-ticket/:showcaseId', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;
        const { showcaseId } = req.params;
        const { paymentIntentId } = req.body;

        const payment = await getVerifiedTicketPayment(paymentIntentId, showcaseId, userId);
        if (payment.error) {
            await recordPaymentRejection(req, 'api', payment.reason, userId);
            return res.status(payment.status).json({ error: payment.error });
        }

        const result = await createPaidTicket(connection, { showcaseId, userId, intent: payment.intent,
            actorKind: req.user.is_admin ? 'admin' : 'user', actorUserId: userId, source: 'api', requestId: req.requestId });
        if (result.conflict) {
            await recordPaymentRejection(req, 'api', 'ticket_conflict', userId);
            return res.status(409).json({ error: 'A ticket record already exists for this showcase.' });
        }
        await notifyCreatedTicket(result, showcaseId, userId);
        return res.status(result.created ? 201 : 200).json({ ticket: result.ticket });
    } catch (error) {
        console.error('confirm-ticket error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/public/confirm-ticket/:showcaseId
// Idempotent public guest ticket creation after client-side payment.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/public/confirm-ticket/:showcaseId', async (req, res) => {
    try {
        const { showcaseId } = req.params;
        const { email, paymentIntentId } = req.body;
        const normalizedEmail = normalizeEmail(email);
        if (!isValidEmail(normalizedEmail) || typeof paymentIntentId !== 'string'
            || !/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) {
            await recordPaymentRejection(req, 'public', 'invalid_reference');
            return res.status(400).json({ error: 'Valid email and payment reference are required.' });
        }
        let intent;
        try {
            intent = await getStripe().paymentIntents.retrieve(paymentIntentId);
        } catch (error) {
            console.warn('[ticket] payment lookup failed');
            await recordPaymentRejection(req, 'public', 'lookup_failed');
            return res.status(422).json({ error: 'Payment could not be verified.' });
        }
        const userId = Number(intent.metadata?.user_id);
        if (!Number.isInteger(userId) || userId <= 0
            || normalizeEmail(intent.metadata?.email) !== normalizedEmail
            || !isValidShowcaseTicketPayment(intent, showcaseId, userId)) {
            await recordPaymentRejection(req, 'public', 'payment_mismatch');
            return res.status(422).json({ error: 'Payment is not complete for this ticket.' });
        }
        const [[guest]] = await connection.query(
            'SELECT user_id AS userId, user_type FROM users WHERE user_id = ? AND email = ? LIMIT 1',
            [userId, normalizedEmail]
        );
        if (!guest) {
            await recordPaymentRejection(req, 'public', 'owner_mismatch');
            return res.status(422).json({ error: 'Payment owner could not be verified.' });
        }

        const result = await createPaidTicket(connection, { showcaseId, userId: guest.userId, intent,
            actorKind: guest.user_type === 'guest' ? 'guest' : 'user', actorUserId: guest.userId, source: 'public', requestId: req.requestId });
        if (result.conflict) {
            await recordPaymentRejection(req, 'public', 'ticket_conflict', guest.userId);
            return res.status(409).json({ error: 'A ticket record already exists for this showcase.' });
        }
        await notifyCreatedTicket(result, showcaseId, guest.userId);
        return res.status(result.created ? 201 : 200).json({ userId: guest.userId, ticket: result.ticket });
    } catch (error) {
        console.error('public confirm-ticket error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// ────────────────────────────────────────────────────────────
// GET /api/stripe/subscription-status
// Returns the current user's subscription info.
// ────────────────────────────────────────────────────────────
stripeRouter.get('/subscription-status', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [[sub]] = await connection.query(
            'SELECT plan, status, current_period_end FROM user_subscriptions WHERE user_id = ?',
            [userId]
        );

        if (!sub) {
            return res.status(200).json({ subscribed: false });
        }

        return res.status(200).json({
            subscribed: sub.status === 'active',
            plan: sub.plan,
            status: sub.status,
            currentPeriodEnd: sub.current_period_end,
        });
    } catch (error) {
        console.error('subscription-status error:', error);
        return res.status(500).json({ error: 'Failed to fetch subscription status' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/cancel-subscription
// Cancels the subscription at period end.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/cancel-subscription', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.user_id;

        const [[sub]] = await connection.query(
            'SELECT stripe_subscription_id FROM user_subscriptions WHERE user_id = ? AND status = "active"',
            [userId]
        );

        if (!sub?.stripe_subscription_id) {
            return res.status(400).json({ error: 'No active subscription found.' });
        }

        await getStripe().subscriptions.update(sub.stripe_subscription_id, {
            cancel_at_period_end: true,
        });

        return res.status(200).json({ ok: true, message: 'Subscription will cancel at period end.' });
    } catch (error) {
        console.error('cancel-subscription error:', error);
        return res.status(500).json({ error: 'Failed to cancel subscription' });
    }
});

// ────────────────────────────────────────────────────────────
// POST /api/stripe/webhook
// Stripe webhook handler.  IMPORTANT: this must receive the
// raw body (not JSON-parsed) for signature verification.
// The raw-body middleware is set up in app.js for this route.
// ────────────────────────────────────────────────────────────
stripeRouter.post('/webhook', async (req, res) => {
    const sig = req.headers['stripe-signature'];

    let event;
    try {
        event = getStripe().webhooks.constructEvent(
            req.body, // must be raw Buffer
            sig,
            process.env.STRIPE_WEBHOOK_SECRET
        );
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
        switch (event.type) {
            // ── Subscription paid (first or recurring) ─────────
            case 'invoice.paid': {
                const invoice = event.data.object;
                const stripeCustomerId = invoice.customer;
                const subscriptionId = invoice.subscription;

                if (!subscriptionId) break; // not a subscription invoice

                const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
                const periodEnd = new Date(subscription.current_period_end * 1000);

                await connection.execute(
                    `UPDATE user_subscriptions
                     SET status = 'active', current_period_end = ?
                     WHERE stripe_subscription_id = ?`,
                    [periodEnd, subscriptionId]
                );

                console.log(`[webhook] invoice.paid — subscription ${subscriptionId} now active until ${periodEnd.toISOString()}`);
                break;
            }

            // ── Subscription deleted ──────────────────────────
            case 'customer.subscription.deleted': {
                const sub = event.data.object;
                await connection.execute(
                    `UPDATE user_subscriptions SET status = 'cancelled' WHERE stripe_subscription_id = ?`,
                    [sub.id]
                );
                console.log(`[webhook] subscription.deleted — ${sub.id} cancelled`);
                break;
            }

            // ── Subscription updated (e.g. past_due) ─────────
            case 'customer.subscription.updated': {
                const sub = event.data.object;
                const statusMap = {
                    active: 'active',
                    past_due: 'past_due',
                    canceled: 'cancelled',
                    incomplete: 'incomplete',
                    incomplete_expired: 'cancelled',
                    unpaid: 'past_due',
                };
                const localStatus = statusMap[sub.status] || 'incomplete';

                await connection.execute(
                    `UPDATE user_subscriptions SET status = ? WHERE stripe_subscription_id = ?`,
                    [localStatus, sub.id]
                );
                console.log(`[webhook] subscription.updated — ${sub.id} → ${localStatus}`);
                break;
            }

            // ── One-off ticket payment succeeded ──────────────
            case 'payment_intent.succeeded': {
                const pi = event.data.object;
                if (pi.metadata?.type !== 'showcase_ticket') break;
                const showcaseId = Number(pi.metadata.showcase_id);
                const userId = Number(pi.metadata.user_id);
                if (!Number.isSafeInteger(showcaseId) || showcaseId <= 0
                    || !Number.isSafeInteger(userId) || userId <= 0
                    || !isValidShowcaseTicketPayment(pi, showcaseId, userId)) {
                    await recordPaymentRejection(req, 'webhook', 'payment_mismatch');
                    break;
                }
                const result = await createPaidTicket(connection, { showcaseId, userId, intent: pi,
                    actorKind: 'system', source: 'webhook', requestId: req.requestId });
                if (result.conflict) await recordPaymentRejection(req, 'webhook', 'ticket_conflict', userId, showcaseId);
                await notifyCreatedTicket(result, showcaseId, userId);
                break;
            }

            default:
                console.log(`[webhook] Unhandled event type: ${event.type}`);
        }
    } catch (err) {
        console.error('[webhook] processing failed', { requestId: req.requestId });
        // A paid-ticket/history rollback must be retried; never acknowledge a
        // verified payment as handled when its ticket was not committed.
        if (event.type === 'payment_intent.succeeded') return res.status(500).json({ error: 'Ticket processing failed' });
        // Preserve the existing response behavior for unrelated subscription events.
    }

    return res.status(200).json({ received: true });
});
