import { createMembershipBatch } from '../services/ticketActivityService.js';
import { activityContext } from '../services/activityContext.js';
import { runNotificationJob, skipNotification, setNotificationResources } from '../services/notificationActivity.js';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import dayjs from 'dayjs';

import { notifyUser, notifyUsers, sendEmail } from '../services/notificationService.js';
import notificationQueue from '../queues/notificationQueue.js';

// Email templates
import { moduleOpenEmail } from '../templates/emails/moduleOpen.js';
import { lastDayToSubmitEmail } from '../templates/emails/lastDayToSubmit.js';
import { materialsReadyEmail } from '../templates/emails/materialsReady.js';
import { workshopRsvpUnconfirmedEmail } from '../templates/emails/workshopRsvpUnconfirmed.js';
import { showcaseRsvpUnconfirmedEmail } from '../templates/emails/showcaseRsvpUnconfirmed.js';
import { showcaseTicketEmail } from '../templates/emails/showcaseTicket.js';
import { newShowcaseEmail } from '../templates/emails/newShowcase.js';
import { confirmEmailTemplate } from '../templates/emails/confirmEmail.js';
import { resetPasswordEmail } from '../templates/emails/resetPassword.js';
import { guestRegistrationInviteEmail } from '../templates/emails/guestRegistrationInvite.js';
import { guestWorkshopReminderEmail } from '../templates/emails/guestWorkshopReminder.js';
import { deliverGuestReminder } from '../services/guestWorkshopReminder.js';
import { responseDeclinedEmail } from '../templates/emails/responseDeclined.js';
import { createGuestWorkshopToken, guestWorkshopContinueUrl, guestWorkshopRegistrationUrl } from '../services/guestWorkshopLinks.js';

dotenv.config({ path: '../.env' });

const APP_BASE_URL = process.env.APP_BASE_URL || 'http://127.0.0.1:5173';

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  multipleStatements: true,
  waitForConnections: true,
});

const redisConn = new IORedis({ maxRetriesPerRequest: null });

// ── Helpers ────────────────────────────────────────────────────

/**
 * Query users whose notification settings allow a specific sub-option.
 * Returns rows with user_id, email, user_phone, first_name, notification_settings.
 */
async function getEligibleUsers(subOption) {
  const [rows] = await db.query(
    `SELECT user_id, email, user_phone, first_name, notification_settings
     FROM users
     WHERE JSON_EXTRACT(notification_settings, '$.channel') != 'none'
       AND JSON_EXTRACT(notification_settings, '$.${subOption}') = true`
  );
  return rows;
}

/** Look up a single user by ID (for targeted notifications). */
async function getUserById(userId) {
  const [[user]] = await db.query(
    'SELECT user_id, email, user_phone, first_name, user_type, notification_settings FROM users WHERE user_id = ?',
    [userId]
  );
  return user;
}

// ── Register repeatable monthly showcase check on startup ──────
(async () => {
  try {
    const job = await notificationQueue.add('monthlyShowcaseCheck', {}, {
      repeat: { pattern: '0 14 1 * *' }, // 9 AM ET ≈ 14:00 UTC on the 1st
      jobId: 'monthly-showcase-check',
    });
    console.log(job ? '[notificationWorker] Registered monthlyShowcaseCheck repeatable job'
      : '[notificationWorker] Monthly showcase registration skipped: notifications disabled');
  } catch (err) {
    console.warn('[notificationWorker] Could not register repeatable job:', err.message);
  }
})();

// ── Batch-ticket + notification helper (shared by monthlyShowcaseCheck
//    and the showcase-create fallback) ──────────────────────────
async function processShowcaseBatchTickets(showcaseId) {
  const context = activityContext();
  const batch = await createMembershipBatch(db, { showcaseId, actorKind: 'system', source: 'scheduled_batch',
    requestId: context.requestId, jobId: context.jobId });
  if (batch.error || !batch.userIds.length) return;
  await notificationQueue.add('showcaseRsvpUnconfirmed', { showcaseId, userIds: batch.userIds });

}

// ── Worker ─────────────────────────────────────────────────────

