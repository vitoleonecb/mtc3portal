import { state } from './state.js';
export class DelayedError extends Error {}
export class Queue {
  constructor(name) { this.name = name; }
  async getJob(id) {
    const job = state.jobs.find(job => job.queue === this.name && job.id === id);
    return job ? { ...job, getState: async () => 'waiting' } : undefined;
  }
  async add(name, data, opts) {
    const existing = opts?.jobId && state.jobs.find(job => job.queue === this.name && job.id === opts.jobId);
    if (existing) return existing;
    const job = { id: opts?.jobId || String(state.jobs.length + 1), queue: this.name, name, data, opts };
    state.jobs.push(job);
    return job;
  }
}
export class Worker {
  constructor(name, handler) { state.workers.set(name, handler); }
}
