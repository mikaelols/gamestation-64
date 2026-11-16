// The eval runner (docs/QUALITY.md, phase 0 and "Evals: how we know it is better"). It builds the
// briefs of evals/ through the same pipeline the dashboard uses, outside the browser, one at a time:
// the pitch, then runLive() (or runDemo() in demo mode) with the real headless runner for the gates.
//
// What it never does: install a game on the shelf (public/games/), touch the player's wallet or the
// spending ledger in .forge/, or make label artwork. Every build lives in evals/runs/<run>/<build>/
// (design.md, plan.md, brief.json, game/, qa/ with the screenshots, job.json, result.json).
//
// Per build it records what the plan asks: gates passed, cost, minutes, fix rounds (change rounds
// and rejected hand-overs), the game folder and the screenshots. Rubric scores and defects stay
// empty until the judge (phase 3) or you fill them in. Per run it writes run.json, report.md (with
// the failures ranked), a score sheet for five games, and a result file in the results folder,
// from which the results table (RESULTS.md) is regenerated: one row per pipeline version, suite
// and Director.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Job } from './job.js';
import { runLive } from './live.js';
import { runDemo } from './demo.js';
import { makePitch } from './draft.js';
import { cleanSpec } from './options.js';
import { MODELS, PRICES, TIERS, DEFAULT_CREDITS_USD, costOf } from './pricing.js';
import { PLAN } from './plan.js';

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const money = (n) => `$${n.toFixed(2)}`;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const modelName = (m) => String(m || '').replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/^./, (c) => c.toUpperCase());

// ---------- the set ----------

/** Every brief, fixed and held back, by id. */
export function loadBriefs(evalsDir) {
  const out = new Map();
  for (const [file, set] of [['fixed.json', 'fixed'], ['held-back.json', 'held-back']]) {
    const data = read(path.join(evalsDir, 'briefs', file));
    for (const b of data.briefs) {
      if (out.has(b.id)) throw new Error(`evals: the brief id "${b.id}" is used twice.`);
      out.set(b.id, { ...b, set, setVersion: data.version });
    }
  }
  return out;
}

/**
 * The builds of a run, in order: [{ key, brief, directorModel }]. `directorModel` is empty for the
 * pipeline's own Director. `suite` names one in evals/suites.json; `ids` (a list) overrides its briefs.
 */
export function planBuilds(evalsDir, { suite = 'baseline', ids = null, director = '' } = {}) {
  const briefs = loadBriefs(evalsDir);
  const suites = read(path.join(evalsDir, 'suites.json')).suites;
  const s = suites[suite];
  if (!s && !ids) throw new Error(`There is no suite "${suite}". Suites: ${Object.keys(suites).join(', ')}.`);
  const pick = (list) => {
    if (list === 'fixed' || list === 'held-back') return [...briefs.values()].filter((b) => b.set === list).map((b) => b.id);
    return list;
  };
  const main = ids || pick(s.briefs);
  const builds = [];
  const add = (id, model) => {
    const brief = briefs.get(id);
    if (!brief) throw new Error(`There is no brief "${id}" in evals/briefs.`);
    const own = !model || model === MODELS.director;
    builds.push({ key: own ? id : `${id}--${model.replace(/^claude-/, '')}`, brief, directorModel: own ? '' : model });
  };
  for (const id of main) add(id, director);
  if (!ids && !director && s.alsoWith) for (const id of s.alsoWith.briefs) add(id, s.alsoWith.director);
  for (const b of builds) if (b.directorModel && !PRICES[b.directorModel]) throw new Error(`No price row for ${b.directorModel} in server/forge/pricing.js.`);
  return builds;
}

// ---------- the dry run ----------

/** How much dearer a Director model is than the pipeline's own, by its input and output prices. */
function directorFactor(model) {
  if (!model) return 1;
  const a = PRICES[model];
  const b = PRICES[MODELS.director];
  return (a.input + a.output) / (b.input + b.output);
}

/**
 * What a run would cost, from the estimates in pricing.js (TIERS[tier].split, the pitch writer's
 * usual tokens) before any money is spent. Eval builds make no label artwork.
 */
