// Offline test of the eval runner (server/forge/eval.js): the eval set is whole and well formed, the
// dry run is computed from pricing.js, and a scripted run over three briefs (one of them again with
// a Fable Director, one whose gates always fail) records what QUALITY.md asks and writes the
// results table. A scripted fake of the Anthropic client and of the headless runner, temp folders,
// no API key, no browser:   npm run test:forge
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBriefs, planBuilds, estimate, estimateText, runEval, rankFailures } from './eval.js';
import { cleanSpec, OPTIONS, BOOSTER_KEYS } from './options.js';
import { MODELS, PRICES, TIERS } from './pricing.js';
import { listTemplates } from './engine.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const evalsDir = path.join(repo, 'evals');

// ---------- the set ----------
{
  const briefs = loadBriefs(evalsDir);
  const fixed = [...briefs.values()].filter((b) => b.set === 'fixed');
  const held = [...briefs.values()].filter((b) => b.set === 'held-back');
  assert.equal(fixed.length, 24, '24 fixed briefs');
  assert.equal(held.length, 6, '6 held-back briefs');
  const templates = listTemplates().map((t) => t.name);
  for (const b of briefs.values()) {
    assert.match(b.id, /^[a-z0-9-]{3,40}$/, `${b.id}: a plain id`);
    assert.ok(b.tests && b.covers?.length && b.expect?.template?.length, `${b.id}: says what it tests and what a good build looks like`);
    for (const t of b.expect.template) assert.ok(t === 'any' || templates.includes(t), `${b.id}: expects a template that exists (${t})`);
    // every option must survive the dashboard's own cleaning unchanged, so a typo cannot quietly become a default
    const spec = cleanSpec(b.spec, 'live');
    for (const k of ['tier', 'genre', 'style', 'players', 'difficulty', 'length', 'shell']) assert.equal(spec[k], b.spec[k], `${b.id}: ${k} is a real dashboard option`);
    assert.deepEqual(spec.devices, b.spec.devices, `${b.id}: devices are real options, keyboard first`);
    assert.deepEqual(spec.boosters, b.spec.boosters, `${b.id}: boosters are real options`);
    assert.deepEqual(spec.ownExtras, b.spec.ownExtras, `${b.id}: own extras fit the dashboard's limits`);
    assert.equal(spec.idea, b.spec.idea, `${b.id}: the idea fits`);
  }
  const covered = new Set(fixed.flatMap((b) => b.covers.map((c) => c.toLowerCase())));
  for (const g of OPTIONS.genres.filter((g) => g !== 'Surprise me')) assert.ok(fixed.some((b) => b.spec.genre === g), `the fixed set has a ${g} brief`);
  for (const t of templates) assert.ok(fixed.some((b) => b.expect.template.includes(t)), `the fixed set has a brief for the ${t} template`);
  for (const c of ['8 facings', 'two players', 'touch only', 'long session', 'vague idea', 'too big for its tier', 'norwegian', 'own extras']) assert.ok(covered.has(c), `the fixed set covers: ${c}`);
  assert.ok(fixed.some((b) => b.spec.players === '2') && fixed.some((b) => b.spec.ownExtras.length) && fixed.some((b) => b.spec.length === 'long'), 'two players, own extras and a long session are in the specs, not only in the tags');
  for (const k of Object.keys(TIERS)) assert.ok(fixed.some((b) => b.spec.tier === k), `the fixed set has a ${k} brief`);
  assert.ok(BOOSTER_KEYS.every((k) => fixed.some((b) => b.spec.boosters.includes(k))), 'every booster is asked for somewhere');

  const baseline = planBuilds(evalsDir, { suite: 'baseline' });
  const own = baseline.filter((b) => !b.directorModel);
  const fable = baseline.filter((b) => b.directorModel === 'claude-fable-5-2');
  assert.equal(own.length, 12, 'the baseline builds 12 briefs with the pipeline\'s Director');
  assert.ok(own.every((b) => b.brief.spec.tier === 'standard' && b.brief.set === 'fixed'), 'all Standard, all fixed');
  assert.equal(fable.length, 4, 'and 4 of them again with a Fable 5.2 Director');
  assert.ok(fable.every((f) => own.some((o) => o.brief.id === f.brief.id)), 'the Fable builds repeat baseline briefs');
  assert.ok(new Set(baseline.map((b) => b.key)).size === 16, 'every build has its own folder');
  assert.equal(planBuilds(evalsDir, { suite: 'held-back' }).length, 6);
  assert.throws(() => planBuilds(evalsDir, { ids: ['no-such-brief'] }), /no brief/);

  // ---------- the dry run, from pricing.js ----------
  const e = estimate(baseline);
  const s = TIERS.standard.split;
  const ratio = (PRICES['claude-fable-5-2'].input + PRICES['claude-fable-5-2'].output) / (PRICES[MODELS.director].input + PRICES[MODELS.director].output);
  const pitch = e.pitch;
  const expectLow = 12 * (pitch + s.director[0] + s.engineer[0]) + 4 * (pitch + s.director[0] * ratio + s.engineer[0]);
  const expectHigh = 12 * (pitch + s.director[1] + s.engineer[1]) + 4 * (pitch + s.director[1] * ratio + s.engineer[1]);
  assert.ok(Math.abs(e.low - expectLow) < 1e-9 && Math.abs(e.high - expectHigh) < 1e-9, 'the estimate is the tier split, with the Fable Director priced by its price ratio');
  assert.ok(Math.abs(e.ceiling - 16 * (pitch + TIERS.standard.budgetUsd)) < 1e-9, 'the ceiling is every spending cap');
  const text = estimateText(baseline, 'Dry run');
  assert.match(text, /12 x Arcade standard with Opus 5\.5 as Director/);
  assert.match(text, /4 x Arcade standard with Fable 5\.2 as Director/);
  console.log(`eval set OK  (24 fixed and 6 held-back briefs; the baseline's 16 builds are estimated at $${e.low.toFixed(2)} to $${e.high.toFixed(2)})`);
}

