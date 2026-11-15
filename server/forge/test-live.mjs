// Offline test of the live pipeline: the Game Director's design, the Lead Engineer's tool loop, the
// gates and the sign-off. It runs the real runLive() against a scripted fake of the Anthropic client
// (the fake emits tool calls; the real tools run on a real staged template), so it costs nothing and
// needs no API key:   npm run test:forge
//
// The gates come from a scripted runner here, so the test is the same on every machine. One run at
// the end uses the real headless browser when one can be started.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Job } from './job.js';
import { runLive } from './live.js';
import { installGame } from './install.js';
import { makePitch, makeArtwork, draftDir } from './draft.js';
import { MODELS, PRICES, TIERS } from './pricing.js';
import { cleanOwnExtras, OWN_EXTRAS } from './options.js';
import { ENGINE, KIT } from './engine.js';
import { createRunner, RunnerUnavailable } from './runner/index.js';
import engineerAgent from './agents/lead-engineer.js';
import directorAgent from './agents/game-director.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-live-'));
fs.mkdirSync(path.join(root, 'public', 'games'), { recursive: true });

const usage = (i, o, read = 0, write = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: read, cache_creation_input_tokens: write });

function stream(message, events = []) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const e of events) yield e;
    },
    async finalMessage() {
      return message;
    },
  };
}

const DESIGN = `# Pitch Title

## The game in one sentence
You steer a small courier drone around one screen to scoop up sparks while guard drones drift across it.

## The first 30 seconds
The drone starts in the middle with two sparks close by. The first spark is collected inside five seconds and pays ten points. Two guards drift far from the start. After four sparks a banner says LEVEL 2 and a third guard appears.

## Rules
Three lives. A spark pays ten points times the level. A guard that touches the drone costs a life and pushes it away, and the drone blinks for about a second. A level is cleared at four sparks. The hero crosses the screen in four seconds; guards start at half that speed.

## Controls
Eight-way movement. One action, a dash, pressed once, with a short cooldown.

## Progression
Every four sparks is a new level: one more guard up to seven, each a little faster. A round lasts ninety seconds.

## Win and lose
The round ends when the clock runs out or the lives are gone. The player sees why it ended, the score and the best score.

## Look and sound
Night blue (#12162b), a yellow drone (#ffd23f), cyan sparks (#4ee1ff), red guards (#ff4d6d). A blip for a spark, a low buzz for a hit.

## Scope for this tier
In: one mechanic and a dash, an endless run with levels. Cut: power-ups and bosses, to keep the build small.`;

const ACCEPTANCE = [
  'The hero moves in 8 directions and faces the way it moves',
  'A spark is collected by touching it and pays points',
  'Touching a guard costs a life',
  'Losing the last life shows the game-over screen with the score',
  'A round lasts 90 seconds',
  'The dash works and has a cooldown',
  'P pauses the game',
  'A new level starts every four sparks',
];

const PLAN = `# Plan

Scenes: Title, Play, GameOver, as in the template. Play holds the hero, the sparks and the guards.
Tuning: round.lives and round.seconds change; the rest of the template's numbers stay.
Manifest: hero (8 facings, idle and walk), spark, drone, backdrop.
Bot: play() goes for the nearest spark, lose() walks into a guard. actions: dash -> the "dash" event.

Playbook rules:
- gs64-kit, numbers live in tuning.json: tuning.json
- gs64-kit, every scene calls qa.expose: scenes/title.js, scenes/play.js, scenes/gameover.js
- single-screen, a safe start: scenes/play.js (freeSpot keeps guards away from the hero)
`;

/** A scripted stand-in for the headless runner: the first full run fails a gate, later ones pass. */
function fakeRunner({ failFirstFull = true, alwaysFail = false } = {}) {
  const calls = [];
  const gate = (id, title, status, detail) => ({ id, title, status, blocking: true, detail });
  return {
    calls,
    async run({ dir, mode }) {
      assert.ok(fs.existsSync(path.join(dir, 'kit', 'kit.json')), 'the runner is given a staged kit game');
      calls.push(mode);
      const fail = alwaysFail || (failFirstFull && mode === 'full' && calls.filter((m) => m === 'full').length === 1);
      const gates = [
        gate('boot', 'Boot', 'pass', 'Ready in 500 ms, no errors.'),
        gate('flow', 'Start, play, game over, restart', fail ? 'fail' : 'pass', fail ? 'The round did not end: the screen is still "play".' : 'title to play in 0.1 s, game over after 4 s.'),
        gate('controls', 'Controls', 'pass', '8 of 8 directions move the player.'),
      ];
      return { ok: !fail, mode, gates, failed: fail ? ['flow'] : [], warnings: [], shots: [], meta: { controls: 'Arrows or WASD to move. Space to dash. P pauses.', kit: KIT.version } };
    },
    async screenshot() {
      calls.push('screenshot');
      return { png: Buffer.from('iVBORw0KGgo=', 'base64'), state: { screen: 'play', score: 10, lives: 3 }, errors: [] };
    },
    async close() {},
  };
}

