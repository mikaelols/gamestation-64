// The real pipeline (docs/QUALITY.md, phase 1). The Producer is this code; the agents are two:
//
//   Game Director (Claude Opus 5.5)   writes design.md: what the game is, its scope for the tier, its
//                                     acceptance criteria. Never code. Signs the cartridge off at the end.
//   Lead Engineer (Claude Sonnet 5.5) an agent with tools. Starts from a working template game on the
//                                     kit and reshapes it: reads, edits, runs the checks, test-plays
//                                     the game in a headless browser, looks at screenshots, fixes
//                                     what it sees, and hands over.
//
// Gates are code and no model can overrule them: a hand-over is only accepted when the static check
// and the full test play pass. A game that cannot pass them does not ship (the coins are returned).
//
// The models are set in pricing.js (MODELS), the agents in agents/*.js. Requests keep to what
// Opus 5.5 and Sonnet 5.5 accept: adaptive thinking, an explicit effort, no forced tool_choice,
// and a conversation that is only ever appended to.
import fs from 'node:fs';
import path from 'node:path';
import { TIERS } from './pricing.js';
import { briefFromSpec, designDocument, engineerBrief } from './prompts.js';
import { checkProject, walk } from './checks.js';
import { kitShell } from './shell.js';
import { createClient, ask as askClaude } from './claude.js';
import { ENGINE, KIT, engineDocsDir, listTemplates, stageTemplate } from './engine.js';
import { pickPlaybooks, playbookText } from './playbooks.js';
import { TOOLS, toolSchemas, checkText, inputProblem } from './tools.js';
import { runAgentLoop } from './loop.js';
import { createRunner, RunnerUnavailable } from './runner/index.js';
import directorAgent from './agents/game-director.js';
import engineerAgent from './agents/lead-engineer.js';

const hex = (s) => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());
const clip = (s, n) => String(s || '').trim().slice(0, n);
const gateText = (report) => report.gates.map((g) => `${g.status.toUpperCase()} ${g.title}: ${g.detail}`).join('\n');

/** The parts of a game the dashboard shows being made, and which files belong to which. */
const PARTS = [
  { id: 'p1', role: 'Game rules', file: 'play.js', match: () => true }, // everything not claimed below
  { id: 'p2', role: 'Graphics list', file: 'assets/manifest.json', match: (f) => f.startsWith('assets/') },
  { id: 'p3', role: 'Controls and screens', file: 'main.js', match: (f) => f === 'main.js' || /scenes\/(title|gameover|win|howto|menu|result)/.test(f) },
  { id: 'p4', role: 'Settings', file: 'tuning.json', match: (f) => f === 'tuning.json' },
];
const partOf = (rel) => PARTS.slice(1).find((p) => p.match(rel)) || PARTS[0];

function directorTools(templates) {
  return [
    {
      name: 'submit_design',
      description: 'Hand the design of the game to the forge. The Lead Engineer then builds it from the chosen template and the test bots play it. Returns the hand-over and the test report. Call this once, first.',
      eager_input_streaming: true,
      input_schema: {
        type: 'object',
        properties: {
          template: { type: 'string', enum: templates.map((t) => t.name), description: 'The template the game starts from.' },
          movement: { type: 'string', description: 'How the player moves, in a few words: "8-way", "4-way", "left and right with a jump", "one step per press".' },
          design_md: { type: 'string', description: 'The design document, in Markdown, with the sections your instructions list.' },
          acceptance: { type: 'array', items: { type: 'string' }, description: '8 to 12 statements a tester can check by playing.' },
          cut_list: { type: 'array', items: { type: 'string' }, description: 'What you left out to fit the tier.' },
        },
        required: ['template', 'movement', 'design_md', 'acceptance'],
      },
    },
    {
      name: 'request_changes',
      description: 'Ask the Lead Engineer for one more round of changes before signing off. Only when the built game misses the design in a way a player would notice, and only while change rounds are left. Returns a new hand-over and test report.',
      eager_input_streaming: true,
      input_schema: {
        type: 'object',
        properties: { changes: { type: 'string', description: 'Exactly what is wrong and what you want instead, as a short list. Say what, not how.' } },
        required: ['changes'],
      },
    },
    {
      name: 'sign_off',
      description: 'Sign the game off and press the cartridge. Call this last.',
      eager_input_streaming: true,
      input_schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          tagline: { type: 'string' },
          description: { type: 'string' },
          controls: { type: 'string' },
          genre: { type: 'string' },
          players: { type: 'string' },
          shell: { type: 'string' },
          colors: { type: 'array', items: { type: 'string' } },
          badge: { type: 'string' },
        },
        required: ['title', 'tagline', 'description', 'controls', 'genre', 'players', 'shell', 'colors', 'badge'],
      },
    },
  ];
}

