import { acquireBoundedConnection } from './boundedConnection.js';
import mysql from 'mysql2/promise';
import { recordActivity } from './activityService.js';

let pool;
// Observations must not block authentication, retry an external send, or turn
// successful queue acceptance into a reported enqueue error.
export async function bestEffortActivityRecord(event) {
  let connection;
  try {
    pool ??= mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER,
      password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z',
      connectionLimit: 2, waitForConnections: true, queueLimit: 20, connectTimeout: 2000 });
    connection = await acquireBoundedConnection(pool);
    await recordActivity({ execute: (sql, values) => connection.execute({ sql, timeout: 2000 }, values) }, event);
    return true;
  } catch {
    console.error('[activity] history write failed');
    return false;
  } finally { connection?.release(); }
}
export async function closeActivityRecorderPool() { await pool?.end(); pool = undefined; }