// ---------- a scripted run ----------

const usage = (i, o, read = 0, write = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: read, cache_creation_input_tokens: write });
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
const stream = (message) => ({ async *[Symbol.asyncIterator]() {}, async finalMessage() { return message; } });

const DESIGN = `# Eval Game

## The game in one sentence
You steer a small hero around one screen to collect sparks while guards drift across it, and the round ends when the clock or the lives run out.

## The first 30 seconds
The hero starts in the middle with two sparks close by. The first spark is collected inside five seconds and pays ten points. Two guards drift far from the start. After four sparks a banner says LEVEL 2 and a third guard appears, a little faster than the first two.

## Rules
Three lives. A spark pays ten points times the level. A guard that touches the hero costs a life and pushes it away, and the hero blinks for about a second. A level is cleared at four sparks. The hero crosses the screen in four seconds; guards start at half that speed.

## Controls
Eight-way movement with the arrows or WASD. One action, a dash, on space, with a short cooldown. P pauses.

## Progression
Every four sparks is a new level: one more guard up to seven, each a little faster. A round lasts ninety seconds.

## Win and lose
The round ends when the clock runs out or the lives are gone. The player sees why it ended, the score and the best score.

## Scope for this tier
In: one mechanic and a dash, an endless run with three named phases. Cut: power-ups and bosses.`;
const ACCEPTANCE = ['The hero moves in 8 directions', 'A spark pays points', 'A guard costs a life', 'Game over shows the score', 'A round lasts 90 seconds', 'The dash has a cooldown', 'P pauses', 'A new level every four sparks'];
const PLAN = `# Plan\n\nScenes: Title, Play, GameOver, as in the template. Play holds the hero, the sparks and the guards.\nTuning: round.lives and round.seconds. Manifest: hero (8 facings), spark, guard. Bot: chases the nearest spark.\nPlaybook rules: single-screen safe start in scenes/play.js; pause in main.js; HUD in scenes/play.js.\n`;

function fakeClient() {
  const seen = { pitch: 0, director: [], engineer: 0 };
  return {
    seen,
    beta: {
      messages: {
        stream(params) {
          if (!params.tools) {
            seen.pitch += 1;
            const pitch = { title: 'Eval Game', tagline: 'A scripted pitch.', long: 'One.\n\nTwo.', features: ['Sparks', 'Guards'], controls: 'Arrows.', genre: 'Arcade', colors: ['#112233', '#ffcc00'], art: 'A hero.' };
            return stream({ stop_reason: 'end_turn', usage: usage(1400, 900), content: [{ type: 'text', text: JSON.stringify(pitch) }] });
          }
          const director = params.tools.some((t) => t.name === 'submit_design');
          let content;
          if (director) {
            seen.director.push(params.model);
            content = params.messages.length === 1
              ? [use('d1', 'submit_design', { template: 'single-screen', movement: '8-way', design_md: DESIGN, acceptance: ACCEPTANCE, cut_list: ['Power-ups'] })]
              : [use('d2', 'sign_off', { title: 'Eval Game', tagline: 'Scripted.', description: 'A scripted eval game.', controls: 'Arrows to move. P pauses.', genre: 'Arcade', players: '1', shell: 'gold', colors: ['#112233', '#ffcc00'], badge: 'Eval' })];
          } else {
            seen.engineer += 1;
            content = params.messages.length === 1
              ? [use('e1', 'create', { path: 'plan.md', content: PLAN })]
              : [use(`e${params.messages.length}`, 'hand_over', { summary: 'The scripted game.', criteria: ACCEPTANCE.map((criterion) => ({ criterion, met: true })), not_built: [] })];
          }
          return stream({ stop_reason: 'tool_use', usage: director ? usage(3000, 4000) : usage(500, 800, 20000, 1500), content: [{ type: 'thinking', thinking: 'x', signature: 's' }, ...content] });
        },
      },
    },
  };
}

