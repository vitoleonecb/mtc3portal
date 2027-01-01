import { state } from './state.js';
export class Queue {
  constructor(name) { this.name = name; }
  async add(name, data, opts) {
    const job = { id: String(state.jobs.length + 1), queue: this.name, name, data, opts };
    state.jobs.push(job);
    return job;
  }
}
export class Worker {
  constructor(name, handler) { state.workers.set(name, handler); }
}
