import { renderEmail } from './emailLayout.js';

export function responseDeclinedEmail({ workshopName, moduleName, deadlineDate, canEdit, actionUrl, userId }) {
  return renderEmail({
    subject: `Response update — ${workshopName}`,
    preheader: canEdit ? 'You can revise your response while the module is open.' : 'Your response was reviewed.',
    title: 'Your response was declined',
    paragraphs: [canEdit
      ? `You can revise your response for ${moduleName} while the module is open.`
      : `Your response for ${moduleName} was declined. Submissions are now closed.`],
    details: canEdit && deadlineDate ? [['Edit by', deadlineDate]] : [],
    action: actionUrl ? { label: canEdit ? 'Edit response' : 'View workshop', url: actionUrl } : undefined,
    family: 'workshop',
    seed: `${userId}:${workshopName}:${moduleName}:declined`,
  });
}
