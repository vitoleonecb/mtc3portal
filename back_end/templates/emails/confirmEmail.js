import { renderEmail } from './emailLayout.js';

export function confirmEmailTemplate({ userName, confirmUrl, userId }) {
  return renderEmail({
    subject: 'Confirm your email — MTC3',
    preheader: 'Confirm your email to access your account.',
    title: 'Confirm your email',
    paragraphs: [`Hi ${userName || 'there'}, confirm your email address to finish setting up your account.`],
    action: { label: 'Confirm email', url: confirmUrl },
    family: 'account', seed: `${userId}:${confirmUrl}`,
  });
}
