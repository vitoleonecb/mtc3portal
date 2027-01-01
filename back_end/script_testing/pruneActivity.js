// Run daily from back_end. Does not import app.js or start queues/workers.
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { pruneActivity } from '../services/activityService.js';
dotenv.config({ path: new URL('../.env', import.meta.url).pathname });
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE, timezone: 'Z' });
try {
  const result = await pruneActivity(db);
  console.log(JSON.stringify({ task: 'activity-retention', ...result }));
  if (result.batchLimitReached) process.exitCode = 2;
} catch {
  console.error('Activity retention failed; inspect database availability and migration status.');
  process.exitCode = 1;
} finally { await db.end(); }