export function estimate(builds) {
  const pitch = costOf(MODELS.pitch, PLAN.assumptions.pitchUsage);
  const rows = builds.map((b) => {
    const t = TIERS[b.brief.spec.tier] || TIERS.standard;
    const f = directorFactor(b.directorModel);
    const low = pitch + t.split.director[0] * f + t.split.engineer[0];
    const high = pitch + t.split.director[1] * f + t.split.engineer[1];
    return { key: b.key, tier: t.label, director: b.directorModel || MODELS.director, low, high, typical: (low + high) / 2, ceiling: pitch + t.budgetUsd, minutes: t.minutes };
  });
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  return {
    rows,
    low: sum('low'),
    typical: sum('typical'),
    high: sum('high'),
    ceiling: sum('ceiling'),
    minutes: [rows.reduce((a, r) => a + r.minutes[0], 0), rows.reduce((a, r) => a + r.minutes[1], 0)],
    credits: DEFAULT_CREDITS_USD,
    pitch,
  };
}

export function estimateText(builds, title = 'Eval run') {
  const e = estimate(builds);
  const groups = new Map();
  for (const r of e.rows) {
    const k = `${r.tier} with ${modelName(r.director)} as Director`;
    const g = groups.get(k) || { n: 0, low: 0, high: 0, typical: 0 };
    g.n += 1;
    g.low += r.low;
    g.high += r.high;
    g.typical += r.typical;
    groups.set(k, g);
  }
  return [
    `${title}: ${builds.length} builds, run one at a time`,
    ...[...groups].map(([k, g]) => `  ${String(g.n).padStart(2)} x ${k}: ${money(g.low)} to ${money(g.high)} (typical ${money(g.typical)})`),
    `  Estimated total: ${money(e.low)} to ${money(e.high)}, typical ${money(e.typical)}, about ${Math.round((e.typical / e.credits) * 100)}% of the $${e.credits} monthly credits`,
    `  Hard ceiling, if every build ran into its spending cap: ${money(e.ceiling)}`,
    `  Time: about ${Math.round(e.minutes[0] / 60 * 10) / 10} to ${Math.round(e.minutes[1] / 60 * 10) / 10} hours`,
    '  From server/forge/pricing.js estimates (a pitch, the Director and the engineer per build; no label artwork).',
    '  They assume prompt caching works on the engineer\'s conversation: without it a build can cost three times as much, and the spending cap stops it.',
  ].join('\n');
}

// ---------- the pipeline version ----------

/** Which pipeline a run measured: the QUALITY.md version, and the commit (with "+" when the tree had changes). */
export function pipelineVersion(repoRoot) {
  let quality = 0;
  try {
    quality = Number((fs.readFileSync(path.join(repoRoot, 'docs', 'QUALITY.md'), 'utf8').match(/Version (\d+),/) || [])[1]) || 0;
  } catch {
    /* no plan */
  }
  let commit = '';
  let dirty = false;
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    dirty = !!execFileSync('git', ['status', '--porcelain', '--', 'server', 'package.json', 'package-lock.json'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    /* not a git checkout */
  }
  return { quality, commit, dirty, label: `v${quality}${commit ? ` (${commit}${dirty ? '+' : ''})` : ''}` };
}

// ---------- one build ----------

function failureKind(message) {
  const m = String(message || '');
  if (/Budget reached/i.test(m)) return 'spending cap';
  if (/does not pass its test play|static check fails|Static check failed|test play failed/i.test(m)) return 'gates';
  if (/declined/i.test(m)) return 'refusal';
  if (/pitch writer/i.test(m)) return 'pitch';
  if (/Director (ran out of turns|stopped|kept running out of room)/i.test(m)) return 'director';
  return 'error';
}

function listPngs(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  } catch {
    return [];
  }
}

