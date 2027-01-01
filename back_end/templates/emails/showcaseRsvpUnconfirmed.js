import { renderEmail } from './emailLayout.js';

export function showcaseRsvpUnconfirmedEmail({ showcaseName, showcaseDate, showcaseLocation, confirmUrl, userId }) {
  return renderEmail({
    subject: `Confirm your showcase RSVP — ${showcaseName}`,
    preheader: 'Review your showcase RSVP in the portal.',
    title: 'Showcase RSVP awaiting confirmation',
    paragraphs: ['Your RSVP is ready to review. Open the portal for the current status and details.'],
    details: [['Showcase', showcaseName], ['Date', showcaseDate], ['Location', showcaseLocation]],
    action: { label: 'View showcase', url: confirmUrl },
    family: 'showcase', seed: `${userId}:${showcaseName}:rsvp`,
  });
}
