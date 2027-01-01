import { activityTransaction } from './activityTransaction.js';
import { recordActivity } from './activityService.js';

export async function verifyAccountEmail(pool, { userId, requestId }) {
  return activityTransaction(pool, async db => {
    const [[user]] = await db.query('SELECT user_id, email_verified, user_type FROM users WHERE user_id = ? FOR UPDATE', [userId]);
    if (!user) return { found: false, changed: false };
    if (user.email_verified) return { found: true, changed: false };
    await db.execute('UPDATE users SET email_verified = TRUE WHERE user_id = ?', [userId]);
    await recordActivity(db, { eventType: 'account.email_verified', actorKind: user.user_type === 'admin' ? 'admin' : user.user_type === 'guest' ? 'guest' : 'user', actorUserId: userId,
      userId, requestId, metadata: { method: 'confirmation_token' } });
    return { found: true, changed: true };
  });
}