async function runBuild(b, { runDir, mode, env, client, runner, pitch, log }) {
  const dir = path.join(runDir, b.key);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  const spec = cleanSpec({ ...b.brief.spec }, mode === 'demo' ? 'demo' : 'live');
  const started = Date.now();
  let pitchCost = 0;
  let meta = null;
  let error = '';
  const job = new Job(b.key, spec, '', dir);
  job.state = 'running';
  // no dashboard is attached: the playtest fallback answers at once instead of waiting for one
  job.requestPlaytest = async () => ({ unavailable: true, note: 'the eval runner has no dashboard attached' });
  const emit = job.emit.bind(job);
  job.emit = (type, data = {}) => {
    if (type === 'log' && data.level === 'warn') log(`    ${data.who}: ${String(data.text).split('\n')[0].slice(0, 200)}`);
    return emit(type, data);
  };
  try {
    if (pitch) {
      // the preview step the player sees first: the Director designs the pitch they approved
      const made = await makePitch(spec, { env, client });
      pitchCost = made.cost;
      spec.pitch = made.pitch;
      spec.aiLabel = false;
      fs.writeFileSync(path.join(dir, 'pitch.json'), JSON.stringify(made.pitch, null, 2));
    }
    meta = mode === 'demo' ? await runDemo(job, { runner }) : await runLive(job, { env, client, runner, directorModel: b.directorModel });
    job.state = 'done';
  } catch (err) {
    error = String(err?.message || err);
    job.state = 'error';
    job.error = error;
  } finally {
    job.save();
  }
  const minutes = (Date.now() - started) / 60000;
  const qaDir = path.join(dir, 'qa');
  let report = null;
  try {
    report = read(path.join(qaDir, 'report.json'));
  } catch {
    /* the gates never ran in full */
  }
  let brief = {};
  try {
    brief = read(path.join(dir, 'brief.json'));
  } catch {
    /* demo mode writes none */
  }
  const gates = report ? Object.fromEntries(report.gates.map((g) => [g.id, g.status])) : meta?.build?.qa?.gates || null;
  const statuses = gates ? Object.values(gates) : [];
  const usage = Object.fromEntries(Object.entries(job.usage).map(([role, u]) => [role, { model: u.model, cost: Math.round(u.cost * 10000) / 10000, calls: u.calls, input: u.input, output: u.output, cacheRead: u.cacheRead, cacheWrite: u.cacheWrite }]));
  const rejected = job.events.filter((e) => e.type === 'log' && /^Hand-over not accepted/.test(e.text || '')).length;
  const result = {
    key: b.key,
    brief: b.brief.id,
    set: b.brief.set,
    tier: spec.tier,
    covers: b.brief.covers,
    mode,
    simulated: mode === 'demo',
    director: b.directorModel || MODELS.director,
    shipped: !!meta && !error,
    error,
    failure: error ? failureKind(error) : '',
    title: meta?.title || spec.pitch?.title || '',
    template: meta?.build?.template || brief.template || '',
    movement: brief.movement || '',
    gates,
    gatesPassed: statuses.filter((s) => s === 'pass').length,
    gatesRun: statuses.filter((s) => s !== 'skip').length,
    failedGates: report ? report.gates.filter((g) => g.status === 'fail').map((g) => ({ id: g.id, detail: String(g.detail || '').split('\n')[0].slice(0, 200) })) : [],
    warnGates: report ? report.gates.filter((g) => g.status === 'warn').map((g) => g.id) : [],
    cost: Math.round((job.cost + pitchCost) * 10000) / 10000,
    costPitch: Math.round(pitchCost * 10000) / 10000,
    usage,
    budgetUsd: spec.budgetUsd,
    minutes: Math.round(minutes * 100) / 100,
    engineerTurns: meta?.build?.engineerTurns ?? null,
    changeRounds: meta?.build?.changeRounds ?? (mode === 'demo' ? 0 : null),
    rejectedHandovers: rejected,
    notBuilt: meta?.build?.notBuilt || [],
    folder: b.key,
    game: fs.existsSync(path.join(dir, 'game', 'index.html')) ? `${b.key}/game` : '',
    screenshots: listPngs(qaDir).map((f) => `${b.key}/qa/${f}`),
    scores: null, // the judge's rubric scores (phase 3)
    defects: null, // by severity, from the judge (phase 3)
    assetFailures: null, // the asset gate arrives in phase 2
  };
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2));
  return result;
}

// ---------- a run ----------

/** The real failures of a run, ranked: how builds ended, failed gates, rejected hand-overs, then warnings. */
export function rankFailures(results) {
  const counts = new Map();
  const bump = (key, build, detail) => {
    const row = counts.get(key) || { failure: key, count: 0, builds: [], example: '' };
    row.count += 1;
    row.builds.push(build);
    if (!row.example && detail) row.example = detail;
    counts.set(key, row);
  };
  for (const r of results) {
    if (r.failure) bump(`build failed: ${r.failure}`, r.key, r.error.split('\n')[0].slice(0, 200));
    for (const g of r.failedGates) bump(`gate failed: ${g.id}`, r.key, g.detail);
    for (const g of r.warnGates) bump(`gate warning: ${g}`, r.key, '');
    if (r.rejectedHandovers) bump('hand-over rejected by the gates at least once', r.key, `${r.rejectedHandovers} time(s)`);
    if (r.notBuilt.length) bump('the engineer left part of the design unbuilt', r.key, r.notBuilt.join('; ').slice(0, 200));
  }
  // what stopped a build first, then failed gates, then the softer signs; the most common first within each
  const weight = (f) => ['build failed', 'gate failed', 'hand-over', 'the engineer', 'gate warning'].findIndex((p) => f.failure.startsWith(p));
  return [...counts.values()].sort((a, b) => weight(a) - weight(b) || b.count - a.count || a.failure.localeCompare(b.failure));
}

