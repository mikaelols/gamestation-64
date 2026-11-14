// The real pipeline: one Director agent (Claude Opus 5.5) plans, designs and delegates; several
// Builder agents (Claude Sonnet 5.5) write one file each, in parallel; the Director reviews, asks for
// a browser playtest, orders fixes and finally signs off the cartridge. The models are set in
// pricing.js (MODELS). The Director's request keeps to what Opus 5.5 and Fable 5.2 both accept:
// adaptive thinking, an explicit effort, and no forced tool_choice.
import fs from 'node:fs';
import path from 'node:path';
import { MODELS, TIERS } from './pricing.js';
import { DIRECTOR_SYSTEM, BUILDER_SYSTEM, briefFromSpec, builderPrompt } from './prompts.js';
import { checkProject, walk } from './checks.js';
import { gameShell } from './shell.js';
import { createClient, ask as askClaude } from './claude.js';

const TOOLS = [
  {
    name: 'delegate_tasks',
    description:
      'Hand files to builder agents. They write in parallel, each one file, and cannot see each other. Returns per-file status, line counts, exports and the automatic check result (syntax, imports). Use for the first build and for fix rounds.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        design_doc: {
          type: 'string',
          description: 'The full design contract shared with every builder. Required the first time; later calls may omit it to reuse the previous one.',
        },
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              file: { type: 'string', description: 'Relative path such as main.js or entities.js' },
              role: { type: 'string', description: 'Short name for the builder, such as "Engine" or "Sound designer"' },
              brief: { type: 'string', description: 'What this file must implement, edge cases, and for a fix round exactly what is wrong.' },
            },
            required: ['file', 'role', 'brief'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'read_file',
    description: 'Read a file a builder wrote (to review it before deciding on fixes). Large files are truncated.',
    input_schema: { type: 'object', properties: { file: { type: 'string' } }, required: ['file'] },
  },
  {
    name: 'playtest',
    description:
      'Load the game in a real browser for a few seconds, press some keys and report script errors, console errors and whether the canvas drew anything.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'finish',
    description: 'Sign off the game and press the cartridge. Call this last.',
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

function safeJoin(root, rel) {
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(path.resolve(root) + path.sep)) throw new Error(`Path escapes the game folder: ${rel}`);
  return abs;
}

