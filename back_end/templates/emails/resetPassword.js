import { renderEmail } from './emailLayout.js';

export function resetPasswordEmail({ userName, resetUrl, userId }) {
  return renderEmail({
    subject: 'Reset your password — MTC3',
    preheader: 'Use this link to reset your password.',
    title: 'Reset your password',
    paragraphs: [`Hi ${userName || 'there'}, use the button below to choose a new password. If you did not request this, you can ignore this email.`],
    action: { label: 'Reset password', url: resetUrl },
    family: 'account', seed: `${userId}:${resetUrl}`,
  });
}