/** One group of builds: the numbers a results row shows. */
function summarise(results) {
  const shipped = results.filter((r) => r.shipped);
  const withGates = results.filter((r) => r.gatesRun);
  return {
    builds: results.length,
    shipped: shipped.length,
    allGates: results.filter((r) => r.shipped && r.gatesRun && !r.failedGates.length).length,
    gatesPassed: withGates.reduce((a, r) => a + r.gatesPassed, 0),
    gatesRun: withGates.reduce((a, r) => a + r.gatesRun, 0),
    cost: results.reduce((a, r) => a + r.cost, 0),
    meanCost: mean(results.map((r) => r.cost)),
    meanMinutes: mean(results.map((r) => r.minutes)),
    changeRounds: results.reduce((a, r) => a + (r.changeRounds || 0), 0),
    rejectedHandovers: results.reduce((a, r) => a + r.rejectedHandovers, 0),
  };
}

/** Five shipped builds for you to score, spread over templates and briefs. */
function pickForScoring(results, n = 5) {
  const pool = results.filter((r) => r.shipped && r.game);
  const out = [];
  const seen = new Set();
  for (const r of pool) if (out.length < n && !seen.has(r.template)) out.push(r), seen.add(r.template);
  for (const r of pool) if (out.length < n && !out.includes(r)) out.push(r);
  return out;
}

function scoreSheet(run, picks) {
  const blocks = picks.map((r) => [
    `## ${r.title || r.key}  (build: ${r.key}, brief: ${r.brief}, tier: ${r.tier})`,
    '',
    `Play it: \`npm run eval -- --play ${run.id}/${r.key}\``,
    '',
    '| | Score | A few words |',
    '| --- | --- | --- |',
    '| **Fun** | | |',
    '| Controls and feel | | |',
    '| Look | | |',
    '| Sound | | |',
    '| Faithful to the idea | | |',
    '| Depth and pacing | | |',
    '| Polish | | |',
    '',
    '**Would you play it again?** yes / maybe / no',
    '',
    '**What annoyed you:**',
    '',
    '-',
    '',
    '**The brief\'s own check** (see `tests` in evals/briefs): met / partly / missed. Why:',
    '',
  ].join('\n'));
  return [
    `# Score sheet: ${run.id}`,
    '',
    `Five games of this run (${run.mode}${run.mode === 'demo' ? ': template games, not real builds' : ''}). The criteria are in evals/rubric.md. When done, put the numbers into scores.json next to this file.`,
    '',
    picks.length ? blocks.join('\n---\n\n') : 'No build of this run shipped, so there is nothing to score.',
    '',
  ].join('\n');
}

/**
 * Run builds and write everything down. Options:
 *   builds       from planBuilds()
 *   runsDir      where run folders go (evals/runs)
 *   resultsDir   where the result file and RESULTS.md go
 *   mode         'live' | 'demo' | 'scripted' (live with a test client)
 *   env, client, runner   passed to the pipeline; `runner` is shared by every build
 *   suite, label, repoRoot, pitch (default true), log
 */
