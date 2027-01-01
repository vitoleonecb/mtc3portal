import { bestEffortActivityRecord } from './services/activityRecorder.js';
import { verifyAccountEmail } from './services/accountActivityService.js';
import { recordActivity } from './services/activityService.js';
import { activityTransaction } from './services/activityTransaction.js';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import rateLimit from 'express-rate-limit';
import {authenticateTokenAdmin, authenticateToken, connection} from './app.js';
import notificationQueue from './queues/notificationQueue.js';
import { enqueueEmailConfirmation, resendEmailConfirmationForUser } from './services/emailConfirmation.js';
import { verifyGuestWorkshopToken } from './services/guestWorkshopLinks.js';

const SALT_ROUNDS = 10;

const confirmationResendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many confirmation requests. Please try again later.' },
});

export const usersRouter = express.Router();

///
///
/// ADMIN AUTOMATION LEVEL
///
///

usersRouter.get('/list', authenticateTokenAdmin, async(req, res, next) => {
    console.log("Decoded token:", req.user);
    try {
        const [results] = await connection.query('SELECT * FROM users');
        res.status(200).send(results);
    } catch(error) {
        console.error(`[error] GET /users/list:`, error.message);
        res.status(500).send(`Internal Server Error: ${error}`);
    }
});


///
///
/// GENERAL ACCESS
///
///

usersRouter.get('/:id/isadmin', authenticateToken, async (req, res, next) => {
		const { id } = req.params;
		try {
			const [rows] = await connection.query('SELECT COUNT(*) AS admin_count FROM users WHERE user_type = "admin" AND user_id = ?',[id]);
			console.log(rows);
			res.status(200).json(rows[0].admin_count);
		} catch (error) {
			console.error(`[error] GET /users/${req.params.id}/isadmin:`, error.message);
			res.status(500).send(`Internal Server Error: ${error}`);
		}
	}
	
);

usersRouter.get('', authenticateToken, async (req, res, next) => {
    try{
        const [results] = await connection.query('SELECT * FROM users'); 
        res.status(200).json(results);
    } catch (error) {
        console.error(`[error] GET /users:`, error.message);
        res.status(500).send(`Internal Server Error: ${error}`)
    }    
    });

usersRouter.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;
    
        if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
            await bestEffortActivityRecord({ eventType: 'auth.login_failed', actorKind: 'anonymous', requestId: req.requestId, metadata: { reason: 'invalid_request' } });
            return res.status(400).json({ message: "Email/username and password are required." });
        }
    
        // 1️⃣ Look up the user by email OR username
        const [[user]] = await connection.query(
        "SELECT user_id, email, username, first_name, last_name, user_password, user_type, avatar_config FROM users WHERE email = ? OR username = ? LIMIT 1",
        [email, email]
        );
    
        if (!user) {
            await bestEffortActivityRecord({ eventType: 'auth.login_failed', actorKind: 'anonymous', requestId: req.requestId, metadata: { reason: 'invalid_credentials' } });
            return res.status(401).json({ message: "Invalid email/username or password." });
        }
    
        // 2️⃣ Compare passwords using bcrypt
        const passwordMatch = await bcrypt.compare(password, user.user_password);
        if (!passwordMatch) {
            await bestEffortActivityRecord({ eventType: 'auth.login_failed', actorKind: 'anonymous', userId: user.user_id, requestId: req.requestId, metadata: { reason: 'invalid_credentials' } });
            return res.status(401).json({ message: "Invalid email/username or password." });
        }
    
        // 3️⃣ Define role flag
        const isAdmin = user.user_type === "admin";

        // 4️⃣ Normalize avatar_config from DB (string → JSON object)
        let avatarConfig = null;
        if (user.avatar_config) {
            try {
                avatarConfig = typeof user.avatar_config === 'string'
                    ? JSON.parse(user.avatar_config)
                    : user.avatar_config;
            } catch (err) {
                console.error('Invalid avatar_config on login:', err);
                avatarConfig = null;
            }
        }
    
        // 5️⃣ Create JWT payload (include avatar_config so frontend header can match registration)
        const payload = {
            user_id: user.user_id,
            email: user.email,
            username: user.username,
            first_name: user.first_name,
            last_name: user.last_name,
            user_type: user.user_type,
            is_admin: isAdmin,
            avatar_config: avatarConfig,
        };
    
        // 6️⃣ Sign the token
        const accessToken = jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, {
            expiresIn: "1h"
        });
    
        await bestEffortActivityRecord({ eventType: 'auth.login_succeeded', actorKind: isAdmin ? 'admin' : user.user_type === 'guest' ? 'guest' : 'user', actorUserId: user.user_id, userId: user.user_id, requestId: req.requestId, metadata: { method: 'password' } });

        // 7️⃣ Send response (including avatar_config for convenience)
        res.status(200).json({
            message: "Login successful",
            accessToken,
            user: {
                user_id: user.user_id,
                email: user.email,
                username: user.username,
                first_name: user.first_name,
                last_name: user.last_name,
                user_type: user.user_type,
                is_admin: isAdmin,
                avatar_config: avatarConfig,
            }
        });
    } catch (error) {
        await bestEffortActivityRecord({ eventType: 'auth.login_failed', actorKind: 'anonymous', requestId: req.requestId, metadata: { reason: 'internal_error' } });
        console.error('[auth] login error', { requestId: req.requestId });
        res.status(500).json({ message: 'Unable to log in', requestId: req.requestId });
    }
    });

