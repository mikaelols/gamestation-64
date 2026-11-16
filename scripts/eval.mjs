// The eval runner's command line (docs/QUALITY.md, phase 0). The briefs, the rubric and the
// results table are in evals/; the code is server/forge/eval.js.
//
//   npm run eval -- --dry                        what the baseline would cost; nothing is built
//   npm run eval                                 the baseline, live (needs ANTHROPIC_API_KEY; asks first)
//   npm run eval -- --yes                        the same, without asking
//   npm run eval -- --demo --suite smoke         demo mode: template games and a simulated bill, free
//   npm run eval -- --suite fixed                another suite from evals/suites.json
//   npm run eval -- --briefs a,b --director claude-fable-5-2
//   npm run eval -- --no-pitch                   skip the pitch step (the Director gets the idea only)
//   npm run eval -- --label "after the new isometric playbook"
//   npm run eval -- --play <run>/<build>         serve one eval game at a local address, to play and score it
//   npm run eval -- --list                       the briefs and suites
//   npm run eval -- --table                      rebuild the results table (after you fill in scores.json)
//
// Live runs write evals/results/ (committed: one result file per pipeline version and suite, and
// RESULTS.md); demo runs write evals/runs/demo-results/. Every run's builds are in evals/runs/<run>/
// (not committed). Nothing is installed on the shelf and the wallet in .forge/ is not touched.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { planBuilds, loadBriefs, estimateText, runEval, writeResultsTable } from '../server/forge/eval.js';
import { createRunner, RunnerUnavailable, serveDir } from '../server/forge/runner/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evalsDir = path.join(root, 'evals');
const runsDir = path.join(evalsDir, 'runs');
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : '';
};

if (flag('list')) {
  const briefs = loadBriefs(evalsDir);
  for (const set of ['fixed', 'held-back']) {
    console.log(`\n${set}:`);
    for (const b of briefs.values()) if (b.set === set) console.log(`  ${b.id.padEnd(24)} ${b.spec.tier.padEnd(9)} ${b.covers.join(', ')}`);
  }
  const suites = JSON.parse(fs.readFileSync(path.join(evalsDir, 'suites.json'), 'utf8')).suites;
  console.log('\nsuites:');
  for (const [name, s] of Object.entries(suites)) console.log(`  ${name.padEnd(10)} ${s.label}`);
  process.exit(0);
}

if (flag('play')) {
  const target = value('play');
  const dir = path.join(runsDir, target, 'game');
  if (!target || !fs.existsSync(path.join(dir, 'index.html'))) {
    console.error(`No eval game at evals/runs/${target || '<run>/<build>'}/game. The run folders are listed in evals/runs/.`);
    process.exit(2);
  }
  const server = await serveDir(dir);
  console.log(`Playing ${target}: open ${server.url}/index.html  (Ctrl+C to stop)`);
  await new Promise(() => {});
}

if (flag('table')) {
  // after you fill in a run's scores.json: rebuild the results table from the result files
  const dir = flag('demo') ? path.join(runsDir, 'demo-results') : path.join(evalsDir, 'results');
  writeResultsTable(dir);
  console.log(`Rewrote ${path.relative(root, path.join(dir, 'RESULTS.md'))}`);
  process.exit(0);
}

const suite = value('suite') || 'baseline';
const ids = value('briefs') ? value('briefs').split(',').map((s) => s.trim()).filter(Boolean) : null;
const director = value('director');
let builds;
try {
  builds = planBuilds(evalsDir, { suite, ids, director });
} catch (err) {
  console.error(err.message);
  process.exit(2);
}
const mode = flag('demo') ? 'demo' : 'live';
const name = ids ? 'custom' : suite;

if (flag('dry')) {
  console.log(estimateText(builds, `Dry run of "${name}"`));
  console.log(`\nBuilds: ${builds.map((b) => b.key).join(', ')}`);
  console.log('Nothing was built and nothing was spent.');
  process.exit(0);
}

const env = { ...loadEnv('development', root, ''), ...process.env };
if (mode === 'live' && !(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN)) {
  console.error('No ANTHROPIC_API_KEY in .env.local, so a live eval run cannot start.');
  console.error('Add the key and run this again, or try:  npm run eval -- --dry   (the cost)   npm run eval -- --demo --suite smoke   (the runner, free)');
  process.exit(1);
}

if (mode === 'live') {
  console.log(estimateText(builds, `Live run of "${name}"`));
  if (!flag('yes')) {
    if (!process.stdin.isTTY) {
      console.error('\nThis spends real money. Run it again with --yes to go ahead.');
      process.exit(1);
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await rl.question('\nStart it? This spends real money from your API credits. [y/N] ')).trim().toLowerCase();
    rl.close();
    if (answer !== 'y' && answer !== 'yes') {
      console.log('Nothing was started.');
      process.exit(0);
    }
  }
}

let runner = null;
try {
  runner = await createRunner();
} catch (err) {
  if (!(err instanceof RunnerUnavailable)) throw err;
  if (mode === 'live') {
    console.error(`No headless browser could be started (${err.message}). A live eval needs the gates: install Edge or Chrome, or set its path.`);
    process.exit(1);
  }
  console.log(`No headless browser (${err.message}): demo builds get the static check only.`);
}

const resultsDir = value('results') ? path.resolve(value('results')) : mode === 'live' ? path.join(evalsDir, 'results') : path.join(runsDir, 'demo-results');
let code = 0;
try {
  const { runDir, resultFile, run } = await runEval({ builds, runsDir, resultsDir, mode, env, runner, suite: name, label: value('label'), repoRoot: root, pitch: !flag('no-pitch'), log: (t) => console.log(t) });
  const total = run.results.reduce((a, r) => a + r.cost, 0);
  console.log(`\nDone: ${run.results.filter((r) => r.shipped).length} of ${run.results.length} shipped, $${total.toFixed(2)}${mode === 'demo' ? ' (simulated)' : ''}.`);
  console.log(`Run folder:    ${path.relative(root, runDir)}  (report.md, score-sheet.md, every build)`);
  console.log(`Results table: ${path.relative(root, path.join(resultsDir, 'RESULTS.md'))}  (from ${path.relative(root, resultFile)})`);
} catch (err) {
  console.error(err?.message || err);
  code = 1;
} finally {
  if (runner) await runner.close().catch(() => {});
}
process.exit(code);
