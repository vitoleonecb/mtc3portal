// Disposable Redis only; no application DB, AI provider, or notification calls.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Queue, Worker, QueueEvents } from 'bullmq';
import { queueManualAiAnalysis } from '../services/manualAiAnalysis.js';
if (!process.env.ACTIVITY_TEST_REDIS_SOCKET) throw new Error('Disposable Redis socket required');
const connection = { path: process.env.ACTIVITY_TEST_REDIS_SOCKET };
const name = `manual-ai-review-${randomUUID()}`;
const queue = new Queue(name, { connection });
const events = new QueueEvents(name, { connection });
let runs = 0;
const worker = new Worker(name, async () => {
  if (++runs === 1) throw new Error('fixture database outage');
}, { connection });
try {
  await events.waitUntilReady(); await worker.waitUntilReady();
  const args = { promptId: 7, templateId: 4 };
  const first = await queueManualAiAnalysis(queue, args);
  await assert.rejects(first.waitUntilFinished(events, 10000), /fixture database outage/);
  assert.equal(await first.getState(), 'failed');
  await queue.pause();
  const retries = await Promise.all([queueManualAiAnalysis(queue, args), queueManualAiAnalysis(queue, args)]);
  assert.equal(retries[0].id, retries[1].id);
  const done = retries[0].waitUntilFinished(events, 10000);
  await queue.resume(); await done;
  assert.equal(runs, 2);
  const again = await queueManualAiAnalysis(queue, args);
  await again.waitUntilFinished(events, 10000);
  assert.equal(runs, 3);
  console.log('PASS: retained failure retry, concurrent retry deduplication, regeneration after success');
} finally {
  await worker.close(); await events.close(); await queue.obliterate({ force: true }); await queue.close();
}