// ── Confirm email via token (must be before /:id catch-all) ────
usersRouter.get('/confirm-email', async (req, res) => {
    let decoded;
    try {
        if (typeof req.query.token !== 'string') return res.status(400).json({ error: 'Token required' });
        decoded = jwt.verify(req.query.token, process.env.ACCESS_TOKEN_SECRET);
        if (decoded.type !== 'email_confirm' || !Number.isSafeInteger(Number(decoded.user_id)) || Number(decoded.user_id) <= 0) {
            return res.status(400).json({ error: 'Invalid token type' });
        }
    } catch { return res.status(400).json({ error: 'Invalid or expired token' }); }
    try {
        const result = await verifyAccountEmail(connection, { userId: decoded.user_id, requestId: req.requestId });
        if (!result.found) return res.status(404).json({ error: 'Account not found' });
        return res.status(200).json({ ok: true, message: 'Email confirmed' });
    } catch {
        console.error('[auth] email verification failed', { requestId: req.requestId });
        return res.status(500).json({ error: 'Unable to confirm email', requestId: req.requestId });
    }
});

usersRouter.get('/:id', authenticateToken, async(req, res, next) => {
    try {
        const id = req.params.id;
        const [results] = await connection.query('SELECT * FROM users WHERE user_id = ?', [id])
        console.log(`User With Id: ${id} Found`)
        res.status(200).send(results)
    } catch(error) {
        console.error(`[error] GET /users/${req.params.id}:`, error.message);
        res.status(500).send(`Internal Server Error: ${error}`);
    }
});

usersRouter.put('/:id/update/email', authenticateToken, async (req, res, next) => {
    try {
        const {newEmail} = req.body;
        const [results] = await connection.query('UPDATE users SET email = ? WHERE user_id = ?', [newEmail, req.params.id]);
        res.status(203).send(results);
    } catch (error) {
        console.error(`[error] PUT /users/${req.params.id}/update/email:`, error.message);
        res.status(500).send(`Internal Server Error: ${error}`);
    }
});

usersRouter.post('', authenticateToken, async (req, res, next) => {
    try {
        const {userName, email, firstName, lastName, userPassword, userPhone} = req.body;
        const [rows] = await connection.query('CALL email_check( ?, ?, ?, ?, ?, ?, @message); SELECT @message as message;', [userName, email, firstName, lastName, userPassword, userPhone]);
        res.status(201).json(rows[1]);
    }
    catch(error) {
        console.error(`[error] POST /users:`, error.message);
        res.status(500).send(`Internal Server Error: ${error}`);
    }
});