export async function runEval({ builds, runsDir, resultsDir, mode = 'live', env = {}, client, runner, suite = 'custom', label = '', repoRoot = process.cwd(), pitch = true, log = () => {}, now = new Date() }) {
  if (mode === 'live' && !client && !(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN)) throw new Error('No ANTHROPIC_API_KEY: a live eval run cannot start. Use --demo or --dry.');
  const stamp = now.toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '');
  const id = `${stamp}-${suite}-${mode}`;
  const runDir = path.join(runsDir, id);
  fs.mkdirSync(runDir, { recursive: true });
  const pipeline = pipelineVersion(repoRoot);
  const run = {
    id,
    label,
    suite,
    mode,
    pipeline,
    evalSet: { fixed: read(path.join(repoRoot, 'evals', 'briefs', 'fixed.json')).version, heldBack: read(path.join(repoRoot, 'evals', 'briefs', 'held-back.json')).version },
    models: { ...MODELS },
    startedAt: now.toISOString(),
    finishedAt: '',
    estimate: { typical: Math.round(estimate(builds).typical * 100) / 100 },
    results: [],
  };
  const save = () => fs.writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(run, null, 2));
  save();
  for (const [i, b] of builds.entries()) {
    log(`[${i + 1}/${builds.length}] ${b.key} (${b.brief.spec.tier}${b.directorModel ? `, Director ${b.directorModel}` : ''})`);
    const r = await runBuild(b, { runDir, mode, env, client, runner, pitch, log });
    log(`    ${r.shipped ? 'shipped' : `FAILED (${r.failure})`}: gates ${r.gatesPassed}/${r.gatesRun}, ${money(r.cost)}${r.simulated ? ' simulated' : ''}, ${r.minutes.toFixed(1)} min${r.error ? `\n    ${r.error.split('\n')[0].slice(0, 160)}` : ''}`);
    run.results.push(r);
    save(); // a run cut short keeps what it built
  }
  run.finishedAt = new Date().toISOString();
  run.failures = rankFailures(run.results);
  const directors = [...new Set(run.results.map((r) => r.director))];
  run.groups = directors.map((d) => ({ director: d, ...summarise(run.results.filter((r) => r.director === d)) }));
  save();

  // the paired comparison: other Directors against the pipeline's own on the same briefs
  const pairs = [];
  for (const d of directors.filter((x) => x !== MODELS.director)) {
    const theirs = run.results.filter((r) => r.director === d);
    const ours = run.results.filter((r) => r.director === MODELS.director && theirs.some((t) => t.brief === r.brief));
    if (ours.length) pairs.push({ director: d, briefs: theirs.map((t) => t.brief), ours: summarise(ours), theirs: summarise(theirs) });
  }

  const picks = pickForScoring(run.results);
  fs.writeFileSync(path.join(runDir, 'score-sheet.md'), scoreSheet(run, picks));
  const blank = { fun: null, controls: null, look: null, sound: null, faithful: null, depth: null, polish: null, again: null, annoyed: '', briefCheck: '' };
  fs.writeFileSync(path.join(runDir, 'scores.json'), JSON.stringify({ about: 'Your scores, 1 to 5 (again: yes, maybe or no). See score-sheet.md and evals/rubric.md.', scores: Object.fromEntries(picks.map((r) => [r.key, { ...blank }])) }, null, 2));
  fs.writeFileSync(path.join(runDir, 'report.md'), runReport(run, pairs));

  fs.mkdirSync(resultsDir, { recursive: true });
  const resultFile = path.join(resultsDir, `${resultKey(run)}.json`);
  fs.writeFileSync(resultFile, JSON.stringify({ id: run.id, label, suite, mode, pipeline, evalSet: run.evalSet, models: run.models, startedAt: run.startedAt, finishedAt: run.finishedAt, runFolder: path.relative(resultsDir, runDir).split(path.sep).join('/'), groups: run.groups, pairs, failures: run.failures.slice(0, 15), builds: run.results.map(({ usage, ...r }) => r) }, null, 2));
  writeResultsTable(resultsDir);
  return { run, runDir, resultFile, pairs };
}

/** One result file per pipeline version and suite: a rerun of the same version replaces its row. */
const resultKey = (run) => `v${run.pipeline.quality}-${run.suite}-${run.mode}`;

