import IORedis from '../../node_modules/ioredis/built/index.js';
export const clients = [];
export default class FixtureRedis extends IORedis {
  constructor(options = {}) {
    if (!process.env.ACTIVITY_TEST_REDIS_SOCKET) throw new Error('Disposable Redis socket required');
    super({ ...options, path: process.env.ACTIVITY_TEST_REDIS_SOCKET });
    clients.push(this);
  }
}
