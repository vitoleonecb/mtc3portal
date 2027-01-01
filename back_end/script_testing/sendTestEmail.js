// Preview by default. Send one sample email with --to address --send.
// Bypasses BullMQ without changing DISABLE_NOTIFICATION_JOBS or starting workers.
import dotenv from 'dotenv';
import { ServerClient } from 'postmark';
import { readFile } from 'node:fs/promises';
import { moduleOpenEmail } from '../templates/emails/moduleOpen.js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });
const args = process.argv.slice(2);
const to = args[args.indexOf('--to') + 1];
const send = args.includes('--send');
if (!args.includes('--to') || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to || '')) {
  throw new Error('Provide one recipient with --to address@example.com. Add --send to deliver.');
}
const template = moduleOpenEmail({
  workshopName: 'Movement & Memory — design preview', moduleName: 'The First Movement',
  appUrl: 'https://example.com/', userId: 'email-design-test',
});
let html = template.html;
const attachments = [];
const assets = [...new Set([...html.matchAll(/https?:\/\/[^"'<>\s]+\/email-art\/([a-z0-9-]+)\.png/g)].map((match) => match[1]))];
for (const name of assets) {
  const content = await readFile(new URL(`../../front_end/my-app-vite/public/email-art/${name}.png`, import.meta.url));
  const cid = `cid:mtc-${name}`;
  html = html.replace(new RegExp(`https?:\\/\\/[^"'<>\\s]+\\/email-art\\/${name}\\.png`, 'g'), cid);
  attachments.push({ Name: `${name}.png`, Content: content.toString('base64'), ContentType: 'image/png', ContentID: cid });
}
if (!assets.length) throw new Error('No artwork found. Configure APP_BASE_URL before previewing.');
const message = {
  From: process.env.POSTMARK_FROM_EMAIL, To: to,
  Subject: `[DESIGN TEST] ${template.subject}`, HtmlBody: html,
  TextBody: `${template.text}\n\nDesign preview only. The button uses an example destination.`,
  Attachments: attachments,
};
console.log(JSON.stringify({ mode: send ? 'send' : 'dry-run', to, subject: message.Subject,
  artwork: assets, notificationJobsDisabled: process.env.DISABLE_NOTIFICATION_JOBS === 'true' }, null, 2));
if (send) {
  if (!message.From || !process.env.POSTMARK_SERVER_TOKEN) throw new Error('Postmark sender and server token are required.');
  const result = await new ServerClient(process.env.POSTMARK_SERVER_TOKEN).sendEmail(message);
  if (result.ErrorCode) throw new Error(`Postmark rejected the test: ${result.Message}`);
  console.log(JSON.stringify({ accepted: true, messageId: result.MessageID, submittedAt: result.SubmittedAt }));
}
