import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis({ maxRetriesPerRequest: null });

// Admin-requested prompt analysis runs asynchronously in this queue.
const aiAnalysisQueue = new Queue('aiAnalysisQueue', { connection });

export default aiAnalysisQueue;