// Check if email already exists
usersRouter.get('/email/:email/exists', async (req, res) => {
    try {
        const { email } = req.params;
        const [rows] = await connection.query('SELECT 1 FROM users WHERE email = ? LIMIT 1', [email]);
        res.status(200).json({ exists: rows.length > 0 });
    } catch (error) {
        res.status(500).json({ message: `Internal Server Error: ${error}` });
    }
});

// Check if username already exists (for registration validation)
usersRouter.get('/username/:username/exists', async (req, res) => {
    try {
        const { username } = req.params;
        const [rows] = await connection.query('SELECT 1 FROM users WHERE username = ? LIMIT 1', [username]);
        res.status(200).json({ exists: rows.length > 0 });
    } catch (error) {
        res.status(500).json({ message: `Internal Server Error: ${error}` });
    }
});

usersRouter.post('/registration', async (req, res, next) => {
    try {
        const {username, email, first_name, last_name, user_password, user_phone, avatar_config, notification_settings, guestToken} = req.body;
        const guestIdentity = guestToken
            ? verifyGuestWorkshopToken(guestToken, process.env.ACCESS_TOKEN_SECRET)
            : null;
        if (guestToken && (!guestIdentity || guestIdentity.email !== String(email || '').toLowerCase())) {
            return res.status(403).json({ message: 'This guest account link is invalid or expired.' });
        }

        // Check for existing username (always reject if taken by another user)
        const [userNameRows] = await connection.query('SELECT * FROM users WHERE username = ?', [username]);
        const [emailRows] = await connection.query('SELECT user_id, user_type FROM users WHERE email = ?', [email]);

        // --- Guest account upgrade path ---
        // If the email belongs to an existing guest account, upgrade it
        // instead of rejecting as a duplicate.
        if (emailRows.length > 0 && emailRows[0].user_type === 'guest') {
            if (!guestIdentity || guestIdentity.userId !== Number(emailRows[0].user_id)) {
                return res.status(403).json({ message: 'Use the account link sent to your email to continue registration.' });
            }
            if (guestIdentity.emailOwnershipProof !== true) {
                return res.status(403).json({ message: 'Request a fresh account link by email to finish creating your account.' });
            }
            // Make sure the chosen username isn't already taken by someone else
            if (userNameRows.length > 0 && userNameRows[0].user_id !== emailRows[0].user_id) {
                return res.status(400).send('username already exists');
            }

            const guestUserId = emailRows[0].user_id;
            const hashedPassword = await bcrypt.hash(user_password, SALT_ROUNDS);

            const upgradeResult = await activityTransaction(connection, async db => {
                const [[prior]] = await db.query('SELECT email_verified FROM users WHERE user_id = ? FOR UPDATE', [guestUserId]);
                const [result] = await db.query(
                    `UPDATE users SET username = ?, first_name = ?, last_name = ?,
                     user_password = ?, user_type = 'user', email_verified = TRUE,
                     user_phone = ?, avatar_config = ?, notification_settings = ?
                     WHERE user_id = ? AND user_type = 'guest' AND email = ?`,
                    [
                        username,
                        first_name,
                        last_name,
                        hashedPassword,
                        user_phone,
                        avatar_config ? JSON.stringify(avatar_config) : null,
                        notification_settings ? JSON.stringify(notification_settings) : null,
                        guestUserId,
                        guestIdentity.email,
                    ]
                );

                if (result.affectedRows === 1) await recordActivity(db, {
                    eventType: 'guest.upgraded', actorKind: 'guest', actorUserId: guestUserId,
                    userId: guestUserId, workshopId: guestIdentity.workshopId, requestId: req.requestId, metadata: {},
                });
                if (result.affectedRows === 1 && !prior?.email_verified) await recordActivity(db, {
                    eventType: 'account.email_verified', actorKind: 'guest', actorUserId: guestUserId,
                    userId: guestUserId, requestId: req.requestId, metadata: { method: 'guest_proof' },
                });
                return result;
            });

            // The email-delivered guest link proves ownership of this unchanged
            // address. The atomic guest transition consumes registration authority
            // for every old guest link without allowing a concurrent overwrite.
            if (upgradeResult.affectedRows !== 1) {
                return res.status(409).json({ message: 'This guest account has already been created. Please log in.' });
            }

            console.log(`[user] registration: path=guest_upgrade, userId=${guestUserId}`);
            return res.status(201).send({ insertId: guestUserId, affectedRows: 1, emailVerified: true });
        }

        // --- Standard registration (no guest to upgrade) ---
        if (userNameRows.length > 0 || emailRows.length > 0) {
            return res.status(400).send('username or email already exists');
        }
        
        // Hash the password before storing
        const hashedPassword = await bcrypt.hash(user_password, SALT_ROUNDS);
        
        const response = await activityTransaction(connection, async db => {
            const [result] = await db.query(
                'INSERT INTO users (username, email, first_name, last_name, user_password, user_type, user_phone, avatar_config, notification_settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    username,
                    email,
                    first_name,
                    last_name,
                    hashedPassword,
                    'user',
                    user_phone,
                    avatar_config ? JSON.stringify(avatar_config) : null,
                    notification_settings ? JSON.stringify(notification_settings) : null,
                ]
            );

            await recordActivity(db, { eventType: 'account.created', actorKind: 'user', actorUserId: result.insertId,
                userId: result.insertId, requestId: req.requestId, metadata: {} });
            return result;
        });

        // Enqueue email confirmation notification
        try {
            const newUserId = response.insertId;
            await enqueueEmailConfirmation({ notificationQueue, userId: newUserId, email, secret: process.env.ACCESS_TOKEN_SECRET });
            console.log(`[queue] enqueued: queue=notification, jobName=confirmEmail, userId=${newUserId}`);
        } catch (notifErr) {
            console.error('Failed to enqueue confirmEmail:', notifErr.message);
        }

        console.log(`[user] registration: path=new, userId=${response.insertId}`);
        res.status(201).send(response);
    } catch (error) {
        console.error('[registration] failed', { requestId: req.requestId });
        res.status(500).json({ error: 'Unable to create account', requestId: req.requestId });
    }
});