const notificationWorker = new Worker(
  'notificationQueue',
  async (job) => runNotificationJob(job, async () => {
    console.log(`[notificationWorker] job: ${job.name}, id=${job.id}`);

    switch (job.name) {

      case 'responseDeclined': {
        const [[response]] = await db.query(
          `SELECT wr.user_id, wr.moderation_status,
                  wp.workshop_prompt_id AS promptId,
                  wm.workshop_module_id AS moduleId, wm.workshop_module_status AS moduleStatus,
                  wm.workshop_module_name AS moduleName,
                  w.workshop_id AS workshopId, w.workshop_name AS workshopName
           FROM workshop_responses wr
           JOIN workshop_prompts wp ON wp.workshop_prompt_id = wr.workshop_prompt_id
           JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
           JOIN workshops w ON w.workshop_id = wm.workshop_id
           WHERE wr.workshop_response_id = ?`,
          [job.data.responseId]
        );
        if (response) setNotificationResources({ userId: response.user_id, workshopId: response.workshopId, moduleId: response.moduleId });
        if (!response || response.moderation_status !== 'declined') { await skipNotification('state_changed', response?.user_id); break; }
        const user = await getUserById(response.user_id);
        if (!user) { await skipNotification('missing_record'); break; }
        const canEdit = response.moduleStatus === 'open';
        const [[cycleJob]] = canEdit ? await db.query(
          `SELECT scheduled_for FROM cycle_jobs
           WHERE module_id = ? AND job_name = 'processModule' AND status = 'pending'
           ORDER BY scheduled_for ASC LIMIT 1`,
          [response.moduleId]
        ) : [[null]];
        const deadlineDate = cycleJob?.scheduled_for
          ? dayjs(cycleJob.scheduled_for).format('MMMM D, YYYY [at] h:mm A') : null;
        const actionUrl = canEdit && user.user_type === 'guest'
          ? guestWorkshopRegistrationUrl(APP_BASE_URL, {
            workshopId: response.workshopId,
            token: createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET, {
              userId: user.user_id, email: user.email, workshopId: response.workshopId,
            }),
          })
          : canEdit
          ? `${APP_BASE_URL}/workshops/${response.workshopId}/modules/${response.moduleId}/prompts/${response.promptId}`
          : `${APP_BASE_URL}/workshops/${response.workshopId}/modules`;
        const notice = responseDeclinedEmail({
          workshopName: response.workshopName, moduleName: response.moduleName,
          deadlineDate, canEdit, actionUrl, userId: user.user_id,
        });
        // Guest account links prove EMAIL ownership and must never be delivered
        // through SMS. Texts may link to the public workshop to request email help.
        const smsActionUrl = canEdit && user.user_type === 'guest'
          ? guestWorkshopContinueUrl(APP_BASE_URL, response.workshopId)
          : actionUrl;
        await notifyUser(user, notice.subject, notice.html,
          canEdit
            ? `Your response for ${response.moduleName} was declined. ${user.user_type === 'guest' ? 'Request an account link by email to revise' : 'Revise it'} while the module is open${deadlineDate ? `, by ${deadlineDate}` : ''}: ${smsActionUrl}`
            : `Your response for ${response.moduleName} was declined. Submissions are closed. ${actionUrl}`,
          notice.text);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 1. Module Open
      // ═══════════════════════════════════════════════════════
      case 'moduleOpen': {
        const { moduleId, workshopId } = job.data;
        const [[mod]] = await db.query(
          'SELECT workshop_module_name FROM workshop_modules WHERE workshop_module_id = ?', [moduleId]
        );
        const [[ws]] = await db.query(
          'SELECT workshop_name FROM workshops WHERE workshop_id = ?', [workshopId]
        );
        if (!mod || !ws) { await skipNotification('missing_record'); break; }

        const users = await getEligibleUsers('module_open');
        const appUrl = `${APP_BASE_URL}/workshops/${workshopId}/modules`;

        await notifyUsers(
          users,
          `New Module Open — ${ws.workshop_name}`,
          (u) => moduleOpenEmail({
            userName: u.first_name, workshopName: ws.workshop_name,
            moduleName: mod.workshop_module_name, appUrl, userId: u.user_id,
          }).html,
          (u) => `MTC3 — New module '${mod.workshop_module_name}' is open for '${ws.workshop_name}'! Respond now: ${appUrl}`,
          (u) => moduleOpenEmail({
            userName: u.first_name, workshopName: ws.workshop_name,
            moduleName: mod.workshop_module_name, appUrl, userId: u.user_id,
          }).text,
        );
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 2. Last Day Reminder
      // ═══════════════════════════════════════════════════════
      case 'lastDayReminder': {
        const { moduleId, workshopId } = job.data;
        const [[mod]] = await db.query(
          'SELECT workshop_module_name FROM workshop_modules WHERE workshop_module_id = ?', [moduleId]
        );
        const [[ws]] = await db.query(
          'SELECT workshop_name FROM workshops WHERE workshop_id = ?', [workshopId]
        );
        if (!mod || !ws) { await skipNotification('missing_record'); break; }

        // Get the processing timestamp from cycle_jobs for deadline display
        const [[cycleJob]] = await db.query(
          `SELECT scheduled_for FROM cycle_jobs
           WHERE module_id = ? AND job_name = 'processModule' AND status = 'pending'
           ORDER BY scheduled_for ASC LIMIT 1`,
          [moduleId]
        );
        const deadlineDate = cycleJob
          ? dayjs(cycleJob.scheduled_for).format('MMMM D, YYYY [at] h:mm A')
          : 'soon';

        // Get total prompt count for this module
        const [[{ promptCount }]] = await db.query(
          'SELECT COUNT(*) AS promptCount FROM workshop_prompts WHERE workshop_module_id = ?',
          [moduleId]
        );

        // Get all eligible users, then filter out those who have already
        // responded to every prompt in this module
        const allUsers = await getEligibleUsers('last_day_reminder');
        const eligibleUsers = [];
        for (const u of allUsers) {
          const [[{ responseCount }]] = await db.query(
            `SELECT COUNT(*) AS responseCount FROM workshop_responses wr
             JOIN workshop_prompts wp ON wr.workshop_prompt_id = wp.workshop_prompt_id
             WHERE wp.workshop_module_id = ? AND wr.user_id = ?`,
            [moduleId, u.user_id]
          );
          if (responseCount < promptCount) {
            eligibleUsers.push(u);
          } else { await skipNotification('already_completed', u.user_id); }
        }

        const appUrl = `${APP_BASE_URL}/workshops/${workshopId}/modules`;

        await notifyUsers(
          eligibleUsers,
          `Last Day to Submit — ${ws.workshop_name}`,
          (u) => lastDayToSubmitEmail({
            userName: u.first_name, workshopName: ws.workshop_name,
            moduleName: mod.workshop_module_name, deadlineDate, appUrl, userId: u.user_id,
          }).html,
          (u) => `MTC3 — Last day to submit responses for '${mod.workshop_module_name}' in '${ws.workshop_name}'! Deadline: ${deadlineDate}. Go: ${appUrl}`,
          (u) => lastDayToSubmitEmail({
            userName: u.first_name, workshopName: ws.workshop_name,
            moduleName: mod.workshop_module_name, deadlineDate, appUrl, userId: u.user_id,
          }).text,
        );
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 3. Materials Ready
      // ═══════════════════════════════════════════════════════
      case 'materialsReady': {
        const { workshopId, eligibleUserIds } = job.data;
        const [[ws]] = await db.query(
          'SELECT workshop_name FROM workshops WHERE workshop_id = ?', [workshopId]
        );
        if (!ws) { await skipNotification('missing_record'); break; }

        const materialsUrl = `${APP_BASE_URL}/workshops/${workshopId}/materials`;

        // Fetch user details for each eligible user, filtering by sub-option
        for (const uid of eligibleUserIds) {
          const user = await getUserById(uid);
          if (!user) { await skipNotification('missing_record', uid); continue; }
          const settings = typeof user.notification_settings === 'string'
            ? JSON.parse(user.notification_settings) : (user.notification_settings || {});
          if (settings.channel === 'none' || !settings.materials_ready) { await skipNotification('preferences', uid); continue; }

          const { subject, html, text } = materialsReadyEmail({
            userName: user.first_name, workshopName: ws.workshop_name,
            materialsUrl, userId: user.user_id,
          });
          const sms = `MTC3 — Materials are ready for '${ws.workshop_name}'! View them here: ${materialsUrl}`;
          await notifyUser(user, subject, html, sms, text);
        }
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 4. Workshop RSVP Unconfirmed
      // ═══════════════════════════════════════════════════════
      case 'workshopRsvpUnconfirmed': {
        const { userId, workshopId } = job.data;
        const user = await getUserById(userId);
        if (!user) { await skipNotification('missing_record'); break; }
        if (user.user_type === 'guest') { await skipNotification('state_changed', userId); break; }
        const settings = typeof user.notification_settings === 'string'
          ? JSON.parse(user.notification_settings) : (user.notification_settings || {});
        if (settings.channel === 'none' || !settings.workshop_rsvp) { await skipNotification('preferences', userId); break; }

        const [[ws]] = await db.query(
          'SELECT workshop_name FROM workshops WHERE workshop_id = ?', [workshopId]
        );
        if (!ws) { await skipNotification('missing_record'); break; }

        const rsvpUrl = `${APP_BASE_URL}/workshops/${workshopId}/rsvp/${userId}`;
        const { subject, html, text } = workshopRsvpUnconfirmedEmail({
          userName: user.first_name, workshopName: ws.workshop_name,
          rsvpUrl, userId: user.user_id,
        });
        const sms = `MTC3 — You've unlocked your RSVP for '${ws.workshop_name}'! Confirm here: ${rsvpUrl}`;
        await notifyUser(user, subject, html, sms, text);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 5. Monthly Showcase Check (cron)
      // ═══════════════════════════════════════════════════════
      case 'monthlyShowcaseCheck': {
        const yearMonth = dayjs().format('YYYY-MM');

        // Check tracking table
        const [[existing]] = await db.query(
          'SELECT * FROM monthly_showcase_notifications WHERE \`year_month\` = ?',
          [yearMonth]
        );
        if (existing && existing.status === 'sent') {
          await skipNotification('already_completed');
          break;
        }

        // Look for an upcoming showcase
        const [[showcase]] = await db.query(
          `SELECT showcase_id FROM showcases
           WHERE showcase_status = 'upcoming' AND showcase_date >= UTC_TIMESTAMP()
           ORDER BY showcase_date ASC LIMIT 1`
        );

        if (showcase) {
          await processShowcaseBatchTickets(showcase.showcase_id);

          // Mark as sent
          await db.query(
            `INSERT INTO monthly_showcase_notifications (\`year_month\`, status, showcase_id, sent_at)
             VALUES (?, 'sent', ?, NOW())
             ON DUPLICATE KEY UPDATE status = 'sent', showcase_id = VALUES(showcase_id), sent_at = NOW()`,
            [yearMonth, showcase.showcase_id]
          );
        } else {
          // No showcase yet — mark pending so showcase creation can pick it up
          await db.query(
            `INSERT IGNORE INTO monthly_showcase_notifications (\`year_month\`, status)
             VALUES (?, 'pending')`,
            [yearMonth]
          );
          console.log(`[notificationWorker] No upcoming showcase for ${yearMonth}, marked pending`);
        }
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 5b. Showcase RSVP Unconfirmed (dispatched by monthly check or batch-tickets)
      // ═══════════════════════════════════════════════════════
      case 'showcaseRsvpUnconfirmed': {
        const { showcaseId, userIds } = job.data;
        const [[showcase]] = await db.query(
          'SELECT * FROM showcases WHERE showcase_id = ?', [showcaseId]
        );
        if (!showcase) { await skipNotification('missing_record'); break; }

        const showcaseDate = dayjs(showcase.showcase_date).format('MMMM D, YYYY');

        for (const uid of userIds) {
          const user = await getUserById(uid);
          if (!user) { await skipNotification('missing_record', uid); continue; }
          const settings = typeof user.notification_settings === 'string'
            ? JSON.parse(user.notification_settings) : (user.notification_settings || {});
          if (settings.channel === 'none' || !settings.showcase_announcements) { await skipNotification('preferences', uid); continue; }

          const confirmUrl = `${APP_BASE_URL}/showcases/${showcaseId}`;
          const { subject, html, text } = showcaseRsvpUnconfirmedEmail({
            userName: user.first_name, showcaseName: showcase.showcase_name,
            showcaseDate, showcaseLocation: showcase.showcase_location || '',
            confirmUrl, userId: user.user_id,
          });
          const sms = `MTC3 — You have an unconfirmed RSVP for '${showcase.showcase_name}' on ${showcaseDate}! Confirm: ${confirmUrl}`;
          await notifyUser(user, subject, html, sms, text);
        }
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 6. Showcase Ticket Purchased
      // ═══════════════════════════════════════════════════════
      case 'showcaseTicket': {
        const { showcaseId, userId } = job.data;
        const user = await getUserById(userId);
        if (!user) { await skipNotification('missing_record'); break; }
        const settings = typeof user.notification_settings === 'string'
          ? JSON.parse(user.notification_settings) : (user.notification_settings || {});
        if (settings.channel === 'none' || !settings.showcase_ticket) { await skipNotification('preferences', userId); break; }

        const [[showcase]] = await db.query(
          'SELECT * FROM showcases WHERE showcase_id = ?', [showcaseId]
        );
        if (!showcase) { await skipNotification('missing_record'); break; }

        const showcaseDate = dayjs(showcase.showcase_date).format('MMMM D, YYYY');
        const ticketUrl = `${APP_BASE_URL}/showcases/${showcaseId}/ticket/view`;

        const { subject, html, text } = showcaseTicketEmail({
          userName: user.first_name, showcaseName: showcase.showcase_name,
          showcaseDate, showcaseLocation: showcase.showcase_location || '',
          ticketUrl, userId: user.user_id,
        });
        const sms = `MTC3 — Your ticket for '${showcase.showcase_name}' on ${showcaseDate} is confirmed! Details: ${ticketUrl}`;
        await notifyUser(user, subject, html, sms, text);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 7. New Showcase Announcement (non-subscribers)
      // ═══════════════════════════════════════════════════════
      case 'newShowcase': {
        const { showcaseId } = job.data;
        const [[showcase]] = await db.query(
          'SELECT * FROM showcases WHERE showcase_id = ?', [showcaseId]
        );
        if (!showcase) { await skipNotification('missing_record'); break; }

        // Non-subscriber users with showcase_announcements enabled
        const [users] = await db.query(
          `SELECT u.user_id, u.email, u.user_phone, u.first_name, u.notification_settings
           FROM users u
           WHERE JSON_EXTRACT(u.notification_settings, '$.channel') != 'none'
             AND JSON_EXTRACT(u.notification_settings, '$.showcase_announcements') = true
             AND u.user_id NOT IN (
               SELECT us.user_id FROM user_subscriptions us WHERE us.status = 'active'
             )`
        );

        const showcaseDate = dayjs(showcase.showcase_date).format('MMMM D, YYYY');
        const purchaseUrl = `${APP_BASE_URL}/showcases/${showcaseId}`;

        await notifyUsers(
          users,
          `New Showcase — ${showcase.showcase_name}`,
          (u) => newShowcaseEmail({
            userName: u.first_name, showcaseName: showcase.showcase_name,
            showcaseDate, showcaseLocation: showcase.showcase_location || '',
            purchaseUrl, userId: u.user_id,
          }).html,
          (u) => `MTC3 — New showcase '${showcase.showcase_name}' on ${showcaseDate} at ${showcase.showcase_location || 'TBD'}! Get your ticket: ${purchaseUrl}`,
          (u) => newShowcaseEmail({
            userName: u.first_name, showcaseName: showcase.showcase_name,
            showcaseDate, showcaseLocation: showcase.showcase_location || '',
            purchaseUrl, userId: u.user_id,
          }).text,
        );
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 8. Confirm Email Registration
      // ═══════════════════════════════════════════════════════
      case 'confirmEmail': {
        const { userId, email, confirmToken } = job.data;
        const user = await getUserById(userId);
        const userName = user?.first_name || 'there';

        const confirmUrl = `${APP_BASE_URL}/confirm-email?token=${confirmToken}`;
        const { subject, html, text } = confirmEmailTemplate({
          userName, email, confirmUrl, userId,
        });
        // Always send, no preference check
        await sendEmail(email, subject, html, text, userId);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 9. Reset Password
      // ═══════════════════════════════════════════════════════
      case 'resetPassword': {
        const { userId, email, resetToken } = job.data;
        const user = await getUserById(userId);
        const userName = user?.first_name || 'there';

        const resetUrl = `${APP_BASE_URL}/reset-password?token=${resetToken}`;
        const { subject, html, text } = resetPasswordEmail({
          userName, resetUrl, userId,
        });
        // Always send, no preference check
        await sendEmail(email, subject, html, text, userId);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 10. Guest Registration Invite
      // ═══════════════════════════════════════════════════════
      case 'guestWorkshopReminder': {
        const result = await deliverGuestReminder(db, job.data, async ({ user, workshop }) => {
          const token = createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET, {
            userId: user.user_id, email: user.email, workshopId: workshop.workshop_id,
          });
          const continueUrl = guestWorkshopContinueUrl(APP_BASE_URL, workshop.workshop_id, token);
          const { subject, html, text } = guestWorkshopReminderEmail({
            userName: user.first_name, workshopName: workshop.workshop_name, continueUrl, userId: user.user_id,
          });
          return sendEmail(user.email, subject, html, text, user.user_id);
        });
        if (result.skipped) await skipNotification(result.skipped, job.data.userId);
        break;
      }
      case 'guestRegistrationInvite': {
        const { userId, workshopId, rsvpEarned = false } = job.data;
        const user = await getUserById(userId);
        if (!user || user.user_type !== 'guest') { await skipNotification('state_changed', userId); break; }
        const userName = user?.first_name || 'there';
        const email = user.email;

        let effectiveWorkshopId = workshopId;
        if (!effectiveWorkshopId) {
          const [[recent]] = await db.query(
            `SELECT wm.workshop_id
             FROM workshop_responses wr
             JOIN workshop_prompts wp ON wp.workshop_prompt_id = wr.workshop_prompt_id
             JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
             WHERE wr.user_id = ?
             ORDER BY wr.workshop_response_created DESC LIMIT 1`,
            [userId]
          );
          effectiveWorkshopId = recent?.workshop_id;
        }
        if (!effectiveWorkshopId) {
          await skipNotification('missing_record', userId);
          break;
        }

        setNotificationResources({ workshopId: effectiveWorkshopId });
        const [[workshop]] = await db.query('SELECT workshop_name FROM workshops WHERE workshop_id = ?', [effectiveWorkshopId]);
        if (!workshop) { await skipNotification('missing_record', userId); break; }

        const [[rsvp]] = await db.query(
          'SELECT 1 FROM workshop_rsvps WHERE user_id = ? AND workshop_id = ? LIMIT 1',
          [userId, effectiveWorkshopId]
        );
        // Completion queues its own earned invitation. Discard an older partial
        // job instead of converting it and sending a second earned notice.
        // Likewise, do not promise an RSVP that no longer exists.
        const currentlyEarned = Boolean(rsvp);
        if (Boolean(rsvpEarned) !== currentlyEarned) {
          await skipNotification('state_changed', userId);
          break;
        }

        const guestToken = createGuestWorkshopToken(process.env.ACCESS_TOKEN_SECRET, {
          userId, email, workshopId: effectiveWorkshopId,
        });
        const registerUrl = guestWorkshopRegistrationUrl(APP_BASE_URL, { workshopId: effectiveWorkshopId, token: guestToken });
        const continueUrl = guestWorkshopContinueUrl(APP_BASE_URL, effectiveWorkshopId, guestToken);
        const { subject, html, text } = guestRegistrationInviteEmail({
          userName, email, registerUrl, continueUrl, userId,
          workshopName: workshop.workshop_name, rsvpEarned: currentlyEarned,
        });
        // Transactional email — send directly, no preference check
        await sendEmail(email, subject, html, text, userId);
        break;
      }

      // ═══════════════════════════════════════════════════════
      // 5c. Showcase create fallback (check pending monthly row)
      // ═══════════════════════════════════════════════════════
      case 'showcaseCreatedFallback': {
        const { showcaseId } = job.data;
        const yearMonth = dayjs().format('YYYY-MM');

        const [[pending]] = await db.query(
          `SELECT * FROM monthly_showcase_notifications
           WHERE \`year_month\` = ? AND status = 'pending'`,
          [yearMonth]
        );

        if (pending) {
          await processShowcaseBatchTickets(showcaseId);
          await db.query(
            `UPDATE monthly_showcase_notifications
             SET status = 'sent', showcase_id = ?, sent_at = NOW()
             WHERE \`year_month\` = ?`,
            [showcaseId, yearMonth]
          );
          console.log(`[notificationWorker] Processed pending monthly showcase for ${yearMonth}`);
        }
        break;
      }

      default:
        await skipNotification('unknown_job');
    }
  }),
  { connection: redisConn }
);

export default notificationWorker;
