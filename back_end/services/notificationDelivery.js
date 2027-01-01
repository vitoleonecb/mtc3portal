import { notificationOutcome } from './notificationActivity.js';

// Inject providers for tests; keep fail-soft delivery semantics for existing callers.
export function createNotificationDelivery({ emailProvider, smsProvider, fromEmail, fromSms, outcome = notificationOutcome }) {
  async function sendEmail(to, subject, htmlBody, textBody, userId) {
    if (!to) { await outcome('skipped', { channel: 'email', reason: 'missing_destination', userId }); return { status: 'skipped' }; }
    try {
      const result = await emailProvider({ From: fromEmail, To: to, Subject: subject, HtmlBody: htmlBody,
        ...(textBody ? { TextBody: textBody } : {}) });
      if (result?.ErrorCode) throw new Error('Provider rejected email');
    } catch {
      await outcome('failed', { channel: 'email', reason: 'provider_error', userId });
      console.error('[notify] email provider failed');
      return { status: 'failed' };
    }
    await outcome('provider_accepted', { channel: 'email', userId });
    return { status: 'provider_accepted' };
  }
  async function sendSms(to, body, userId) {
    if (!to) { await outcome('skipped', { channel: 'sms', reason: 'missing_destination', userId }); return { status: 'skipped' }; }
    try {
      const result = await smsProvider({ body, from: fromSms, to });
      if (result?.errorCode || ['failed', 'undelivered'].includes(result?.status)) throw new Error('Provider rejected SMS');
    } catch {
      await outcome('failed', { channel: 'sms', reason: 'provider_error', userId });
      console.error('[notify] SMS provider failed');
      return { status: 'failed' };
    }
    await outcome('provider_accepted', { channel: 'sms', userId });
    return { status: 'provider_accepted' };
  }
  async function notifyUser(user, subject, htmlBody, smsBody, textBody) {
    let settings = user.notification_settings;
    if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch { settings = {}; } }
    const channel = settings?.channel || 'both';
    const userId = user.user_id;
    if (!['email', 'sms', 'both'].includes(channel)) {
      await outcome('skipped', { reason: 'preferences', userId });
      return;
    }
    const promises = [];
    if (channel === 'email' || channel === 'both') promises.push(sendEmail(user.email, subject, htmlBody, textBody, userId));
    else promises.push(outcome('skipped', { channel: 'email', reason: 'preferences', userId }));
    if (channel === 'sms' || channel === 'both') promises.push(sendSms(user.user_phone, smsBody, userId));
    else promises.push(outcome('skipped', { channel: 'sms', reason: 'preferences', userId }));
    return Promise.allSettled(promises);
  }
  async function notifyUsers(users, subject, htmlBodyFn, smsBodyFn, textBodyFn) {
    if (!users.length) await outcome('skipped', { reason: 'no_recipients' });
    for (const user of users) await notifyUser(user, subject, htmlBodyFn(user), smsBodyFn(user), textBodyFn?.(user));
  }
  return { sendEmail, sendSms, notifyUser, notifyUsers };
}
