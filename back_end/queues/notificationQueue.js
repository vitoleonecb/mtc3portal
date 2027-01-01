import { enqueueNotification } from '../services/notificationActivity.js';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const connection = new IORedis({ maxRetriesPerRequest: null });

class NotificationQueue extends Queue {
  async add(name, data, opts) {
    return enqueueNotification({ name, data, opts,
      disabled: process.env.DISABLE_NOTIFICATION_JOBS === 'true',
      enqueue: (jobName, payload, options) => super.add(jobName, payload, options),
    });
  }
}

const notificationQueue = new NotificationQueue('notificationQueue', { connection });

export default notificationQueue;