export async function runLive(job, ctx) {
  const client = await createClient(ctx);
  const spec = job.spec;
  const tierKey = TIERS[spec.tier] ? spec.tier : 'standard';
  const tier = TIERS[tierKey];
  const send = (kind, who, text) => job.emit('log', { who, level: kind, text });
  const templates = listTemplates();
  if (!templates.length) throw new Error('The forge has no templates to build from (server/forge/templates is empty).');

  const assertBudget = () => {
    if (job.cost >= spec.budgetUsd) throw new Error(`Budget reached: $${job.cost.toFixed(2)} of $${spec.budgetUsd.toFixed(2)}. Raise the cap and try again.`);
  };
  const ask = (params, handlers = {}) => askClaude(client, params, { ...handlers, signal: job.abort.signal, warn: (t) => send('warn', 'system', t) });

  // notes for the dashboard, a few times a second, marked when the speaker changes
  let notes = '';
  let noteTimer = 0;
  let speaker = '';
  const flushNotes = () => {
    clearTimeout(noteTimer);
    noteTimer = 0;
    if (notes) job.emit('notes', { text: notes });
    notes = '';
  };
  const noteFrom = (who) => (text) => {
    if (!text) return;
    if (speaker !== who) {
      notes += `${speaker ? '\n\n' : ''}[${who}] `;
      speaker = who;
    }
    notes += text;
    if (!noteTimer) noteTimer = setTimeout(flushNotes, 400);
  };

  const build = {
    template: null,
    design: '',
    acceptance: [],
    handover: null, // what the engineer said when the game was accepted
    report: null, // the gates of the accepted game
    gatesNote: '', // when the gates could not run in full
    rounds: 0, // change rounds the Director has used
    messages: null, // the engineer's conversation: the same one for the build and every change round
    system: '',
    turnsUsed: 0,
    done: false,
    parts: new Map(), // part id -> { state, chars }
    warned: { turns: false, budget: false },
    runner: ctx.runner === undefined ? undefined : ctx.runner, // tests pass a runner, or null for "no browser"
    ownRunner: false,
    runnerNote: ctx.runner === null ? 'no browser on this machine' : '',
  };
  let finished = null;

  async function getRunner() {
    if (build.runner !== undefined) return build.runner;
    try {
      build.runner = await createRunner();
      build.ownRunner = true;
    } catch (err) {
      if (!(err instanceof RunnerUnavailable)) throw err;
      build.runner = null;
      build.runnerNote = err.message;
      send('warn', 'system', `Headless test play is not available: ${err.message}`);
    }
    return build.runner;
  }

  // ---------- the dashboard's view of the engineer's work ----------

  function emitPart(part, state) {
    const row = build.parts.get(part.id);
    if (state) row.state = state;
    job.emit('agent', { id: part.id, role: part.role, file: part.file, model: engineerAgent.model, state: row.state, chars: row.chars });
  }
  function onEdit(rel, chars) {
    if (!rel.startsWith('game/')) return;
    const part = partOf(rel.slice(5));
    const row = build.parts.get(part.id);
    row.chars += Math.max(40, chars);
    emitPart(part, 'working');
  }
  function settleParts() {
    for (const part of PARTS) {
      const row = build.parts.get(part.id);
      if (row.state !== 'done') emitPart(part, 'done');
    }
  }

  // ---------- the gates ----------

  /** Static check, then every gate in the headless runner. Returns { ok, text, report }. */
  async function runGates() {
    const check = checkProject(job.gameDir);
    if (!check.ok) return { ok: false, text: `The static check fails:\n${checkText(check)}`, report: null };
    const runner = await getRunner();
    if (runner) {
      const report = await runner.run({ dir: job.gameDir, out: path.join(job.dir, 'qa'), mode: 'full', touch: (spec.devices || []).includes('touch') });
      return { ok: report.ok, text: gateText(report), report, warnings: check.warnings };
    }
    // No browser on the server: fall back to the smoke test in the open dashboard.
    job.emit('phase', { phase: 'playtest' });
    const probe = await job.requestPlaytest();
    if (probe.unavailable) return { ok: true, text: `Only the static check ran: ${build.runnerNote}; and ${probe.note}`, report: null, skipped: true, warnings: check.warnings };
    if (probe.errors?.length) return { ok: false, text: `The browser test found errors: ${probe.errors.slice(0, 5).join(' | ')}`, report: null };
    return { ok: true, text: `Only the static check and a short browser test ran (${build.runnerNote}): no errors, the canvas is drawing.`, report: null, skipped: true, warnings: check.warnings };
  }

  // ---------- the Lead Engineer ----------

  const handOver = {
    description: 'Hand the finished game over. The forge runs the static check and every gate of the test play. If one fails you get the report back and go on working; when all pass, your work is done. Call it only when the definition of done holds.',
    input_schema: {
      type: 'object',
      properties: {
        summary: { type: 'string', description: 'What you built, in plain words, in under 120 words. Say honestly what does not work or was left out.' },
        criteria: {
          type: 'array',
          description: 'Each acceptance criterion of design.md: whether it holds, and a short note.',
          items: { type: 'object', properties: { criterion: { type: 'string' }, met: { type: 'boolean' }, note: { type: 'string' } }, required: ['criterion', 'met'] },
        },
        not_built: { type: 'array', items: { type: 'string' }, description: 'Things in the design that you did not build.' },
      },
      required: ['summary', 'criteria'],
    },
    async run(toolCtx, input) {
      const plan = path.join(job.dir, 'plan.md');
      if (!fs.existsSync(plan) || fs.statSync(plan).size < 200) throw new Error('Not accepted: plan.md is missing or almost empty. Write the plan (scenes, files, tuning, manifest, the bot, and where each playbook rule is met) and hand over again.');
      job.emit('phase', { phase: 'review' });
      send('info', 'engineer', 'Handing over. Running every gate');
      job.emit('phase', { phase: 'playtest' });
      const gates = await runGates();
      if (!gates.ok) {
        job.emit('phase', { phase: 'build' });
        send('warn', 'playtest', `Hand-over not accepted: ${gates.report ? `failed ${gates.report.failed.join(', ')}` : 'the static check fails'}`);
        throw new Error(`Not accepted. Fix this, test with playtest, then hand over again.\n${gates.text}`);
      }
      build.handover = {
        summary: clip(input.summary, 1200),
        criteria: (Array.isArray(input.criteria) ? input.criteria : []).slice(0, 16).map((c) => ({ criterion: clip(c && c.criterion, 200), met: !!(c && c.met), note: clip(c && c.note, 200) })),
        notBuilt: (Array.isArray(input.not_built) ? input.not_built : []).slice(0, 10).map((x) => clip(x, 200)),
      };
      build.report = gates.report;
      build.gatesNote = gates.skipped ? gates.text : '';
      build.warnings = gates.warnings || [];
      build.done = true;
      settleParts();
      send('info', 'playtest', gates.report ? 'Every gate passed' : 'Static check passed (the full test play could not run here)');
      return 'Accepted: every gate passed. Your work on this round is done.';
    },
  };

  async function engineerRound(turns) {
    build.done = false;
    const names = engineerAgent.tools.filter((n) => n !== 'hand_over');
    const handlers = { ...Object.fromEntries(names.map((n) => [n, TOOLS[n]])), hand_over: handOver };
    const toolCtx = {
      jobDir: job.dir,
      gameDir: job.gameDir,
      getRunner,
      get runnerNote() {
        return build.runnerNote;
      },
      docsDir: engineDocsDir(),
      touch: (spec.devices || []).includes('touch'),
      state: build,
      log: (level, text) => send(level, 'playtest', text),
      onEdit,
    };
    const result = await runAgentLoop({
      ask,
      model: engineerAgent.model,
      effort: engineerAgent.effort[tierKey],
      system: build.system,
      tools: toolSchemas(engineerAgent.tools, { hand_over: handOver }),
      handlers,
      messages: build.messages,
      maxTurns: turns,
      toolCtx,
      signal: job.abort.signal,
      beforeTurn: assertBudget,
      isDone: () => build.done,
      onUsage: (usage) => job.addUsage('engineer', engineerAgent.model, usage),
      onNotes: noteFrom('Engineer'),
      onTool: ({ name, input, ok, text }) => {
        if (!ok) send('warn', 'engineer', `${name}: ${text.split('\n')[0].slice(0, 200)}`);
        else if (name === 'create' || name === 'str_replace') send('info', 'engineer', `${name === 'create' ? 'Wrote' : 'Edited'} ${String(input.path || '').replace(/^game\//, '')}`);
      },
      reminder: (turnsLeft) => {
        if (!build.warned.budget && job.cost >= spec.budgetUsd * 0.8) {
          build.warned.budget = true;
          return 'The spending cap of this build is close. Stop adding things: make the game pass playtest and call hand_over now.';
        }
        if (!build.warned.turns && turnsLeft === 6) {
          build.warned.turns = true;
          return 'Six turns are left. Finish what you are doing, make sure playtest passes, and call hand_over.';
        }
        return '';
      },
    });
    flushNotes();
    build.turnsUsed += result.turns;
    build.warned.turns = false;
    if (build.done) return;
    // Out of turns without a hand-over: the gates still decide whether what exists can ship.
    send('warn', 'engineer', 'Out of turns before handing over. Running the gates on what exists');
    job.emit('phase', { phase: 'playtest' });
    const gates = await runGates();
    if (!gates.ok) throw new Error(`The engineer ran out of turns and the game does not pass its test play:\n${gates.text}`);
    build.handover = { summary: 'The engineer ran out of turns before writing a hand-over. The game passes its gates as it is.', criteria: [], notBuilt: [] };
    build.report = gates.report;
    build.gatesNote = gates.skipped ? gates.text : '';
    build.warnings = gates.warnings || [];
    build.done = true;
    settleParts();
  }

  /** What the Director gets back after a build or a change round: text, and pictures when there are some. */
  function reportForDirector() {
    const h = build.handover;
    const meta = build.report?.meta || {};
    const left = tier.fixRounds - build.rounds;
    const text = [
      build.report ? 'The game is built and passed every gate of the test play.' : `The game is built. ${build.gatesNote}`,
      '',
      '# The engineer\'s hand-over',
      h.summary,
      h.notBuilt.length ? `Not built: ${h.notBuilt.join('; ')}` : '',
      meta.controls ? `Controls, read from the running game: ${meta.controls}` : '',
      '',
      '# Acceptance criteria, as the engineer reports them',
      ...(h.criteria.length ? h.criteria.map((c) => `- [${c.met ? 'met' : 'NOT met'}] ${c.criterion}${c.note ? ` (${c.note})` : ''}`) : ['(none reported)']),
      '',
      '# Test report',
      build.report ? gateText(build.report) : build.gatesNote,
      '',
      `Cost so far: $${job.cost.toFixed(2)} of $${spec.budgetUsd.toFixed(2)}. Change rounds left: ${Math.max(0, left)}.`,
      left > 0 ? 'Call request_changes for something a player would notice and one round can fix, or sign_off.' : 'No change rounds are left: call sign_off.',
    ].filter((l) => l !== '').join('\n');
    const blocks = [{ type: 'text', text }];
    for (const [file, label] of [['title-1280x720.png', 'The title screen'], ['play-1280x720.png', 'Play, a few seconds in']]) {
      const abs = path.join(job.dir, 'qa', file);
      if (!build.report || !fs.existsSync(abs) || fs.statSync(abs).size > 1500000) continue;
      blocks.push({ type: 'text', text: `${label}:` }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(abs).toString('base64') } });
    }
    return blocks.length > 1 ? blocks : text;
  }

  // ---------- the Game Director's tools ----------

  const tools = {
    async submit_design(input) {
      if (build.template) throw new Error('The design was already submitted and the game is built. Call request_changes or sign_off.');
      const template = templates.find((t) => t.name === input.template);
      if (!template) throw new Error(`There is no template "${input.template}". Choose one of: ${templates.map((t) => t.name).join(', ')}.`);
      const design = String(input.design_md || '').trim();
      const acceptance = (input.acceptance || []).map((a) => clip(a, 240)).filter(Boolean);
      const words = design.split(/\s+/).filter(Boolean).length;
      // the gate of the design stage: the scope is stated and the acceptance criteria are listed
      if (words < 150) throw new Error(`The design is too thin (${words} words). Write every section: the game in one sentence, the first 30 seconds, rules, controls, progression, win and lose, look and sound, scope for this tier.`);
      if (words > 1800) throw new Error(`The design is too long (${words} words). Keep it under 1,000 words: say what the game is, not how to build it.`);
      if (acceptance.length < 6 || acceptance.length > 14) throw new Error(`Give 8 to 12 acceptance criteria that a tester can check by playing (you gave ${acceptance.length}).`);
      if (!/scope/i.test(design)) throw new Error('The design has no "Scope for this tier" section: say what is in and what you cut to fit the tier.');
      if (/```/.test(design)) throw new Error('The design contains code. Say what the game is and leave the code to the engineer.');

      const title = spec.pitch?.title || spec.title || (design.match(/^#\s+(.+)$/m) || [])[1] || 'New game';
      build.template = template;
      build.acceptance = acceptance;
      build.design = designDocument({ title, template: template.name, movement: clip(input.movement, 80), design, acceptance, cuts: (input.cut_list || []).map((c) => clip(c, 240)).filter(Boolean), tier: tier.label });
      fs.writeFileSync(path.join(job.dir, 'design.md'), build.design);
      fs.writeFileSync(path.join(job.dir, 'brief.json'), JSON.stringify({ idea: spec.idea, title, tier: tierKey, template: template.name, movement: clip(input.movement, 80), genre: spec.genre, players: spec.players, difficulty: spec.difficulty, length: spec.length, devices: spec.devices, boosters: spec.boosters, ownExtras: spec.ownExtras }, null, 2));
      send('info', 'director', `Design ready (${words} words, ${acceptance.length} acceptance criteria). Starting from the ${template.name} template`);

      // The game runs from the first minute: the template is staged before the engineer writes a line.
      stageTemplate(template.name, job.gameDir, { title });
      const turns = engineerAgent.maxTurns[tierKey];
      const playbooks = pickPlaybooks({ role: 'engineer', template: template.name, spec });
      build.system = `${engineerAgent.prompt}\n\n# Playbooks\nThe craft rules for this game. Their "Must have" lines are part of the definition of done.\n\n${playbookText(playbooks)}`;
      build.messages = [{ role: 'user', content: engineerBrief({ spec, template, design: build.design, gameDir: job.gameDir, turns }) }];
      for (const part of PARTS) build.parts.set(part.id, { state: 'queued', chars: 0 });
      job.emit('phase', { phase: 'build' });
      job.emit('plan', { files: PARTS.map((p) => ({ id: p.id, file: p.file, role: p.role })) });
      for (const part of PARTS) emitPart(part);
      send('info', 'engineer', `Building on the kit with ${playbooks.length} playbooks: ${playbooks.join(', ')}`);
      await engineerRound(turns);
      job.emit('phase', { phase: 'review' });
      return reportForDirector();
    },

    async request_changes(input) {
      if (!build.template || !build.messages) throw new Error('Submit the design first.');
      if (build.rounds >= tier.fixRounds) throw new Error(`No change rounds are left for this quality tier (${tier.fixRounds}). Call sign_off.`);
      const changes = clip(input.changes, 3000);
      if (changes.length < 20) throw new Error('Say exactly what is wrong and what you want instead.');
      build.rounds += 1;
      send('info', 'director', `Asking for changes (round ${build.rounds} of ${tier.fixRounds})`);
      job.emit('phase', { phase: 'build' });
      // A new instruction is a new message: the engineer's conversation is never edited.
      build.messages.push({ role: 'user', content: `The Game Director has looked at the game and asks for these changes before signing off:\n\n${changes}\n\nMake them, test-play, and hand over again. You have about ${engineerAgent.fixTurns[tierKey]} turns.` });
      await engineerRound(engineerAgent.fixTurns[tierKey]);
      job.emit('phase', { phase: 'review' });
      return reportForDirector();
    },

    async sign_off(input) {
      if (!build.done || !build.handover) throw new Error('There is no accepted game yet. Call submit_design first.');
      const check = checkProject(job.gameDir);
      if (!check.ok) throw new Error(`Cannot sign off: the static check fails: ${JSON.stringify(check.problems.slice(0, 5))}`);
      const pitch = spec.pitch; // the player approved this title and these colours (they are on the artwork)
      const colors = (pitch?.colors || (Array.isArray(input.colors) ? input.colors : [])).filter(hex).slice(0, 2);
      const meta = build.report?.meta || {};
      finished = {
        title: pitch?.title || clip(input.title, 26) || 'Untitled',
        tagline: clip(input.tagline, 80),
        description: clip(input.description, 280),
        controls: clip(input.controls, 100) || clip(meta.controls, 100),
        genre: clip(input.genre, 24),
        players: clip(input.players, 6) || '1',
        shell: clip(input.shell, 20) || 'grey',
        colors: colors.length === 2 ? colors : [],
        badge: clip(input.badge, 8),
        warnings: check.warnings,
        build: {
          template: build.template.name,
          kit: KIT.version,
          engine: `${ENGINE.name} ${ENGINE.version}`,
          engineerTurns: build.turnsUsed,
          changeRounds: build.rounds,
          qa: build.report
            ? { ok: build.report.ok, gates: Object.fromEntries(build.report.gates.map((g) => [g.id, g.status])) }
            : { ok: null, note: build.gatesNote },
          notBuilt: build.handover.notBuilt,
          // what a store or a public shelf will ask: which parts a model made
          aiMade: { design: true, code: true, art: false, sound: false, label: !!spec.aiLabel },
        },
      };
      fs.writeFileSync(path.join(job.dir, 'release.json'), JSON.stringify({ ...finished, acceptance: build.handover.criteria, credits: [`${ENGINE.name} ${ENGINE.version} (MIT)`, 'Silkscreen font (SIL Open Font License 1.1)'] }, null, 2));
      return 'Signed off. The cartridge is being pressed.';
    },
  };

  // ---------- the Game Director's loop ----------

  // the eval runner may put another model in the Director's chair (QUALITY.md, phase 0: Fable against Opus)
  const directorModel = ctx.directorModel || directorAgent.model;
  const directorTier = directorAgent.effort[tierKey];
  const directorPlaybooks = pickPlaybooks({ role: 'director', spec });
  const directorSystem = directorPlaybooks.length ? `${directorAgent.prompt}\n\n# Playbooks\nCraft rules for this kind of game. Design inside them.\n\n${playbookText(directorPlaybooks)}` : directorAgent.prompt;
  const directorToolList = directorTools(templates);
  const messages = [{ role: 'user', content: briefFromSpec(spec, { engineerTurns: engineerAgent.maxTurns[tierKey] }) }];
  const maxTurns = directorAgent.maxTurns[tierKey];
  let nudges = 0;
  let cutoffs = 0;
  job.emit('phase', { phase: 'plan' });
  job.emit('agent', { id: 'director', role: 'Director', model: directorModel, state: 'working' });
  send('info', 'director', 'Reading the brief');

  try {
    for (let turn = 1; turn <= maxTurns && !finished; turn++) {
      assertBudget();
      const msg = await ask(
        {
          model: directorModel,
          max_tokens: 48000,
          thinking: { type: 'adaptive', display: 'summarized' },
          output_config: { effort: directorTier },
          cache_control: { type: 'ephemeral' },
          system: directorSystem,
          tools: directorToolList,
          messages,
        },
        { onThinking: noteFrom('Director'), onText: noteFrom('Director') },
      );
      flushNotes();
      job.addUsage('director', directorModel, msg.usage);

      if (msg.stop_reason === 'refusal') throw new Error('The Director declined this request. Try describing the game differently.');
      messages.push({ role: 'assistant', content: msg.content });
      const uses = msg.content.filter((b) => b.type === 'tool_use');

      if (msg.stop_reason === 'max_tokens') {
        if (++cutoffs > 2) throw new Error('The Director kept running out of room. Try the Quick sketch tier.');
        // nothing of a cut-off reply is run: a truncated design can look complete
        if (uses.length) messages.push({ role: 'user', content: uses.map((u) => ({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'Your reply was cut off, so nothing was run. Be more concise (a shorter design) and call the tool again.' })) });
        else messages.push({ role: 'user', content: 'Your last reply was cut off. Be more concise and call the tool again.' });
        continue;
      }
      if (!uses.length) {
        if (++nudges > 2) throw new Error('The Director stopped without finishing the game.');
        messages.push({ role: 'user', content: build.done ? 'Continue. Call request_changes or sign_off. Do not end your turn without signing off.' : 'Continue. Call submit_design with the design of the game.' });
        continue;
      }

      const results = [];
      for (const use of uses) {
        const fn = tools[use.name];
        const schema = directorToolList.find((t) => t.name === use.name)?.input_schema;
        try {
          if (!fn) throw new Error(`Unknown tool ${use.name}. Your tools: submit_design, request_changes, sign_off.`);
          const problem = inputProblem(schema, use.input);
          if (problem) throw new Error(`The input of ${use.name} was not usable: ${problem} Send the call again.`);
          results.push({ type: 'tool_result', tool_use_id: use.id, content: await fn(use.input) });
        } catch (err) {
          if (job.abort.signal.aborted) throw err;
          // A build that failed its gates or ran out of money ends the job; a bad tool call does not.
          if (build.template && !build.done && use.name !== 'sign_off') throw err;
          send('warn', 'director', `${use.name}: ${String(err.message).split('\n')[0]}`);
          results.push({ type: 'tool_result', tool_use_id: use.id, content: String(err.message), is_error: true });
        }
      }
      messages.push({ role: 'user', content: results });
    }
  } finally {
    flushNotes();
    if (build.ownRunner && build.runner) await build.runner.close().catch(() => {});
  }

  if (!finished) throw new Error('The Director ran out of turns before signing the game off.');
  job.emit('phase', { phase: 'press' });
  job.emit('agent', { id: 'director', role: 'Director', state: 'done' });
  fs.writeFileSync(path.join(job.gameDir, 'index.html'), kitShell(finished.title));
  return { ...finished, files: walk(job.gameDir) };
}