function extractCode(text) {
  const blocks = [...text.matchAll(/```[a-z]*\n([\s\S]*?)```/gi)].map((m) => m[1]);
  if (blocks.length) return blocks.sort((a, b) => b.length - a.length)[0].trim() + '\n';
  const open = text.match(/```[a-z]*\n([\s\S]*)$/i); // cut off before the closing fence
  if (open) return open[1].trim() + '\n';
  return text.trim() + '\n';
}

const hex = (s) => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());

export async function runLive(job, ctx) {
  const client = await createClient(ctx);
  const spec = job.spec;
  const tier = TIERS[spec.tier] || TIERS.standard;
  const send = (kind, who, text) => job.emit('log', { who, level: kind, text });

  const assertBudget = () => {
    if (job.cost >= spec.budgetUsd) throw new Error(`Budget reached: $${job.cost.toFixed(2)} of $${spec.budgetUsd.toFixed(2)}. Raise the cap and try again.`);
  };

  const ask = (params, handlers = {}) =>
    askClaude(client, params, { ...handlers, signal: job.abort.signal, warn: (t) => send('warn', 'system', t) });

  fs.writeFileSync(path.join(job.gameDir, 'index.html'), gameShell(spec.title || 'New game'));

  const state = {
    designDoc: '',
    delegations: 0,
    fileIds: new Map(), // file -> builder id
    playtested: false,
    lastPlaytest: null,
    finished: null,
  };

  // ---------- builders ----------

  async function runBuilder(task, check) {
    let id = state.fileIds.get(task.file);
    if (!id) {
      id = `b${state.fileIds.size + 1}`;
      state.fileIds.set(task.file, id);
    }
    const abs = safeJoin(job.gameDir, task.file);
    const existing = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    const others = [...state.fileIds.keys()].filter((f) => f !== task.file);
    const problems = (check?.problems || []).filter((p) => p.file === task.file).map((p) => p.message);
    job.emit('agent', { id, role: task.role, file: task.file, model: MODELS.builder, state: 'working', chars: 0 });
    let chars = 0;
    let last = 0;
    try {
      const msg = await ask(
        {
          model: MODELS.builder,
          max_tokens: 40000,
          system: BUILDER_SYSTEM,
          output_config: { effort: tier.effort.builder },
          messages: [{ role: 'user', content: builderPrompt({ designDoc: state.designDoc, task, others, existing, problems }) }],
        },
        {
          onText: (t) => {
            chars += t.length;
            const now = Date.now();
            if (now - last > 600) {
              last = now;
              job.emit('agent', { id, role: task.role, file: task.file, state: 'working', chars });
            }
          },
        },
      );
      job.addUsage('builders', MODELS.builder, msg.usage);
      if (msg.stop_reason === 'refusal') throw new Error('The model declined to write this file.');
      if (msg.stop_reason === 'max_tokens') throw new Error('The file was cut off (too long). Split it into smaller files.');
      const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const code = extractCode(text);
      if (code.length < 60) throw new Error('The builder returned no code.');
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, code);
      const lines = code.split('\n').length;
      job.emit('agent', { id, role: task.role, file: task.file, state: 'done', chars: code.length, lines });
      send('info', id, `${task.file} written (${lines} lines)`);
      return { file: task.file, ok: true, lines };
    } catch (err) {
      if (job.abort.signal.aborted) throw err;
      job.emit('agent', { id, role: task.role, file: task.file, state: 'failed', detail: String(err.message).slice(0, 160) });
      send('error', id, `${task.file} failed: ${err.message}`);
      return { file: task.file, ok: false, error: String(err.message) };
    }
  }

  // ---------- director tools ----------

  const summary = (check, results) =>
    JSON.stringify({
      builders: results,
      check: { ok: check.ok, problems: check.problems, warnings: check.warnings },
      files: check.files,
    });

  const tools = {
    async delegate_tasks(input) {
      if (!Array.isArray(input.tasks) || !input.tasks.length) throw new Error('tasks must be a non-empty array.');
      if (input.design_doc) state.designDoc = String(input.design_doc);
      if (!state.designDoc) throw new Error('The first delegate_tasks call must include design_doc.');
      if (state.delegations >= 1 + tier.fixRounds) throw new Error('No delegation rounds left for this quality tier. Fix nothing more, just finish.');
      if (state.delegations === 0 && input.tasks.length > tier.maxBuilders) {
        throw new Error(`This tier allows at most ${tier.maxBuilders} builder files. Merge some files and delegate again.`);
      }
      for (const t of input.tasks) {
        if (typeof t.file !== 'string' || !/^[\w\-./]+\.m?js$/.test(t.file) || t.file.includes('..')) {
          throw new Error(`Invalid file name "${t.file}". Use a relative path ending in .js.`);
        }
        if (typeof t.role !== 'string' || typeof t.brief !== 'string') throw new Error('Each task needs a role and a brief.');
      }
      state.delegations += 1;
      const first = state.delegations === 1;
      job.emit('phase', { phase: first ? 'build' : 'review' });
      if (first) {
        for (const t of input.tasks) state.fileIds.set(t.file, `b${state.fileIds.size + 1}`);
        job.emit('plan', { files: input.tasks.map((t) => ({ id: state.fileIds.get(t.file), file: t.file, role: t.role })) });
      }
      send('info', 'director', `${first ? 'Delegating' : 'Re-delegating'} ${input.tasks.length} file${input.tasks.length > 1 ? 's' : ''} to Sonnet builders`);
      for (const t of input.tasks) {
        const id = state.fileIds.get(t.file) || `b${state.fileIds.size + 1}`;
        state.fileIds.set(t.file, id);
        job.emit('agent', { id, role: t.role, file: t.file, model: MODELS.builder, state: 'queued', chars: 0 });
      }
      const before = first ? null : checkProject(job.gameDir);
      assertBudget();
      const results = await Promise.all(input.tasks.map((t) => runBuilder(t, before)));
      state.playtested = false;
      job.emit('phase', { phase: 'review' });
      return summary(checkProject(job.gameDir), results);
    },

    async read_file(input) {
      const abs = safeJoin(job.gameDir, String(input.file || ''));
      if (!fs.existsSync(abs)) throw new Error(`No such file: ${input.file}`);
      const text = fs.readFileSync(abs, 'utf8');
      return text.length > 60000 ? `${text.slice(0, 60000)}\n/* ...truncated, ${text.length} characters in total */` : text;
    },

    async playtest() {
      if (!tier.playtest) throw new Error('The playtest tool is not part of this quality tier.');
      const check = checkProject(job.gameDir);
      if (!check.ok) throw new Error('Fix the static check problems first, the game cannot load yet.');
      job.emit('phase', { phase: 'playtest' });
      send('info', 'director', 'Playtesting in a real browser frame');
      const report = await job.requestPlaytest();
      state.playtested = true;
      state.lastPlaytest = report;
      if (report.unavailable) send('warn', 'system', `Playtest unavailable: ${report.note}`);
      else send(report.errors?.length ? 'warn' : 'info', 'playtest', report.errors?.length ? `${report.errors.length} error(s) found` : 'No errors. Canvas is drawing.');
      return JSON.stringify(report);
    },

    async finish(input) {
      const check = checkProject(job.gameDir);
      if (!check.ok) throw new Error(`Cannot finish: the static check still fails: ${JSON.stringify(check.problems)}`);
      if (tier.playtest && !state.playtested) throw new Error('Run the playtest tool before finishing.');
      const errs = state.lastPlaytest?.errors || [];
      if (errs.length && state.delegations < 1 + tier.fixRounds) {
        throw new Error(`The last playtest still shows errors: ${JSON.stringify(errs.slice(0, 5))}. Fix them with delegate_tasks first.`);
      }
      const clip = (s, n) => String(s || '').trim().slice(0, n);
      const pitch = spec.pitch; // the player approved this title and these colours (they are on the artwork)
      const colors = (pitch?.colors || (Array.isArray(input.colors) ? input.colors : [])).filter(hex).slice(0, 2);
      state.finished = {
        title: pitch?.title || clip(input.title, 26) || 'Untitled',
        tagline: clip(input.tagline, 80),
        description: clip(input.description, 280),
        controls: clip(input.controls, 100),
        genre: clip(input.genre, 24),
        players: clip(input.players, 6) || '1',
        shell: clip(input.shell, 20) || 'grey',
        colors: colors.length === 2 ? colors : [],
        badge: clip(input.badge, 8),
        warnings: check.warnings,
      };
      return 'Signed off. The cartridge is being pressed.';
    },
  };

  // ---------- the director's loop ----------

  const messages = [{ role: 'user', content: briefFromSpec(spec) }];
  const maxTurns = 8 + tier.fixRounds * 3;
  let nudges = 0;
  let cutoffs = 0;
  job.emit('phase', { phase: 'plan' });
  job.emit('agent', { id: 'director', role: 'Director', model: MODELS.director, state: 'working' });
  send('info', 'director', 'Reading the brief');

  for (let turn = 1; turn <= maxTurns && !state.finished; turn++) {
    assertBudget();
    let notes = '';
    let noteTimer = 0;
    const flushNotes = () => {
      if (notes) job.emit('notes', { text: notes });
      notes = '';
    };
    const addNotes = (t) => {
      notes += t;
      if (!noteTimer) noteTimer = setTimeout(() => { noteTimer = 0; flushNotes(); }, 400);
    };
    const msg = await ask(
      {
        model: MODELS.director,
        max_tokens: 48000,
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: tier.effort.director },
        cache_control: { type: 'ephemeral' },
        system: DIRECTOR_SYSTEM,
        tools: TOOLS.filter((t) => t.name !== 'playtest' || tier.playtest),
        messages,
      },
      {
        onThinking: addNotes,
        onText: addNotes,
      },
    );
    clearTimeout(noteTimer);
    flushNotes();
    job.addUsage('director', MODELS.director, msg.usage);

    if (msg.stop_reason === 'refusal') throw new Error('The Director declined this request. Try describing the game differently.');
    messages.push({ role: 'assistant', content: msg.content });

    if (msg.stop_reason === 'max_tokens') {
      if (++cutoffs > 2) throw new Error('The Director kept running out of room. Try the Quick sketch tier.');
      messages.push({ role: 'user', content: 'Your last reply was cut off. Be more concise (a shorter design_doc) and call the tool again.' });
      continue;
    }

    const uses = msg.content.filter((b) => b.type === 'tool_use');
    if (!uses.length) {
      if (++nudges > 2) throw new Error('The Director stopped without finishing the game.');
      messages.push({ role: 'user', content: 'Continue. You must call delegate_tasks, playtest or finish. Do not end your turn without finishing.' });
      continue;
    }

    const results = [];
    for (const use of uses) {
      const fn = tools[use.name];
      try {
        if (!fn) throw new Error(`Unknown tool ${use.name}`);
        if (typeof use.input !== 'object' || use.input === null) throw new Error('Tool input was not valid JSON (probably cut off). Try again with less text.');
        results.push({ type: 'tool_result', tool_use_id: use.id, content: await fn(use.input) });
      } catch (err) {
        if (job.abort.signal.aborted) throw err;
        send('warn', 'director', `${use.name}: ${err.message}`);
        results.push({ type: 'tool_result', tool_use_id: use.id, content: String(err.message), is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }

  if (!state.finished) throw new Error('The Director ran out of turns before finishing the game.');
  job.emit('agent', { id: 'director', role: 'Director', state: 'done' });
  fs.writeFileSync(path.join(job.gameDir, 'index.html'), gameShell(state.finished.title));
  return { ...state.finished, files: walk(job.gameDir) };
}