// ── Resend email confirmation
usersRouter.post('/resend-confirm-email', confirmationResendLimiter, async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'Email is required' });

        const [[user]] = await connection.query(
            'SELECT user_id, email_verified FROM users WHERE email = ? LIMIT 1',
            [email]
        );

        // Always return success to avoid leaking whether the email exists
        if (!user || user.email_verified) {
            return res.status(200).json({ ok: true });
        }

        await enqueueEmailConfirmation({ notificationQueue, userId: user.user_id, email, secret: process.env.ACCESS_TOKEN_SECRET });
        console.log(`[queue] enqueued: queue=notification, jobName=confirmEmail, userId=${user.user_id} (resend)`);

        return res.status(200).json({ ok: true });
    } catch (error) {
        console.error('resend-confirm-email error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

usersRouter.post('/resend-my-confirm-email', authenticateToken, confirmationResendLimiter, async (req, res) => {
    try {
        const result = await resendEmailConfirmationForUser({
            connection,
            notificationQueue,
            userId: req.user.user_id,
            secret: process.env.ACCESS_TOKEN_SECRET,
        });
        if (!result.allowed) {
            return res.status(403).json({ error: 'Create an account before verifying your email.' });
        }
        if (result.alreadyVerified) {
            return res.status(200).json({ ok: true, alreadyVerified: true });
        }

        console.log(`[queue] enqueued: queue=notification, jobName=confirmEmail, userId=${req.user.user_id} (authenticated resend)`);
        return res.status(200).json({ ok: true, sent: true });
    } catch (error) {
        console.error('resend-my-confirm-email error:', error);
        return res.status(500).json({ error: 'Could not send a confirmation link.' });
    }
});

// ── Forgot password ────────────────────────────────────────────
usersRouter.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'Email is required' });

        const [[user]] = await connection.query(
            'SELECT user_id, first_name FROM users WHERE email = ? LIMIT 1',
            [email]
        );

        // Always return success to avoid leaking whether the email exists
        if (!user) {
            console.log(`[auth] forgot-password: email=${email}, userFound=false`);
            return res.status(200).json({ ok: true });
        }

        const resetToken = jwt.sign(
            { user_id: user.user_id, type: 'password_reset' },
            process.env.ACCESS_TOKEN_SECRET,
            { expiresIn: '1h' }
        );

        await notificationQueue.add('resetPassword', {
            userId: user.user_id,
            email,
            resetToken,
        });
        console.log(`[auth] forgot-password: userId=${user.user_id}, email=${email}, resetEmailQueued=true`);

        return res.status(200).json({ ok: true });
    } catch (error) {
        console.error('forgot-password error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

// ── Reset password ─────────────────────────────────────────────
usersRouter.post('/reset-password', async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) {
            return res.status(400).json({ error: 'Token and new password are required' });
        }

        const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
        if (decoded.type !== 'password_reset') {
            console.warn(`[auth] reset-password rejected: reason=invalid_token_type, userId=${decoded.user_id}`);
            return res.status(400).json({ error: 'Invalid token type' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
        await connection.execute(
            'UPDATE users SET user_password = ? WHERE user_id = ?',
            [hashedPassword, decoded.user_id]
        );

        // Build an access token so the frontend can auto-login after reset
        const [[user]] = await connection.query(
            'SELECT user_id, email, username, first_name, last_name, user_type, avatar_config FROM users WHERE user_id = ? LIMIT 1',
            [decoded.user_id]
        );

        let accessToken = null;
        if (user) {
            let avatarConfig = null;
            if (user.avatar_config) {
                try {
                    avatarConfig = typeof user.avatar_config === 'string'
                        ? JSON.parse(user.avatar_config)
                        : user.avatar_config;
                } catch (err) {
                    avatarConfig = null;
                }
            }

            const payload = {
                user_id: user.user_id,
                email: user.email,
                username: user.username,
                first_name: user.first_name,
                last_name: user.last_name,
                user_type: user.user_type,
                is_admin: user.user_type === 'admin',
                avatar_config: avatarConfig,
            };

            accessToken = jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, {
                expiresIn: '1h',
            });
            await bestEffortActivityRecord({ eventType: 'auth.login_succeeded', actorKind: user.user_type === 'admin' ? 'admin' : 'user', actorUserId: user.user_id, userId: user.user_id, requestId: req.requestId, metadata: { method: 'password_reset' } });
        }

        console.log(`[auth] reset-password: userId=${decoded.user_id}, passwordUpdated=true, tokenIssued=${!!accessToken}`);
        return res.status(200).json({ ok: true, message: 'Password updated', accessToken });
    } catch (error) {
        console.warn(`[auth] reset-password rejected: error=${error.message}`);
        return res.status(400).json({ error: `Invalid or expired token: ${error.message}` });
    }
});

// ── GET notification settings ──────────────────────────────────
usersRouter.get('/:id/notification-settings', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const [[row]] = await connection.query(
            'SELECT notification_settings FROM users WHERE user_id = ?',
            [id]
        );
        if (!row) return res.status(404).json({ error: 'User not found' });

        let settings = row.notification_settings;
        if (typeof settings === 'string') {
            try { settings = JSON.parse(settings); } catch { settings = {}; }
        }
        return res.status(200).json(settings);
    } catch (error) {
        return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
    }
});

// ── PUT notification settings ──────────────────────────────────
usersRouter.put('/:id/notification-settings', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const settings = req.body;

        // Validate channel
        const validChannels = ['none', 'email', 'sms', 'both'];
        if (!validChannels.includes(settings.channel)) {
            return res.status(400).json({ error: 'Invalid channel value' });
        }

        // Validate sub-options are booleans
        const boolKeys = ['module_open', 'last_day_reminder', 'materials_ready', 'workshop_rsvp', 'showcase_announcements', 'showcase_ticket'];
        for (const key of boolKeys) {
            if (key in settings && typeof settings[key] !== 'boolean') {
                return res.status(400).json({ error: `${key} must be a boolean` });
            }
        }

        await connection.execute(
            'UPDATE users SET notification_settings = ? WHERE user_id = ?',
            [JSON.stringify(settings), id]
        );

        return res.status(200).json({ ok: true });
    } catch (error) {
        return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
    }
})
