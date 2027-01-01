import { renderEmail } from './emailLayout.js';

export function workshopRsvpUnconfirmedEmail({ workshopName, rsvpUrl, userId }) {
  return renderEmail({
    subject: `Your workshop RSVP — ${workshopName}`,
    preheader: 'Your RSVP is ready to confirm in the portal.',
    title: 'Your workshop RSVP is ready',
    paragraphs: [`You have earned an RSVP for ${workshopName}. Open the portal to review and confirm it.`],
    action: { label: 'View RSVP in portal', url: rsvpUrl },
    family: 'workshop', seed: `${userId}:${workshopName}:rsvp`,
  });
}
