import dotenv from 'dotenv';
import { ServerClient } from 'postmark';
import Twilio from 'twilio';
import { createNotificationDelivery } from './notificationDelivery.js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });
// Construct lazily so missing credentials are handled as a failed send, not a
// worker startup failure. No destinations, bodies or provider errors are logged.
let postmark;
let twilioClient;
export const { sendEmail, sendSms, notifyUser, notifyUsers } = createNotificationDelivery({
  emailProvider: message => {
    postmark ??= new ServerClient(process.env.POSTMARK_SERVER_TOKEN || '');
    return postmark.sendEmail(message);
  },
  smsProvider: message => {
    twilioClient ??= Twilio(process.env.TWILIO_ACCOUNT_SID || '', process.env.TWILIO_AUTH_TOKEN || '');
    return twilioClient.messages.create(message);
  },
  fromEmail: process.env.POSTMARK_FROM_EMAIL || 'noreply@mtc3portal.com',
  fromSms: process.env.TWILIO_FROM_NUMBER || '',
});
