import mysql from '../../node_modules/mysql2/promise.js';
export const pools = [];
export default { ...mysql, createPool(config) {
  if (!['localhost', '127.0.0.1', '::1'].includes(config.host) || config.database !== 'mtc3_dev') throw new Error('Local mtc3_dev required');
  const pool = mysql.createPool(config);
  pools.push(pool);
  return pool;
} };
