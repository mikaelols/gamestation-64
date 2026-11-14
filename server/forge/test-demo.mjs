// Offline test of demo mode: runs the scripted pipeline once per quality tier (no browser, no API,
// a temp folder) and checks that its simulated bill is believable. Every role is priced with the
// model in MODELS, and every simulated cost sits inside the estimate the dashboard shows for that
// tier, so a change of model, price or tier cannot leave the demo telling a different story.
//   npm run test:forge
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Job } from './job.js';
import { runDemo } from './demo.js';
import { TIERS, MODELS } from './pricing.js';

// the demo paces itself with timers: let them fire at once
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, _ms, ...args) => realTimeout(fn, 0, ...args);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-demo-'));
const inside = (value, [lo, hi]) => value >= lo && value <= hi;
const dollars = (n) => `$${n.toFixed(2)}`;
const summary = [];

try {
  for (const [key, tier] of Object.entries(TIERS)) {
    const spec = {
      mode: 'demo', title: '', idea: 'A ghost collects candy in a haunted mall.', genre: 'Arcade', style: 'Surprise me', players: '1',
      difficulty: 'normal', length: 'medium', devices: ['keyboard'], boosters: ['sound', 'juice', 'highscore'], shell: 'auto', tier: key,
    };
    const job = new Job(`demo-${key}`, spec, root);
    const meta = await runDemo(job); // no browser is attached, so the playtest is skipped
    assert.ok(meta.title && meta.files.includes('main.js') && meta.files.includes('index.html'), `${key}: a game comes out`);

    const { director, builders } = job.usage;
    assert.equal(director.model, MODELS.director, `${key}: the Director is priced as the Director model`);
    assert.equal(builders.model, MODELS.builder, `${key}: the builders are priced as the builder model`);
    const shown = job.events.filter((e) => e.type === 'agent' && e.model).map((e) => e.model);
    assert.ok(shown.includes(MODELS.director) && shown.includes(MODELS.builder), `${key}: the dashboard is told both models`);

    const where = (what, cost, range) => `${key}: simulated ${what} ${dollars(cost)} is outside the estimate ${dollars(range[0])} to ${dollars(range[1])}. Retune SIM in demo.js or the tier in pricing.js.`;
    assert.ok(inside(director.cost, tier.split.director), where('Director', director.cost, tier.split.director));
    assert.ok(inside(builders.cost, tier.split.builders), where('builders', builders.cost, tier.split.builders));
    assert.ok(inside(job.cost, tier.usd), where('total', job.cost, tier.usd));
    assert.ok(job.cost < tier.budgetUsd, `${key}: a smooth run stays under the spending cap`);
    summary.push(`${key} ${dollars(job.cost)}`);
  }
} finally {
  globalThis.setTimeout = realTimeout;
  fs.rmSync(root, { recursive: true, force: true });
}

console.log(`forge demo OK  (simulated bills: ${summary.join(', ')})`);
