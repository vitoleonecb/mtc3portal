import jwt from 'jsonwebtoken';

export async function enqueueEmailConfirmation({ notificationQueue, userId, email, secret }) {
  const confirmToken = jwt.sign(
    { user_id: userId, type: 'email_confirm' },
    secret,
    { expiresIn: '24h' }
  );
  await notificationQueue.add('confirmEmail', { userId, email, confirmToken });
}

export async function resendEmailConfirmationForUser({ connection, notificationQueue, userId, secret }) {
  const [[user]] = await connection.query(
    'SELECT user_id, email, user_type, email_verified FROM users WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (!user || user.user_type === 'guest') return { allowed: false };
  if (user.email_verified) return { allowed: true, alreadyVerified: true };

  await enqueueEmailConfirmation({ notificationQueue, userId: user.user_id, email: user.email, secret });
  return { allowed: true, sent: true };
}
