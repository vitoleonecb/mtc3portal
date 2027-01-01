import { renderEmail } from './emailLayout.js';

export function lastDayToSubmitEmail({ workshopName, moduleName, deadlineDate, appUrl, userId }) {
  return renderEmail({
    subject: `Last day to submit — ${workshopName}`,
    preheader: `Finish your responses for ${moduleName}.`,
    title: 'Workshop response reminder',
    paragraphs: [`There is still time to finish your responses for ${moduleName} in ${workshopName}.`],
    details: deadlineDate && deadlineDate !== 'soon' ? [['Deadline', deadlineDate]] : [],
    action: { label: 'Continue responses', url: appUrl },
    family: 'workshop', seed: `${userId}:${workshopName}:${moduleName}:reminder`,
  });
}
