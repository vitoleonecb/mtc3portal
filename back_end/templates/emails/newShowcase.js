import { renderEmail } from './emailLayout.js';

export function newShowcaseEmail({ showcaseName, showcaseDate, showcaseLocation, purchaseUrl, userId }) {
  return renderEmail({
    subject: `New showcase — ${showcaseName}`,
    preheader: `Tickets for ${showcaseName} are available.`,
    title: 'Tickets are on sale',
    paragraphs: [`Tickets for ${showcaseName} are now available. Visit the showcase page for details and ticket options.`],
    details: [['Date', showcaseDate], ['Location', showcaseLocation]],
    action: { label: 'View showcase', url: purchaseUrl },
    family: 'showcase', seed: `${userId}:${showcaseName}:sale`,
  });
}