/** Scripted gates: every build passes, except a folder named in `failFor`, which always fails flow. */
function fakeRunner(failFor) {
  const gate = (id, status, detail) => ({ id, title: id, status, blocking: true, detail });
  return {
    async run({ dir, out }) {
      const fail = dir.includes(failFor);
      const gates = [gate('boot', 'pass', 'ready'), gate('flow', fail ? 'fail' : 'pass', fail ? 'The round did not end.' : 'ok'), gate('controls', 'pass', 'ok'), gate('screens', fail ? 'pass' : 'warn', 'ok')];
      const report = { ok: !fail, mode: 'full', gates, failed: fail ? ['flow'] : [], warnings: [], shots: ['title-1280x720.png'], meta: { controls: 'Arrows to move. P pauses.' } };
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report));
      fs.writeFileSync(path.join(out, 'title-1280x720.png'), Buffer.from('iVBORw0KGgo=', 'base64'));
      return report;
    },
    async screenshot() {
      return { png: Buffer.from('iVBORw0KGgo=', 'base64'), state: { screen: 'play' }, errors: [] };
    },
    async close() {},
  };
}

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-eval-'));
  const runsDir = path.join(tmp, 'runs');
  const resultsDir = path.join(tmp, 'results');
  const shelf = fs.readdirSync(path.join(repo, 'public', 'games')).sort();
  const forgeBefore = fs.existsSync(path.join(repo, '.forge')) ? fs.readdirSync(path.join(repo, '.forge')).sort() : [];
  try {
    const builds = [
      ...planBuilds(evalsDir, { ids: ['bakery-rush', 'market-crates', 'diner-eggs'] }),
      ...planBuilds(evalsDir, { ids: ['bakery-rush'], director: 'claude-fable-5-2' }),
    ];
    const client = fakeClient();
    const lines = [];
    const { run, runDir, resultFile } = await runEval({ builds, runsDir, resultsDir, mode: 'scripted', client, runner: fakeRunner('diner-eggs'), suite: 'test', repoRoot: repo, log: (t) => lines.push(t) });

    assert.equal(run.results.length, 4);
    const by = Object.fromEntries(run.results.map((r) => [r.key, r]));
    const ok = by['bakery-rush'];
    assert.equal(ok.shipped, true, 'a build that passes its gates ships');
    assert.equal(ok.template, 'single-screen');
    assert.deepEqual(ok.gates, { boot: 'pass', flow: 'pass', controls: 'pass', screens: 'warn' }, 'the gates are recorded');
    assert.equal(ok.gatesPassed, 3);
    assert.equal(ok.gatesRun, 4);
    assert.ok(ok.cost > 0 && ok.costPitch > 0 && ok.usage.director.model === MODELS.director && ok.usage.engineer.model === MODELS.engineer, 'the cost is metered per role, pitch included');
    assert.ok(typeof ok.minutes === 'number' && ok.engineerTurns === 2 && ok.changeRounds === 0 && ok.rejectedHandovers === 0, 'minutes, turns and fix rounds are recorded');
    assert.equal(ok.game, 'bakery-rush/game');
    assert.ok(fs.existsSync(path.join(runDir, 'bakery-rush', 'game', 'index.html')) && fs.existsSync(path.join(runDir, 'bakery-rush', 'design.md')) && fs.existsSync(path.join(runDir, 'bakery-rush', 'pitch.json')), 'the game folder, the design and the pitch are kept');
    assert.deepEqual(ok.screenshots, ['bakery-rush/qa/title-1280x720.png'], 'the screenshots are listed');
    const brief = JSON.parse(fs.readFileSync(path.join(runDir, 'bakery-rush', 'brief.json'), 'utf8'));
    assert.deepEqual(brief.ownExtras, ['A grumpy cat that steals croissants', 'Night shift with neon lights', 'Bonus for three of the same pastry'], 'the brief reaches the pipeline with the player\'s own extras');

    const fable = by['bakery-rush--fable-5-2'];
    assert.equal(fable.director, 'claude-fable-5-2');
    assert.equal(fable.usage.director.model, 'claude-fable-5-2', 'the Fable build is priced as Fable');
    assert.ok(fable.usage.director.cost > ok.usage.director.cost * 1.9, 'and costs about twice as much for the same tokens');
    assert.ok(client.seen.director.includes('claude-fable-5-2') && client.seen.director.includes(MODELS.director), 'the requests went to the right Director model');

    const bad = by['diner-eggs'];
    assert.equal(bad.shipped, false, 'a build that cannot pass its gates does not ship');
    assert.equal(bad.failure, 'gates');
    assert.ok(bad.rejectedHandovers >= 1 && bad.failedGates.some((g) => g.id === 'flow'), 'the rejected hand-overs and the failing gate are recorded');
    assert.ok(bad.cost > 0, 'a failed build still records what it cost');

    const ranked = rankFailures(run.results);
    assert.deepEqual(ranked.map((f) => f.failure), ['build failed: gates', 'gate failed: flow', 'hand-over rejected by the gates at least once', 'gate warning: screens'], 'failures are ranked: what ended a build, failed gates, rejected hand-overs, then warnings');
    assert.equal(ranked.at(-1).count, 3, 'with their counts');
    assert.deepEqual(run.groups.map((g) => [g.director, g.builds, g.shipped]), [[MODELS.director, 3, 2], ['claude-fable-5-2', 1, 1]], 'one group per Director');

    for (const f of ['run.json', 'report.md', 'score-sheet.md', 'scores.json']) assert.ok(fs.existsSync(path.join(runDir, f)), `the run writes ${f}`);
    const report = fs.readFileSync(path.join(runDir, 'report.md'), 'utf8');
    assert.match(report, /Real failures, most common first[\s\S]*gate failed: flow/);
    assert.match(report, /Fable 5\.2 against Opus 5\.5 on bakery-rush/, 'the report compares the Directors on the same brief');
    const scores = JSON.parse(fs.readFileSync(path.join(runDir, 'scores.json'), 'utf8')).scores;
    assert.deepEqual(Object.keys(scores).sort(), ['bakery-rush', 'bakery-rush--fable-5-2', 'market-crates'], 'the score sheet lists shipped games only');

    const table = fs.readFileSync(path.join(resultsDir, 'RESULTS.md'), 'utf8');
    const rows = table.split('\n').filter((l) => /^\| v\d+/.test(l));
    assert.equal(rows.length, 2, 'the results table has a row per Director');
    assert.match(rows[0], /\| test \| scripted \| Opus 5\.5 \| 3 \| 2 \| 2 \|/);
    assert.ok(path.basename(resultFile).startsWith('v') && fs.existsSync(resultFile));

    // a rerun of the same pipeline version replaces its row; your scores show up in the table
    scores['bakery-rush'].fun = 4;
    scores['market-crates'].fun = 3;
    fs.writeFileSync(path.join(runDir, 'scores.json'), JSON.stringify({ scores }));
    const again = await runEval({ builds: builds.slice(1, 2), runsDir, resultsDir, mode: 'scripted', client: fakeClient(), runner: fakeRunner('none'), suite: 'test', repoRoot: repo, now: new Date(Date.now() + 2000) });
    const rows2 = fs.readFileSync(path.join(resultsDir, 'RESULTS.md'), 'utf8').split('\n').filter((l) => /^\| v\d+/.test(l));
    assert.equal(rows2.length, 1, 'the rerun replaced the row of the same version and suite');
    assert.match(rows2[0], /\| 1 \| 1 \| 1 \|/);
    fs.writeFileSync(path.join(again.runDir, 'scores.json'), JSON.stringify({ scores: { 'market-crates': { fun: 4 } } }));
    const { writeResultsTable } = await import('./eval.js');
    assert.match(writeResultsTable(resultsDir), /\| 4\.0 \|\n/, 'your mean fun score is in the table');

    await assert.rejects(runEval({ builds, runsDir, resultsDir, mode: 'live', env: {}, suite: 'test', repoRoot: repo }), /No ANTHROPIC_API_KEY/, 'a live run without a key does not start');

    assert.deepEqual(fs.readdirSync(path.join(repo, 'public', 'games')).sort(), shelf, 'nothing was installed on the shelf');
    assert.deepEqual(fs.existsSync(path.join(repo, '.forge')) ? fs.readdirSync(path.join(repo, '.forge')).sort() : [], forgeBefore, 'nothing was written to .forge/');
    assert.ok(!fs.existsSync(path.join(tmp, '.forge')), 'the builds keep out of any .forge folder');
    console.log(`eval runner OK  (a scripted run of 4 builds: ${run.groups[0].shipped + run.groups[1].shipped} shipped, 1 failed its gates, results table written)`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
