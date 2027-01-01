import { renderEmail } from './emailLayout.js';

export function guestRegistrationInviteEmail({ userName, registerUrl, continueUrl, userId, workshopName, rsvpEarned = false }) {
  const workshop = workshopName || 'the workshop';
  return renderEmail({
    subject: rsvpEarned ? 'Your workshop RSVP is ready — MTC3' : 'Continue your workshop — MTC3',
    preheader: rsvpEarned ? 'Create your account to access your earned RSVP.' : 'Your responses are saved. Continue the remaining modules.',
    title: rsvpEarned ? 'You earned a workshop RSVP' : 'Your workshop responses are saved',
    paragraphs: rsvpEarned
      ? [`Hi ${userName || 'there'}, you have earned a workshop RSVP for ${workshop}.`, 'Create your account to view the workshop details and confirm your RSVP. This email link also verifies your email when you create your account.']
      : [`Hi ${userName || 'there'}, your responses for ${workshop} have been saved.`, 'Complete the remaining workshop modules to earn an RSVP. Your workshop location becomes available after account creation.'],
    action: rsvpEarned ? { label: 'Create your account', url: registerUrl } : { label: 'Continue the current workshop', url: continueUrl },
    secondaryAction: rsvpEarned ? null : { label: 'Create your account', url: registerUrl },
    family: 'workshop', seed: `${userId}:${workshop}:${rsvpEarned}`,
  });
}
