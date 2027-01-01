import { renderEmail } from './emailLayout.js';

export function materialsReadyEmail({ workshopName, materialsUrl, userId }) {
  return renderEmail({
    subject: `Materials ready — ${workshopName}`,
    preheader: `The materials for ${workshopName} are ready.`,
    title: 'Your workshop materials are ready',
    paragraphs: [`The materials for ${workshopName} are now available in the portal.`],
    action: { label: 'View materials', url: materialsUrl },
    family: 'workshop', seed: `${userId}:${workshopName}:materials`,
  });
}
