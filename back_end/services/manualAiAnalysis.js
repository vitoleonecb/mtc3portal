// Keep one queued/running job per prompt, but allow an admin to recover a
// retained failure. BullMQ retries atomically; concurrent retry requests reuse
// the job that the first request already moved back to waiting.
export async function queueManualAiAnalysis(queue, { promptId, templateId }) {
  const jobId = `manual-ai-${Number(promptId)}`;
  const existing = await queue.getJob(jobId);
  if (existing && await existing.getState() === 'failed') {
    try {
      await existing.retry('failed');
      return existing;
    } catch (error) {
      const current = await queue.getJob(jobId);
      if (current) {
        const state = await current.getState();
        if (['waiting', 'active', 'delayed', 'prioritized', 'waiting-children'].includes(state)) return current;
        throw error;
      }
      // The competing retry may already have completed and been removed.
      return existing;
    }
  }
  return queue.add('analyzePrompt', { promptId: Number(promptId), templateId: Number(templateId) },
    { jobId, removeOnComplete: true });
}
