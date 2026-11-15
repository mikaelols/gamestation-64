// Offline test of demo mode: runs the scripted pipeline once per quality tier (no API, a temp
// folder) and checks that its simulated bill is believable. Every role is priced with the model in
// MODELS, and every simulated cost sits inside the estimate the dashboard shows for that tier, so a
// change of model, price or tier cannot leave the demo telling a different story. The game that
// comes out must be a real kit game from a template that passes the static check.
//   npm run test:forge
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Job } from './job.js';
import { runDemo, demoTemplate } from './demo.js';
import { installGame } from './install.js';
import { TIERS, MODELS } from './pricing.js';
import { checkProject } from './checks.js';
import { ENGINE, listTemplates } from './engine.js';

// the demo paces itself with timers: let them fire at once
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, _ms, ...args) => realTimeout(fn, 0, ...args);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-demo-'));
fs.mkdirSync(path.join(root, 'public', 'games'), { recursive: true });
const inside = (value, [lo, hi]) => value >= lo && value <= hi;
const dollars = (n) => `$${n.toFixed(2)}`;
const summary = [];

try {
  for (const [key, tier] of Object.entries(TIERS)) {
    const spec = {
      mode: 'demo', title: '', idea: 'A ghost collects candy in a haunted mall.', genre: 'Arcade', style: 'Surprise me', players: '1',
      difficulty: 'normal', length: 'quick', devices: ['keyboard'], boosters: ['sound', 'juice', 'highscore'], shell: 'auto', tier: key,
    };
    const job = new Job(`demo-${key}`, spec, root);
    // runner: null means "no browser on this machine": the test play falls back to the dashboard, and none is attached here
    const meta = await runDemo(job, { runner: null });
    assert.ok(meta.title && meta.files.includes('main.js') && meta.files.includes('index.html'), `${key}: a game comes out`);
    assert.ok(meta.files.includes(`kit/${ENGINE.file}`) && meta.files.includes('bot.js') && meta.files.includes('tuning.json'), `${key}: it is a kit game with its own engine and test bot`);
    assert.equal(meta.build.template, 'single-screen', `${key}: an arcade idea starts from the single-screen template`);
    assert.ok(checkProject(job.gameDir).ok, `${key}: the themed template passes the static check`);
    const tuning = JSON.parse(fs.readFileSync(path.join(job.gameDir, 'tuning.json'), 'utf8'));
    assert.equal(tuning.title, meta.title, `${key}: the game carries the cartridge's title`);
    assert.equal(tuning.round.seconds, 45, `${key}: a quick session is a 45-second round`);

    const { director, engineer } = job.usage;
    assert.equal(director.model, MODELS.director, `${key}: the Director is priced as the Director model`);
    assert.equal(engineer.model, MODELS.engineer, `${key}: the engineer is priced as the engineer model`);
    const shown = job.events.filter((e) => e.type === 'agent' && e.model).map((e) => e.model);
    assert.ok(shown.includes(MODELS.director) && shown.includes(MODELS.engineer), `${key}: the dashboard is told both models`);
    const phases = job.events.filter((e) => e.type === 'phase').map((e) => e.phase);
    assert.deepEqual(phases, ['plan', 'delegate', 'build', 'review', 'playtest', 'press'], `${key}: the dashboard gets every phase, in order`);
    assert.ok(job.events.filter((e) => e.type === 'agent' && e.id !== 'director' && e.state === 'done').length >= 4, `${key}: every part is reported ready`);

    const where = (what, cost, range) => `${key}: simulated ${what} ${dollars(cost)} is outside the estimate ${dollars(range[0])} to ${dollars(range[1])}. Retune SIM in demo.js or the tier in pricing.js.`;
    assert.ok(inside(director.cost, tier.split.director), where('Director', director.cost, tier.split.director));
    assert.ok(inside(engineer.cost, tier.split.engineer), where('engineer', engineer.cost, tier.split.engineer));
    assert.ok(inside(job.cost, tier.usd), where('total', job.cost, tier.usd));
    assert.ok(job.cost < tier.budgetUsd, `${key}: a smooth run stays under the spending cap`);
    summary.push(`${key} ${dollars(job.cost)}`);

    if (key === 'standard') {
      const installed = installGame(job, meta, root);
      const json = JSON.parse(fs.readFileSync(path.join(root, 'public', 'games', installed.slug, 'game.json'), 'utf8'));
      assert.equal(json.forge.mode, 'demo');
      assert.equal(json.forge.template, 'single-screen', 'the installed demo game records its template');
      assert.equal(json.forge.aiMade.code, false, 'and that no model wrote it');
    }
  }

  // the demo picks the template from the idea, among the templates that exist
  const have = listTemplates().map((t) => t.name);
  const pick = (idea, genre = 'Surprise me') => demoTemplate({ idea, genre });
  assert.equal(pick('An isometric garden where a gnome gathers mushrooms'), 'isometric');
  assert.equal(pick('Catch the falling stars'), 'single-screen');
  if (have.includes('side-scroller')) assert.equal(pick('A frog that jumps across platforms'), 'side-scroller');
  if (have.includes('grid-puzzle')) assert.equal(pick('Anything', 'Puzzle'), 'grid-puzzle');
  if (have.includes('top-down')) assert.equal(pick('Explore a dungeon maze'), 'top-down');
} finally {
  globalThis.setTimeout = realTimeout;
  fs.rmSync(root, { recursive: true, force: true });
}

console.log(`forge demo OK  (simulated bills: ${summary.join(', ')})`);
