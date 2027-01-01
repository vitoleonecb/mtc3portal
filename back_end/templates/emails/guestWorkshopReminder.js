import { renderEmail } from './emailLayout.js';
export function guestWorkshopReminderEmail({ userName, workshopName, continueUrl, userId }) {
  return renderEmail({
    subject: 'Your workshop is waiting — MTC3',
    preheader: 'Your answers are saved. Continue where you left off.',
    title: 'Ready to continue?',
    paragraphs: [`Hi ${userName || 'there'}, you asked us to remind you about ${workshopName || 'your workshop'}.`,
      'Your answers are saved. Finish the remaining prompts to earn your RSVP.'],
    action: { label: 'Continue your workshop', url: continueUrl },
    family: 'workshop', seed: `guest-reminder:${userId}`,
  });
}
