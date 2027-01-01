import mysql from '../../node_modules/mysql2/promise.js';
// All production pools are redirected into the explicitly created fixture DB.
export const pools = [];
export default { ...mysql, createPool(config) {
  if (!process.env.ACTIVITY_TEST_SOCKET || !/^activity_journey_[a-f0-9]+$/.test(process.env.ACTIVITY_TEST_DATABASE || '')) throw new Error('Disposable database required');
  const pool = mysql.createPool({ ...config, host: undefined, socketPath: process.env.ACTIVITY_TEST_SOCKET,
    user: 'root', password: '', database: process.env.ACTIVITY_TEST_DATABASE });
  pools.push(pool);
  return pool;
} };