const use = (id, name, input) => ({ type: 'tool_use', id, name, input });

/**
 * A scripted fake of the Messages API. `director` and `engineer` are lists of functions, one per
 * turn of that agent, each returning the content blocks of its reply.
 */
function fakeClient({ director, engineer }) {
  const seen = { director: [], engineer: [] };
  const client = {
    beta: {
      messages: {
        stream(params) {
          const role = params.tools.some((t) => t.name === 'submit_design') ? 'director' : 'engineer';
          seen[role].push({ ...params, messages: structuredClone(params.messages) }); // the loops append to their arrays
          const turn = seen[role].length;
          const script = role === 'director' ? director : engineer;
          const step = script[Math.min(turn, script.length) - 1];
          const content = step(params, turn);
          const think = [{ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: `${role} turn ${turn}. ` } }];
          return stream({ stop_reason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', usage: role === 'director' ? usage(3000, 4000) : usage(500, 800, 20000, 1500), content: [{ type: 'thinking', thinking: 'x', signature: 's' }, ...content] }, think);
        },
      },
    },
  };
  return { client, seen };
}

const signOff = () => [use('d-sign', 'sign_off', { title: 'Director Title', tagline: 'It is a test.', description: 'A game made by a fake.', controls: 'Arrows or WASD to move. Space to dash. P pauses.', genre: 'Arcade', players: '1', shell: 'gold', colors: ['#112233', '#ff00aa'], badge: 'Test' })];
const submitDesign = (extra = {}) => () => [use('d-design', 'submit_design', { template: 'single-screen', movement: '8-way', design_md: DESIGN, acceptance: ACCEPTANCE, cut_list: ['Power-ups', 'Bosses'], ...extra })];
const handOver = (id) => () => [use(id, 'hand_over', { summary: 'The courier game: sparks, guards, a dash, levels.', criteria: ACCEPTANCE.map((criterion) => ({ criterion, met: true, note: 'as designed' })), not_built: [] })];

const spec = {
  mode: 'live', title: '', idea: 'a test game', genre: 'Arcade', style: 'Retro pixel', players: '1', difficulty: 'normal',
  length: 'medium', devices: ['keyboard'], boosters: ['sound', 'juice'], ownExtras: ['A secret basement level'], shell: 'auto', tier: 'polished', budgetUsd: 10,
  draftId: 'dtest',
  aiLabel: true, // the preview made a real AI picture for the label
  pitch: { title: 'Pitch Title', tagline: 'From the pitch.', long: 'Para one.\n\nPara two.', features: ['One', 'Two'], controls: 'Arrows.', genre: 'Arcade', colors: ['#112233', '#ff00aa'] },
};
// the draft's approved artwork, as the preview step leaves it
fs.mkdirSync(draftDir(root, 'dtest'), { recursive: true });
fs.writeFileSync(path.join(draftDir(root, 'dtest'), 'label.webp'), 'fake-webp');

// ---------- the whole pipeline: design, build, a rejected hand-over, a change round, sign-off ----------
{
  const runner = fakeRunner();
  const { client, seen } = fakeClient({
    director: [
      () => [use('d-bad', 'submit_design', { template: 'single-screen', movement: '8-way', design_md: 'Too short.', acceptance: ['one'] })], // the design gate turns this away
      submitDesign(),
      () => [use('d-change', 'request_changes', { changes: 'The round is too long for this pitch: make it 45 seconds.' })],
      signOff,
    ],
    engineer: [
      () => [use('e1', 'create', { path: 'plan.md', content: PLAN }), use('e2', 'view', { path: 'game/tuning.json' }), use('e3', 'view', {})],
      () => [
        use('e4', 'create', { path: 'game/kit/input.js', content: '// the engineer may not do this\n' }),
        use('e5', 'create', { path: '../../escape.js', content: 'nope' }),
        use('e6', 'str_replace', { path: 'game/tuning.json', old_str: '"lives": 3', new_str: '"lives": 5' }),
        use('e7', 'str_replace', { path: 'game/tuning.json', old_str: 'not in the file', new_str: 'x' }),
        use('e8', 'create', { path: 'game/notes.js', content: 'export const broken = ;\n' }),
        use('e8b', 'View', { path: 'game/kit/qa.js', start_line: 1, end_line: 5 }), // a tool name in the wrong case is still understood
      ],
      () => [use('e9', 'run_checks', {}), use('e10', 'phaser_docs', { query: 'tweens' }), use('e11', 'phaser_docs', { query: 'setTintMode' })],
      () => [use('e12', 'create', { path: 'game/notes.js', content: '// notes for the next engineer\nexport const NOTES = 1;\n' })],
      handOver('e13'), // rejected: the first full test play fails the flow gate
      () => [use('e14', 'playtest', {}), use('e15', 'screenshot', { moment: 'play' })],
      handOver('e16'), // accepted
      // the change round
      () => [use('e17', 'str_replace', { path: 'game/tuning.json', old_str: '"seconds": 60', new_str: '"seconds": 45' }), use('e17b', 'create', { path: 'game/assets/manifest.json', content: 'not json' })],
      (params) => {
        // put the manifest back the way the template had it, read from the first message
        const brief = params.messages[0].content;
        const manifest = brief.split('## game/assets/manifest.json\n```json\n')[1].split('\n```')[0];
        return [use('e18', 'create', { path: 'game/assets/manifest.json', content: manifest })];
      },
      handOver('e19'),
    ],
  });
  const job = new Job('test-live', spec, root);
  const meta = await runLive(job, { env: {}, client, runner });

  // --- the Game Director ---
  assert.equal(seen.director.length, 4, 'the Director takes four turns: a design that is turned away, the design, a change request, the sign-off');
  for (const turn of seen.director) {
    assert.equal(turn.model, MODELS.director, 'the Director role gets the Director model');
    assert.equal(turn.tool_choice, undefined, 'no forced tool_choice (Opus 5.5 rejects it)');
    assert.equal(turn.thinking?.type, 'adaptive', 'adaptive thinking on the Director');
    assert.equal(turn.output_config?.effort, directorAgent.effort.polished, 'the agent definition sets the Director effort explicitly');
    assert.deepEqual(turn.tools.map((t) => t.name), ['submit_design', 'request_changes', 'sign_off'], 'the same three tools on every turn');
    assert.equal(turn.system, seen.director[0].system, 'the Director prompt never changes inside a build');
  }
  const brief = seen.director[0].messages[0].content;
  assert.match(brief, /approved cartridge pitch/);
  assert.match(brief, /A secret basement level \(the player's own words\)/, 'the player\'s own extras reach the Director');
  assert.match(brief, /Round length: medium \(90-second rounds\)/, 'the round length reaches the Director in the words the player picked it by');
  assert.match(brief, /## single-screen/, 'the brief lists the templates');
  assert.match(brief, /## isometric/);
  assert.match(brief, new RegExp(TIERS.polished.scope.mechanics), 'and the scope of the tier');
  assert.match(seen.director[0].system, /never write code/, 'the Director writes documents');
  assert.match(seen.director[0].system, /<playbook name="arcade">/, 'the Director gets the genre playbook');
  assert.ok(!seen.director[0].system.includes('gs64-kit'), 'but not the engineering playbooks');
  const turnedAway = JSON.stringify(seen.director[1].messages.at(-1));
  assert.match(turnedAway, /too thin/, 'a design without substance is turned away by the design gate');
  const afterBuild = seen.director[2].messages.at(-1).content[0];
  const reportText = JSON.stringify(afterBuild.content);
  assert.match(reportText, /passed every gate/, 'the Director gets the test report');
  assert.match(reportText, /\[met\] The hero moves in 8 directions/, 'and the acceptance criteria');
  assert.match(reportText, /Controls, read from the running game/);
  assert.ok(!reportText.includes('createActor') && !reportText.includes('import {'), 'no source code is sent to the Director');
  assert.match(reportText, /Change rounds left: 2/);

  // --- the Lead Engineer ---
  assert.equal(seen.engineer.length, 10, 'seven turns to build, three for the change round');
  const first = seen.engineer[0];
  for (const turn of seen.engineer) {
    assert.equal(turn.model, MODELS.engineer, 'the engineer role gets the engineer model');
    assert.equal(turn.tool_choice, undefined, 'no forced tool_choice (Sonnet 5.5 rejects it)');
    assert.equal(turn.thinking?.type, 'adaptive', 'adaptive thinking: thinking cannot be switched off on Sonnet 5.5');
    assert.equal(turn.output_config?.effort, engineerAgent.effort.polished);
    assert.deepEqual(turn.cache_control, { type: 'ephemeral' }, 'the growing conversation is cached');
    assert.deepEqual(turn.system, first.system, 'the engineer prompt never changes: thinking blocks need an untouched history');
    assert.deepEqual(turn.tools, first.tools, 'nor does the tool list');
    assert.ok(turn.tools.every((t) => t.eager_input_streaming === true), 'tool input streams as it is written');
  }
  assert.deepEqual(first.tools.map((t) => t.name), engineerAgent.tools, 'the engineer gets the tools of its definition');
  assert.equal(first.system[0].cache_control.type, 'ephemeral', 'the prompt and playbooks are cached once');
  const system = first.system[0].text;
  for (const book of ['gs64-kit', 'phaser', 'single-screen', 'screens-and-hud', 'arcade', 'game-feel']) assert.match(system, new RegExp(`<playbook name="${book}">`), `the engineer gets the ${book} playbook`);
  assert.ok((system.match(/<playbook name=/g) || []).length <= 6, 'at most six playbooks');
  const job1 = first.messages[0].content;
  assert.match(job1, /# design\.md/);
  assert.match(job1, /## Acceptance criteria\n1\. The hero moves in 8 directions/, 'design.md carries the acceptance criteria');
  assert.match(job1, /## game\/scenes\/play\.js/, 'the template files are in the first message');
  assert.match(job1, /## game\/bot\.js/);
  // append-only: every request is the one before it plus new messages
  for (let i = 1; i < seen.engineer.length; i++) {
    const prev = seen.engineer[i - 1].messages;
    assert.deepEqual(seen.engineer[i].messages.slice(0, prev.length), prev, `engineer request ${i + 1} only adds to the conversation`);
  }
  // thinking blocks go back untouched
  assert.deepEqual(seen.engineer[1].messages[1].content[0], { type: 'thinking', thinking: 'x', signature: 's' });

  // what the tools answered
  // the tool results the engineer was sent before request number `turn` (the newest batch)
  const results = (turn) => {
    const batch = seen.engineer[turn].messages.findLast((m) => m.role === 'user' && Array.isArray(m.content));
    return Object.fromEntries(batch.content.filter((b) => b.type === 'tool_result').map((b) => [b.tool_use_id, b]));
  };
  const r1 = results(1);
  assert.match(r1.e1.content, /Created plan\.md/);
  assert.match(r1.e2.content, /"lives": 3/, 'view shows the file');
  assert.match(r1.e3.content, /game\/scenes\/play\.js/, 'view with no path lists the workspace');
  assert.match(r1.e3.content, /game\/kit\/  read-only/);
  const r2 = results(2);
  assert.ok(r2.e4.is_error && /read-only/.test(r2.e4.content), 'the kit folder cannot be written');
  assert.ok(r2.e5.is_error && /outside your workspace/.test(r2.e5.content), 'paths cannot leave the job folder');
  assert.ok(!fs.existsSync(path.join(root, '.forge', 'escape.js')) && !fs.existsSync(path.join(root, 'escape.js')));
  assert.match(r2.e6.content, /Edited game\/tuning\.json/);
  assert.ok(r2.e7.is_error && /was not found/.test(r2.e7.content), 'str_replace needs an exact match');
  assert.match(r2.e8.content, /WARNING: syntax error in game\/notes\.js/, 'a syntax error is reported at once');
  assert.match(r2.e8b.content, /Gamestation kit: qa/, 'kit files can be read, and a tool name in the wrong case is understood');
  const r3 = results(3);
  assert.match(r3.e9.content, /PROBLEM notes\.js: Syntax error/, 'run_checks reports the static check');
  assert.match(r3.e10.content, /tween/i, 'phaser_docs reads the engine\'s own guide for a topic');
  assert.match(r3.e11.content, /setTintMode/, 'and finds a method in its type definitions');
  const r5 = results(5);
  assert.ok(r5.e13.is_error && /Not accepted/.test(r5.e13.content) && /The round did not end/.test(r5.e13.content), 'a hand-over that fails a gate is turned away with the report');
  const r6 = results(6);
  assert.match(r6.e14.content, /^PASSED \(the quick set\)/);
  assert.equal(r6.e15.content[0].type, 'image', 'screenshot returns a picture the engineer can look at');
  assert.match(r6.e15.content[1].text, /"screen":"play"/);
  assert.match(results(7).e16.content, /^Accepted/);
  assert.deepEqual(runner.calls, ['full', 'quick', 'screenshot', 'full', 'full'], 'hand-overs run every gate; playtest runs the quick set');
  // the change round arrives as a new message in the same conversation
  const change = seen.engineer[7].messages.at(-1);
  assert.equal(change.role, 'user');
  assert.match(change.content, /The Game Director has looked at the game[\s\S]*make it 45 seconds/);
  assert.match(results(8).e17b.content, /WARNING: game\/assets\/manifest\.json is not valid JSON/);

  // --- the outcome ---
  assert.equal(meta.title, 'Pitch Title', 'the approved title wins over the Director');
  assert.deepEqual(meta.colors, ['#112233', '#ff00aa']);
  assert.equal(meta.build.template, 'single-screen');
  assert.equal(meta.build.engine, `${ENGINE.name} ${ENGINE.version}`);
  assert.equal(meta.build.changeRounds, 1);
  assert.equal(meta.build.engineerTurns, 10);
  assert.deepEqual(meta.build.qa, { ok: true, gates: { boot: 'pass', flow: 'pass', controls: 'pass' } }, 'the gates the game passed are recorded');
  assert.deepEqual(meta.build.aiMade, { design: true, code: true, art: false, sound: false, label: true }, 'what a model made is recorded');
  for (const f of ['design.md', 'plan.md', 'brief.json', 'release.json']) assert.ok(fs.existsSync(path.join(job.dir, f)), `${f} is kept in the job folder`);
  const tuning = JSON.parse(fs.readFileSync(path.join(job.gameDir, 'tuning.json'), 'utf8'));
  assert.equal(tuning.round.lives, 5, 'the engineer\'s edit is in the game');
  assert.equal(tuning.round.seconds, 45, 'and so is the change the Director asked for');

  assert.ok(job.usage.director.cost > 0 && job.usage.engineer.cost > 0, 'usage and cost are metered per role');
  assert.equal(job.usage.director.model, MODELS.director);
  assert.equal(job.usage.engineer.model, MODELS.engineer);
  const dp = PRICES[MODELS.director];
  assert.ok(Math.abs(job.usage.director.cost - (4 * 3000 * dp.input + 4 * 4000 * dp.output) / 1e6) < 1e-9, 'the Director is priced with its own row');
  const ep = PRICES[MODELS.engineer];
  assert.ok(Math.abs(job.usage.engineer.cost - (10 * (500 * ep.input + 800 * ep.output + 20000 * ep.cacheRead + 1500 * ep.cacheWrite)) / 1e6) < 1e-9, 'the engineer too, cache reads and writes included');
  assert.ok(Math.abs(job.cost - job.usage.director.cost - job.usage.engineer.cost) < 1e-9, 'the job total is the sum of the roles');
  for (const [role, model] of Object.entries(MODELS)) assert.ok(PRICES[model]?.output > 0, `${role} (${model}) has a price`);

  // --- the dashboard still gets its events ---
  const phases = job.events.filter((e) => e.type === 'phase').map((e) => e.phase);
  assert.equal(phases[0], 'plan');
  assert.equal(phases.at(-1), 'press');
  for (const p of ['build', 'review', 'playtest']) assert.ok(phases.includes(p), `the ${p} phase is reported`);
  const plan = job.events.find((e) => e.type === 'plan');
  assert.equal(plan.files.length, 4, 'the team panel gets the parts of the game');
  const parts = job.events.filter((e) => e.type === 'agent' && e.id !== 'director');
  assert.ok(parts.some((e) => e.id === 'p4' && e.state === 'working') && parts.some((e) => e.id === 'p4' && e.state === 'done'), 'a part is shown working, then ready');
  assert.ok(parts.every((e) => e.model === MODELS.engineer), 'parts are made by the engineer model');
  assert.ok(job.events.some((e) => e.type === 'agent' && e.id === 'director' && e.state === 'done'));
  assert.ok(job.events.some((e) => e.type === 'notes' && /\[Director\]/.test(e.text)) && job.events.some((e) => e.type === 'notes' && /\[Engineer\]/.test(e.text)), 'notes from both agents reach the dashboard');
  assert.ok(job.events.some((e) => e.type === 'usage'));

  // --- onto the shelf ---
  const installed = installGame(job, meta, root);
  assert.equal(installed.slug, 'pitch-title');
  const dest = path.join(root, 'public', 'games', 'pitch-title');
  for (const f of ['main.js', 'scenes/play.js', 'tuning.json', 'assets/manifest.json', 'bot.js', 'kit/boot.js', `kit/${ENGINE.file}`, 'kit/LICENSES.txt', 'index.html', 'game.json', 'label.webp']) assert.ok(fs.existsSync(path.join(dest, f)), `${f} installed`);
  const html = fs.readFileSync(path.join(dest, 'index.html'), 'utf8');
  assert.match(html, /<script src="\.\/kit\/phaser\.min\.js"><\/script>\s*<script type="module" src="\.\/main\.js">/, 'the page loads the game\'s own copy of the engine, then the game');
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html), 'and nothing from the network');
  const json = JSON.parse(fs.readFileSync(path.join(dest, 'game.json'), 'utf8'));
  assert.equal(json.shell, 'gold');
  assert.equal(json.forge.mode, 'live');
  assert.equal(json.labelStyle, 'art', 'the approved artwork becomes the cartridge label');
  assert.equal(json.forge.pitch, 'Para one.\n\nPara two.');
  assert.equal(json.style, 'Retro pixel', 'the look is kept, for "games in this look"');
  assert.equal(json.forge.template, 'single-screen', 'how the game was made is kept with it');
  assert.equal(json.forge.qa.ok, true);
  assert.equal(json.controls, 'Arrows or WASD to move. Space to dash. P pauses.');
  assert.equal(installed.label, '/games/pitch-title/label.webp', 'the done screen gets the label to show');

  console.log(`forge live pipeline OK  (cost metered: $${job.cost.toFixed(2)} for this scripted run: Director $${job.usage.director.cost.toFixed(2)}, engineer $${job.usage.engineer.cost.toFixed(2)})`);
}

// ---------- the spending cap ----------
{
  const { client } = fakeClient({ director: [submitDesign(), signOff], engineer: [() => [use('e1', 'view', {})]] });
  const tight = new Job('test-budget', { ...spec, budgetUsd: 0.05 }, root);
  await assert.rejects(runLive(tight, { env: {}, client, runner: fakeRunner() }), /Budget reached/, 'the build stops at the spending cap');
}

// ---------- a game that cannot pass its gates does not ship ----------
{
  const { client, seen } = fakeClient({ director: [submitDesign(), signOff], engineer: [() => [use('e1', 'create', { path: 'plan.md', content: PLAN })], handOver('e2')] });
  const job = new Job('test-gates', { ...spec, tier: 'sketch' }, root);
  await assert.rejects(runLive(job, { env: {}, client, runner: fakeRunner({ alwaysFail: true }) }), /ran out of turns and the game does not pass its test play[\s\S]*FAIL Start, play, game over, restart/, 'failed gates end the build with the report');
  assert.equal(seen.engineer.length, engineerAgent.maxTurns.sketch, 'the engineer gets the turns of its tier, no more');
  assert.equal(seen.director.length, 1, 'and the Director is never asked to sign a failed game off');
  const reminders = seen.engineer.at(-1).messages.filter((m) => m.role === 'system');
  assert.equal(reminders.length, 1, 'one reminder near the end, as its own system message');
  assert.match(reminders[0].content, /Six turns are left/);
}

// ---------- no change rounds on a Quick sketch, and a hand-over needs a plan ----------
{
  const { client, seen } = fakeClient({
    director: [submitDesign(), () => [use('d-change', 'request_changes', { changes: 'Make the guards twice as fast, please.' })], signOff],
    engineer: [handOver('e0'), () => [use('e1', 'create', { path: 'plan.md', content: PLAN })], handOver('e2')],
  });
  const job = new Job('test-sketch', { ...spec, tier: 'sketch', pitch: null, draftId: '', aiLabel: false, title: 'My Own Title' }, root);
  const meta = await runLive(job, { env: {}, client, runner: fakeRunner({ failFirstFull: false }) });
  assert.match(seen.engineer[1].messages.at(-1).content[0].content, /plan\.md is missing/, 'a hand-over without a plan is turned away');
  assert.match(JSON.stringify(seen.director[2].messages.at(-1)), /No change rounds are left for this quality tier \(0\)/);
  assert.equal(seen.engineer.length, 3, 'so the engineer is not called again');
  assert.equal(meta.title, 'Director Title', 'with no approved pitch the Director names the game');
  assert.equal(meta.build.aiMade.label, false);
  assert.equal(seen.engineer[0].output_config.effort, engineerAgent.effort.sketch);
  assert.ok((seen.engineer[0].system[0].text.match(/<playbook name=/g) || []).length <= 5, 'a Quick sketch gets at most five playbooks');
}

// ---------- no browser on the machine: the static check still gates, and the record says so ----------
{
  const { client } = fakeClient({ director: [submitDesign(), signOff], engineer: [() => [use('e1', 'create', { path: 'plan.md', content: PLAN }), use('e2', 'playtest', {})], handOver('e3')] });
  const job = new Job('test-nobrowser', { ...spec, tier: 'standard' }, root);
  const meta = await runLive(job, { env: {}, client, runner: null });
  assert.equal(meta.build.qa.ok, null, 'without a browser the game is not marked as test-played');
  assert.match(meta.build.qa.note, /Only the static check ran/);
}

// ---------- once with the real headless browser, when there is one ----------
{
  let real = null;
  try {
    real = await createRunner();
  } catch (err) {
    if (!(err instanceof RunnerUnavailable)) throw err;
    console.log(`forge live pipeline: the run with a real browser was SKIPPED (${err.message})`);
  }
  if (real) {
    try {
      const { client, seen } = fakeClient({
        director: [submitDesign({ template: 'isometric' }), signOff],
        engineer: [
          () => [use('e1', 'create', { path: 'plan.md', content: PLAN }), use('e2', 'str_replace', { path: 'game/tuning.json', old_str: '"lives": 3', new_str: '"lives": 2' })],
          () => [use('e3', 'playtest', {}), use('e4', 'screenshot', { moment: 'title' })],
          handOver('e5'),
        ],
      });
      const job = new Job('test-real', { ...spec, tier: 'standard' }, root);
      const meta = await runLive(job, { env: {}, client, runner: real });
      const r = Object.fromEntries(seen.engineer[2].messages.at(-1).content.map((b) => [b.tool_use_id, b]));
      assert.match(r.e3.content, /^PASSED \(the quick set\)[\s\S]*PASS Controls: 8 of 8 directions move the player/, 'the engineer\'s playtest is a real test play');
      assert.equal(r.e4.content[0].type, 'image');
      assert.ok(Buffer.from(r.e4.content[0].source.data, 'base64').length > 3000, 'and its screenshot is a real picture');
      assert.equal(meta.build.qa.ok, true);
      assert.deepEqual(Object.keys(meta.build.qa.gates), ['boot', 'flow', 'controls', 'play', 'soak', 'replay', 'screens'], 'the hand-over ran every gate for real');
      const report = JSON.parse(fs.readFileSync(path.join(job.dir, 'qa', 'report.json'), 'utf8'));
      assert.ok(report.shots.length >= 5 && fs.existsSync(path.join(job.dir, 'qa', 'play-1280x720.png')), 'screenshots are kept as evidence');
      const sign = seen.director[1].messages.at(-1).content[0].content;
      assert.ok(Array.isArray(sign) && sign.some((b) => b.type === 'image'), 'the Director is shown the game before signing off');
      console.log(`forge live pipeline with a real browser OK  (${real.browser}: the scripted engineer's game passed every gate)`);
    } finally {
      await real.close();
    }
  }
}

// the player's own extras are cleaned before they get anywhere near a prompt
{
  const own = cleanOwnExtras(['  A day   and night cycle ', 'a day and night cycle', 'x', '<b>bold</b> boss', ...'abcdefg'.split('').map((c) => `extra ${c}`)]);
  assert.equal(own[0], 'A day and night cycle', 'whitespace is collapsed');
  assert.equal(own.filter((x) => /day and night/i.test(x)).length, 1, 'duplicates are dropped, whatever the case');
  assert.ok(!own.includes('x'), 'one letter is not an extra');
  assert.ok(own.every((x) => !/[<>]/.test(x)), 'no angle brackets');
  assert.equal(own.length, OWN_EXTRAS.max, 'at most the maximum');
  assert.ok(cleanOwnExtras(['y'.repeat(99)])[0].length <= OWN_EXTRAS.maxLength, 'long lines are cut');
  assert.deepEqual(cleanOwnExtras('not a list'), []);
}

// ---------- the preview step: pitch and artwork ----------
{
  const pitchClient = {
    beta: {
      messages: {
        stream: (params) => {
          assert.equal(params.model, MODELS.pitch);
          assert.match(params.messages[0].content, /snail/);
          const text = 'Sure!\n```json\n' + JSON.stringify({
            title: 'Snail Drift Extremely Long Name Here', tagline: 'Slow is the new fast.', long: 'You race a snail.\n\nIt gets faster.',
            features: ['Drift around corners', 'Laps get faster'], controls: 'Arrows.', genre: 'Racing', colors: ['#00ff88', 'nope'], art: 'A snail with a racing helmet.',
          }) + '\n```';
          return stream({ stop_reason: 'end_turn', usage: usage(1500, 1000), content: [{ type: 'text', text }] });
        },
      },
    },
  };
  const made = await makePitch({ ...spec, idea: 'a snail racing game', title: '' }, { env: {}, client: pitchClient });
  assert.equal(made.simulated, false);
  assert.equal(made.pitch.title.length <= 26, true, 'title is clipped');
  assert.equal(made.pitch.colors.length, 2, 'a bad colour falls back to the theme palette');
  assert.ok(made.cost > 0.01 && made.cost < 0.05, `pitch costs a few cents (${made.cost})`);

  const demo = await makePitch({ ...spec, mode: 'demo', idea: 'Ghost collects candy.' }, { env: {} });
  assert.equal(demo.simulated, true);
  assert.ok(demo.pitch.long.includes('\n\n') && demo.pitch.features.length >= 3);

  // artwork: no key -> simulated; with a key -> the OpenAI call
  const draft = { id: 'dart', spec, pitch: made.pitch };
  const none = await makeArtwork(draft, { env: {} }, root);
  assert.equal(none.simulated, true);

  const realFetch = globalThis.fetch;
  let sent = null;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), init, body: JSON.parse(init.body) };
    return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: Buffer.from('PNGDATA').toString('base64') }], usage: { input_tokens: 400, output_tokens: 3000 } }) };
  };
  const art = await makeArtwork(draft, { env: { OPENAI_API_KEY: 'sk-test', OPENAI_IMAGE_OPTIONS: '{"quality":"low"}' } }, root);
  assert.equal(sent.url, 'https://api.openai.com/v1/images/generations');
  assert.equal(sent.init.headers.Authorization, 'Bearer sk-test');
  assert.equal(sent.body.model, 'gpt-image-2.5-flare');
  assert.equal(sent.body.quality, 'low', 'OPENAI_IMAGE_OPTIONS is merged into the request');
  assert.match(sent.body.prompt, /no text/i, 'the prompt forbids lettering, the title is printed by the shelf');
  assert.equal(fs.readFileSync(path.join(draftDir(root, 'dart'), 'raw.png'), 'utf8'), 'PNGDATA');
  assert.ok(Math.abs(art.cost - (400 * 5 + 3000 * 30) / 1e6) < 1e-9, 'cost comes from the reported token usage');

  globalThis.fetch = async () => ({ ok: false, status: 403, statusText: 'Forbidden', json: async () => ({ error: { message: 'Your organization must be verified.' } }) });
  await assert.rejects(makeArtwork(draft, { env: { OPENAI_API_KEY: 'sk-test' } }, root), /403.*must be verified/);
  globalThis.fetch = realFetch;
}

fs.rmSync(root, { recursive: true, force: true });
console.log('forge pitch and artwork OK');
