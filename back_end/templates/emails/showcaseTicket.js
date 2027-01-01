import { renderEmail } from './emailLayout.js';

export function showcaseTicketEmail({ showcaseName, showcaseDate, showcaseLocation, ticketUrl, userId }) {
  return renderEmail({
    subject: `Your showcase ticket — ${showcaseName}`,
    preheader: 'Your ticket is ready to view in the portal.',
    title: 'Your ticket is confirmed',
    paragraphs: ['Thank you for your support. Your ticket is ready in the portal.'],
    details: [['Showcase', showcaseName], ['Date', showcaseDate], ['Location', showcaseLocation]],
    action: { label: 'View ticket', url: ticketUrl },
    family: 'showcase', seed: `${userId}:${showcaseName}:ticket`,
  });
}
