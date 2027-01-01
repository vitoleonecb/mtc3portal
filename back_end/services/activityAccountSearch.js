import { ActivityInputError } from './activityService.js';

// Lookup live account details separately; never copy search terms into history.
export async function searchActivityAccounts(db, query) {
  if (Object.keys(query).some(key => key !== 'q') || typeof query.q !== 'string') {
    throw new ActivityInputError('Enter an email or username prefix.');
  }
  const term = query.q.trim();
  if (term.length < 2 || term.length > 255 || /[\u0000-\u001f\u007f]/.test(term)) {
    throw new ActivityInputError('Search must contain between 2 and 255 characters.');
  }
  // Treat SQL wildcard characters literally; the only wildcard is our suffix.
  const prefix = term.replace(/[!%_]/g, character => `!${character}`) + '%';
  const [rows] = await db.query(`SELECT CAST(user_id AS CHAR) AS id, username, email, user_type AS userType
    FROM users WHERE email LIKE ? ESCAPE '!' OR username LIKE ? ESCAPE '!'
    ORDER BY (email = ? OR username = ?) DESC, username ASC, user_id ASC LIMIT 11`,
  [prefix, prefix, term, term]);
  return { accounts: rows.slice(0, 10).map(({ id, username, email, userType }) => ({ id, username, email, userType })), hasMore: rows.length > 10 };
}
