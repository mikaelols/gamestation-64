import fs from 'node:fs';
import path from 'node:path';
import { costOf } from './pricing.js';

/**
 * One game-creation run: its settings, event log, usage meter and staging folder. The folder is
 * <root>/.forge/jobs/<id> unless `dir` says otherwise (the eval runner keeps its builds in evals/runs/).
 */
export class Job {
  constructor(id, spec, root, dir = '') {
    this.id = id;
    this.spec = spec;
    this.dir = dir || path.join(root, '.forge', 'jobs', id);
    this.gameDir = path.join(this.dir, 'game');
    fs.mkdirSync(this.gameDir, { recursive: true });

    this.state = 'queued'; // queued | running | done | error | cancelled
    this.startedAt = Date.now();
    this.events = [];
    this.listeners = new Set();
    this.abort = new AbortController();
    this.cost = 0;
    this.usage = {}; // role -> { model, input, output, cacheRead, cacheWrite, cost, calls }
    this.result = null;
    this.error = '';
    this.playtestWaiter = null;
  }

  emit(type, data = {}) {
    const ev = { n: this.events.length, t: Date.now(), type, ...data };
    this.events.push(ev);
    for (const fn of this.listeners) {
      try {
        fn(ev);
      } catch {
        /* a dead socket must not stop the job */
      }
    }
    return ev;
  }

  addUsage(role, model, u = {}) {
    const cost = costOf(model, u);
    const row = (this.usage[role] ||= { model, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, calls: 0 });
    row.input += u.input_tokens || 0;
    row.output += u.output_tokens || 0;
    row.cacheRead += u.cache_read_input_tokens || 0;
    row.cacheWrite += u.cache_creation_input_tokens || 0;
    row.cost += cost;
    row.calls += 1;
    this.cost += cost;
    this.emit('usage', { cost: this.cost, usage: this.usage });
  }

  /** Ask the open dashboard to load the staged game in a hidden frame and report back. */
  requestPlaytest() {
    if (!this.listeners.size) return Promise.resolve({ unavailable: true, note: 'No browser is attached to this job.' });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.playtestWaiter = null;
        resolve({ unavailable: true, note: 'The browser did not answer within 40 seconds.' });
      }, 40000);
      this.playtestWaiter = (report) => {
        clearTimeout(timer);
        this.playtestWaiter = null;
        resolve(report);
      };
      this.emit('playtest-request', { url: `/__forge/${this.id}/index.html` });
    });
  }

  snapshot() {
    return {
      id: this.id,
      state: this.state,
      spec: this.spec,
      startedAt: this.startedAt,
      cost: this.cost,
      usage: this.usage,
      result: this.result,
      error: this.error,
      events: this.events.length,
    };
  }

  save() {
    try {
      fs.writeFileSync(
        path.join(this.dir, 'job.json'),
        JSON.stringify({ ...this.snapshot(), log: this.events.filter((e) => e.type === 'log') }, null, 2),
      );
    } catch {
      /* best effort */
    }
  }
}