function runReport(run, pairs) {
  const rows = run.results.map((r) => `| ${r.key} | ${r.tier} | ${r.template || '-'} | ${r.shipped ? 'yes' : `no (${r.failure})`} | ${r.gatesRun ? `${r.gatesPassed}/${r.gatesRun}` : '-'} | ${money(r.cost)} | ${r.minutes.toFixed(1)} | ${r.changeRounds ?? '-'} | ${r.rejectedHandovers} | ${r.screenshots.length} |`);
  const groupRows = run.groups.map((g) => `| ${modelName(g.director)} | ${g.builds} | ${g.shipped} | ${g.allGates} | ${g.gatesRun ? `${g.gatesPassed}/${g.gatesRun}` : '-'} | ${money(g.cost)} | ${money(g.meanCost || 0)} | ${(g.meanMinutes || 0).toFixed(1)} |`);
  const fail = run.failures.map((f, i) => `${i + 1}. **${f.failure}**: ${f.count} (${f.builds.join(', ')})${f.example ? `. ${f.example}` : ''}`);
  const pairText = pairs.map((p) => `- ${modelName(p.director)} against ${modelName(MODELS.director)} on ${p.briefs.join(', ')}: shipped ${p.theirs.shipped} against ${p.ours.shipped}, all gates ${p.theirs.allGates} against ${p.ours.allGates}, mean cost ${money(p.theirs.meanCost || 0)} against ${money(p.ours.meanCost || 0)}, mean ${(p.theirs.meanMinutes || 0).toFixed(1)} against ${(p.ours.meanMinutes || 0).toFixed(1)} minutes. Rubric scores decide the rest (phase 3, or your score sheet).`);
  return [
    `# Eval run ${run.id}`,
    '',
    `Suite **${run.suite}**, mode **${run.mode}**${run.mode === 'demo' ? ' (template games with a simulated bill: this measures the runner, not the pipeline)' : ''}, pipeline ${run.pipeline.label}, eval set ${run.evalSet.fixed}/${run.evalSet.heldBack}. ${run.startedAt} to ${run.finishedAt}.`,
    '',
    '| Director | Builds | Shipped | All gates | Gate passes | Cost | Mean cost | Mean minutes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...groupRows,
    '',
    '## Builds',
    '',
    '| Build | Tier | Template | Shipped | Gates | Cost | Minutes | Change rounds | Rejected hand-overs | Screenshots |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '## Real failures, most common first',
    '',
    ...(fail.length ? fail : ['None recorded.']),
    '',
    ...(pairText.length ? ['## Director against Director', '', ...pairText, ''] : []),
    '## Not measured yet',
    '',
    'Rubric scores and defects by severity (the judge, phase 3), asset failures (the asset gate, phase 2). Your scores go into scores.json (see score-sheet.md).',
    '',
  ].join('\n');
}

/** RESULTS.md in the results folder, regenerated from every result file there. */
export function writeResultsTable(resultsDir) {
  const files = fs.existsSync(resultsDir) ? fs.readdirSync(resultsDir).filter((f) => f.endsWith('.json')).sort() : [];
  const runs = files.map((f) => read(path.join(resultsDir, f))).sort((a, b) => (a.pipeline.quality - b.pipeline.quality) || a.startedAt.localeCompare(b.startedAt));
  const rows = [];
  for (const r of runs) {
    let yours = null;
    try {
      const s = read(path.join(resultsDir, r.runFolder, 'scores.json')).scores;
      yours = mean(Object.values(s).map((x) => x.fun).filter((x) => typeof x === 'number'));
    } catch {
      /* no scores yet, or the run folder is on another machine */
    }
    for (const g of r.groups) {
      rows.push(`| ${r.pipeline.label} | ${r.startedAt.slice(0, 10)} | ${r.suite} | ${r.mode} | ${modelName(g.director)} | ${g.builds} | ${g.shipped} | ${g.allGates} | ${g.gatesRun ? `${g.gatesPassed}/${g.gatesRun}` : '-'} | ${money(g.meanCost || 0)} | ${money(g.cost)} | ${(g.meanMinutes || 0).toFixed(1)} | ${g.changeRounds} | ${g.rejectedHandovers} | - | ${yours === null ? '-' : yours.toFixed(1)} |`);
    }
  }
  const text = [
    '# Eval results',
    '',
    'One row per pipeline version, suite and Director, regenerated by `npm run eval` from the result files in this folder. "Pipeline" is the version of docs/QUALITY.md and the commit it ran on (a "+" means the forge had uncommitted changes). "All gates" counts shipped builds with no failed gate; "Gate passes" adds up every gate of every build. Costs are what the builds were metered at (simulated in demo mode). Judge scores arrive with phase 3; "You" is the mean of your fun scores from the run\'s scores.json.',
    '',
    '| Pipeline | Date | Suite | Mode | Director | Builds | Shipped | All gates | Gate passes | Mean cost | Total cost | Mean minutes | Change rounds | Rejected hand-overs | Judge | You |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...(rows.length ? rows : ['| *no run yet* | | | | | | | | | | | | | | | |']),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(resultsDir, 'RESULTS.md'), text);
  return text;
}
