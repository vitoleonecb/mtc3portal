// Local, send-free gallery for reviewing the HTML email drafts.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { confirmEmailTemplate } from '../templates/emails/confirmEmail.js';
import { resetPasswordEmail } from '../templates/emails/resetPassword.js';
import { guestRegistrationInviteEmail } from '../templates/emails/guestRegistrationInvite.js';
import { moduleOpenEmail } from '../templates/emails/moduleOpen.js';
import { lastDayToSubmitEmail } from '../templates/emails/lastDayToSubmit.js';
import { materialsReadyEmail } from '../templates/emails/materialsReady.js';
import { workshopRsvpUnconfirmedEmail } from '../templates/emails/workshopRsvpUnconfirmed.js';
import { newShowcaseEmail } from '../templates/emails/newShowcase.js';
import { showcaseRsvpUnconfirmedEmail } from '../templates/emails/showcaseRsvpUnconfirmed.js';
import { showcaseTicketEmail } from '../templates/emails/showcaseTicket.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'docs/email-previews');
const artwork = path.join(root, 'front_end/my-app-vite/public/email-art');
process.env.APP_BASE_URL = 'https://email-preview.example.test';

const common = { userName: 'Alex', userId: 42 };
const workshopName = 'Movement & Memory';
const showcaseName = 'Movement One';
const samples = [
  ['confirm-email', 'Confirm email', confirmEmailTemplate({ ...common, confirmUrl: 'https://example.test/confirm-email?token=preview' })],
  ['reset-password', 'Reset password', resetPasswordEmail({ ...common, resetUrl: 'https://example.test/reset-password?token=preview' })],
  ['guest-incomplete', 'Guest workshop incomplete', guestRegistrationInviteEmail({ ...common, workshopName, continueUrl: 'https://example.test/?workshopId=1&guestToken=preview', registerUrl: 'https://example.test/register?workshopId=1&guestToken=preview' })],
  ['guest-rsvp-earned', 'Guest RSVP earned', guestRegistrationInviteEmail({ ...common, workshopName, registerUrl: 'https://example.test/register?workshopId=1&guestToken=preview', rsvpEarned: true })],
  ['module-open', 'Module open', moduleOpenEmail({ ...common, workshopName, moduleName: 'The First Movement', appUrl: 'https://example.test/workshops/1/modules' })],
  ['last-day', 'Last day to submit', lastDayToSubmitEmail({ ...common, workshopName, moduleName: 'The First Movement', deadlineDate: 'January 14, 2027 at 6:00 PM', appUrl: 'https://example.test/workshops/1/modules' })],
  ['materials-ready', 'Materials ready', materialsReadyEmail({ ...common, workshopName, materialsUrl: 'https://example.test/workshops/1/materials' })],
  ['workshop-rsvp', 'Workshop RSVP unconfirmed', workshopRsvpUnconfirmedEmail({ ...common, workshopName, rsvpUrl: 'https://example.test/workshops/1/rsvp/42' })],
  ['showcase-sale', 'Showcase announcement', newShowcaseEmail({ ...common, showcaseName, showcaseDate: 'February 20, 2027', showcaseLocation: 'Martha’s Vineyard', purchaseUrl: 'https://example.test/showcases/1' })],
  ['showcase-rsvp', 'Showcase RSVP unconfirmed', showcaseRsvpUnconfirmedEmail({ ...common, showcaseName, showcaseDate: 'February 20, 2027', showcaseLocation: 'Martha’s Vineyard', confirmUrl: 'https://example.test/showcases/1' })],
  ['showcase-ticket', 'Showcase ticket', showcaseTicketEmail({ ...common, showcaseName, showcaseDate: 'February 20, 2027', showcaseLocation: 'Martha’s Vineyard', ticketUrl: 'https://example.test/showcases/1/ticket/view' })],
];

await mkdir(output, { recursive: true });
const imageData = {};
for (const name of ['amber', 'brio', 'cue', 'ember', 'fern', 'juno', 'lark', 'mott', 'opal', 'pip', 'rook', 'shade', 'sprout', 'tally', 'wick', ...Array.from({ length: 8 }, (_, i) => `background-${i + 1}`)]) {
  imageData[name] = `data:image/png;base64,${(await readFile(path.join(artwork, `${name}.png`))).toString('base64')}`;
}
for (const [slug, , template] of samples) {
  let html = template.html;
  for (const [name, data] of Object.entries(imageData)) {
    html = html.replaceAll(`https://email-preview.example.test/email-art/${name}.png`, data);
  }
  await writeFile(path.join(output, `${slug}.html`), html);
}
const cards = samples.map(([slug, label, template]) => `<article><h2>${label}</h2><p>${template.subject}</p><iframe title="${label}" src="${slug}.html"></iframe><a href="${slug}.html">Open full preview</a></article>`).join('\n');
await writeFile(path.join(output, 'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MTC3 email drafts</title><style>body{font-family:Arial,sans-serif;background:#f4f4f4;margin:0;padding:28px}h1{margin:0 0 8px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px;margin-top:24px}article{background:#fff;border:1px solid #111;border-radius:14px;padding:16px;box-shadow:-4px 4px #000}h2{margin:0 0 6px;font-size:19px}p{margin:0 0 16px;color:#555}iframe{border:1px solid #ccc;width:100%;height:540px}a{display:inline-block;margin-top:12px;color:#111}</style></head><body><h1>MTC3 email drafts</h1><p>Local samples only. Buttons use example.test destinations; no email is sent.</p><main>${cards}</main></body></html>`);
console.log(`Rendered ${samples.length} email previews in ${output}`);
