import test from 'node:test';
import assert from 'node:assert/strict';
import { queueManualAiAnalysis } from '../services/manualAiAnalysis.js';

test('manual analysis retries retained failures rather than adding a duplicate failed ID', async () => {
  let retried = 0;
  const job = { getState: async () => 'failed', retry: async state => { assert.equal(state, 'failed'); retried++; } };
  const queue = { getJob: async id => { assert.equal(id, 'manual-ai-7'); return job; }, add: () => assert.fail('must retry the failed job') };
  assert.equal(await queueManualAiAnalysis(queue, { promptId: '7', templateId: 4 }), job);
  assert.equal(retried, 1);
});

test('concurrent manual retries reuse the job already queued by another request', async () => {
  let calls = 0;
  const waiting = { getState: async () => 'waiting' };
  const failed = { getState: async () => 'failed', retry: async () => { throw new Error('not failed anymore'); } };
  const queue = { getJob: async () => ++calls === 1 ? failed : waiting };
  assert.equal(await queueManualAiAnalysis(queue, { promptId: 7, templateId: 4 }), waiting);
});

test('a failed retry is surfaced instead of reporting false queue acceptance', async () => {
  const failed = { getState: async () => 'failed', retry: async () => { throw new Error('redis unavailable'); } };
  await assert.rejects(queueManualAiAnalysis({ getJob: async () => failed }, { promptId: 7, templateId: 4 }), /redis unavailable/);
});
