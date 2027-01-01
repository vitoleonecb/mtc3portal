import { renderEmail } from './emailLayout.js';

export function moduleOpenEmail({ workshopName, moduleName, appUrl, userId }) {
  return renderEmail({
    subject: `New module open — ${workshopName}`,
    preheader: `${moduleName} is open for submissions.`,
    title: 'New production cycle started',
    paragraphs: [`${moduleName} in ${workshopName} is now open for submissions.`],
    action: { label: 'Open workshop', url: appUrl },
    family: 'workshop', seed: `${userId}:${workshopName}:${moduleName}`,
  });
}
