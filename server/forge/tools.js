// The tools of the forge's agents. Each tool is one plain async function, `run(ctx, input)`, with a
// description and a JSON schema next to it, so the same tool can be offered to our own agent loop
// (loop.js), to an Agent SDK in-process MCP server or to Managed Agents without a rewrite.
//
// ctx: {
//   jobDir, gameDir          the agent's workspace: <jobDir>/design.md, plan.md, game/, qa/
//   getRunner()              the headless runner, or null when no browser can be started
//   runnerNote               why there is no runner
//   log(level, text)         a line for the dashboard's log
//   onEdit(rel, chars)       a game file was written (the dashboard shows which part is being made)
//   docsDir                  where the engine's own documentation is
//   state                    scratch space shared by the tools of one build
//   touch                    test the phone layout too
// }
// A tool returns a string, or an array of content blocks (text and images) for the model.
// Agents get no shell. File tools are confined to the job folder; the kit and the page shell are read-only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkProject, walk } from './checks.js';
import { isProtected } from './engine.js';

const MAX_VIEW = 60000;
const WRITABLE = /^(plan\.md|game\/.+)$/;
const READABLE = /^(design\.md|plan\.md|game(\/.*)?|qa(\/.*)?)$/;
const TEXT_FILE = /\.(js|mjs|json|md|txt|html|css)$/i;

/** Resolve a path the model gave, inside the job folder. Throws a message the model can act on. */
export function resolveInJob(ctx, given, { write = false } = {}) {
  const raw = String(given || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/+$/, '');
  if (!raw && !write) return { abs: ctx.jobDir, rel: '' };
  const abs = path.resolve(ctx.jobDir, raw);
  const rel = path.relative(ctx.jobDir, abs).split(path.sep).join('/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`"${given}" is outside your workspace. Paths look like game/scenes/play.js or plan.md.`);
  if (!(write ? WRITABLE : READABLE).test(rel)) {
    throw new Error(write ? `You cannot write "${rel}". You can write plan.md and files under game/.` : `"${rel}" is not part of your workspace (design.md, plan.md, game/, qa/).`);
  }
  if (write && rel.startsWith('game/') && isProtected(rel.slice(5))) throw new Error(`"${rel}" belongs to the forge and is read-only (the kit folder and index.html). Change the game, not the kit.`);
  if (write && !TEXT_FILE.test(rel)) throw new Error(`"${rel}": only text files can be written (.js, .json, .md).`);
  return { abs, rel };
}

function syntaxNote(rel, text) {
  if (/\.json$/i.test(rel)) {
    try {
      JSON.parse(text);
      return '';
    } catch (err) {
      return `\nWARNING: ${rel} is not valid JSON: ${err.message}`;
    }
  }
  if (!/\.m?js$/i.test(rel)) return '';
  const tmp = path.join(os.tmpdir(), `forge-tool-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`);
  try {
    fs.writeFileSync(tmp, text);
    const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8', timeout: 15000 });
    if (r.status === 0) return '';
    const err = r.stderr || '';
    const line = (err.match(/\.mjs:(\d+)/) || [])[1];
    const msg = (err.match(/^(\w*Error: .*)$/m) || [])[1] || err.trim().split('\n').pop();
    return `\nWARNING: syntax error in ${rel}: ${msg}${line ? ` (line ${line})` : ''}`;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function tree(ctx) {
  const lines = [];
  for (const name of ['design.md', 'plan.md']) {
    const abs = path.join(ctx.jobDir, name);
    lines.push(fs.existsSync(abs) ? `${name}  (${fs.statSync(abs).size} bytes)${name === 'design.md' ? '  read-only' : ''}` : `${name}  (not written yet)`);
  }
  const files = walk(ctx.gameDir);
  const kit = files.filter((f) => f.startsWith('kit/'));
  for (const f of files.filter((x) => !x.startsWith('kit/')).sort()) {
    lines.push(`game/${f}  (${fs.statSync(path.join(ctx.gameDir, f)).size} bytes)${isProtected(f) ? '  read-only' : ''}`);
  }
  lines.push(`game/kit/  read-only: ${kit.filter((f) => /^kit\/[a-z]+\.js$/.test(f) && !f.includes('phaser')).map((f) => f.slice(4)).join(', ')} (each file starts with its documentation), the engine and the font`);
  const qa = walk(path.join(ctx.jobDir, 'qa'));
  if (qa.length) lines.push(`qa/  read-only: ${qa.slice(0, 12).join(', ')}`);
  return lines.join('\n');
}

function gateText(report) {
  return report.gates.map((g) => `${g.status.toUpperCase()} ${g.title}: ${g.detail}`).join('\n');
}

/** Static checks as text for a model. */
export function checkText(check) {
  const lines = [];
  for (const p of check.problems) lines.push(`PROBLEM ${p.file}: ${p.message}`);
  for (const w of check.warnings) lines.push(`warning ${w.file}: ${w.message}`);
  if (!lines.length) lines.push('The static check found nothing.');
  return lines.join('\n');
}

// ---------- the engine's documentation, read from the installed package ----------

const docs = { lines: null, topics: null };

function loadDocs(ctx) {
  if (!docs.topics) {
    const dir = path.join(ctx.docsDir, 'skills');
    docs.topics = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'SKILL.md'))).sort() : [];
  }
  return docs.topics;
}

function searchTypes(ctx, query) {
  if (!docs.lines) {
    const file = path.join(ctx.docsDir, 'types', 'phaser.d.ts');
    docs.lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
  }
  const parts = query.split(/[.#\s]+/).filter(Boolean);
  const name = parts[parts.length - 1];
  if (!name || !/^[A-Za-z_$][\w$]*$/.test(name)) return [];
  const owner = parts.length > 1 ? parts[parts.length - 2] : '';
  const decl = new RegExp(`^\\s*(?:(?:static|readonly|public|protected|declare|export|abstract)\\s+)*(?:class|interface|namespace|type|enum|function|const|var|let)?\\s*${name}\\s*(?:[(<:=?{]|extends\\b|$)`);
  const hits = [];
  let scope = '';
  for (let i = 0; i < docs.lines.length; i++) {
    const line = docs.lines[i];
    const cls = line.match(/^\s*(?:class|interface|namespace)\s+([A-Za-z_$][\w$]*)/);
    if (cls) scope = cls[1];
    if (!decl.test(line)) continue;
    let start = i;
    if (i > 0 && docs.lines[i - 1].trim().endsWith('*/')) {
      start = i - 1;
      while (start > 0 && !docs.lines[start].includes('/**') && i - start < 40) start -= 1;
    }
    hits.push({ scope, score: (owner && scope === owner ? 2 : 0) + (/class|interface/.test(line) ? 1 : 0), text: docs.lines.slice(start, i + 1).map((l) => l.replace(/^\s{0,16}/, '')).join('\n') });
    if (hits.length > 400) break;
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 6);
}

// ---------- the tools ----------

export const TOOLS = {
  view: {
    description: 'Read a file of your workspace, or list a folder. Paths: design.md, plan.md, game/main.js, game/scenes/play.js, game/kit/input.js, qa/report.json. With no path it lists the whole workspace. Long files are cut: ask for a line range.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File or folder, relative to the workspace. Leave out to list everything.' },
        start_line: { type: 'integer', description: 'First line to show (1 is the first line).' },
        end_line: { type: 'integer', description: 'Last line to show.' },
      },
    },
    async run(ctx, input) {
      const { abs, rel } = resolveInJob(ctx, input.path);
      if (!rel) return tree(ctx);
      if (!fs.existsSync(abs)) throw new Error(`There is no ${rel}. The workspace holds:\n${tree(ctx)}`);
      if (fs.statSync(abs).isDirectory()) {
        const names = walk(abs).filter((f) => rel !== 'game' || !f.startsWith('kit/fonts'));
        return names.map((f) => `${rel}/${f}`).join('\n') || `${rel}/ is empty.`;
      }
      if (!TEXT_FILE.test(rel)) return `${rel} is not a text file (${fs.statSync(abs).size} bytes).`;
      if (/phaser(\.esm)?(\.min)?\.js$/.test(rel)) return 'That is the engine itself, 1.4 MB of minified code. Use phaser_docs to look things up.';
      const text = fs.readFileSync(abs, 'utf8');
      const lines = text.split('\n');
      const from = Math.max(1, Number(input.start_line) || 1);
      const to = Math.min(lines.length, Number(input.end_line) || lines.length);
      let out = lines.slice(from - 1, to).join('\n');
      let note = from > 1 || to < lines.length ? `(lines ${from} to ${to} of ${lines.length})\n` : '';
      if (out.length > MAX_VIEW) {
        out = out.slice(0, MAX_VIEW);
        note += `(cut after ${MAX_VIEW} characters: ask for a line range to see the rest)\n`;
      }
      return note + out;
    },
  },

  create: {
    description: 'Write a whole file: a new one, or a full replacement of an existing one. You can write plan.md and anything under game/ except game/kit/ and game/index.html. For a small change to an existing file use str_replace instead.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'For example game/scenes/play.js, game/tuning.json or plan.md.' },
        content: { type: 'string', description: 'The complete content of the file.' },
      },
      required: ['path', 'content'],
    },
    async run(ctx, input) {
      const { abs, rel } = resolveInJob(ctx, input.path, { write: true });
      const content = String(input.content);
      const existed = fs.existsSync(abs);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content.endsWith('\n') ? content : `${content}\n`);
      ctx.onEdit?.(rel, content.length);
      return `${existed ? 'Replaced' : 'Created'} ${rel} (${content.split('\n').length} lines).${syntaxNote(rel, content)}`;
    },
  },

  str_replace: {
    description: 'Change part of a file: replace one exact piece of text with another. old_str must match the file exactly (spaces and line breaks included) and exactly once: include enough surrounding lines to make it unique.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        old_str: { type: 'string', description: 'The exact text to replace. It must occur exactly once in the file.' },
        new_str: { type: 'string', description: 'The text to put in its place. May be empty to delete.' },
      },
      required: ['path', 'old_str', 'new_str'],
    },
    async run(ctx, input) {
      const { abs, rel } = resolveInJob(ctx, input.path, { write: true });
      if (!fs.existsSync(abs)) throw new Error(`There is no ${rel}. Use create to make it.`);
      const text = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
      const old = String(input.old_str).replace(/\r\n/g, '\n');
      if (!old) throw new Error('old_str is empty. Give the exact text to replace.');
      const count = text.split(old).length - 1;
      if (count === 0) throw new Error(`old_str was not found in ${rel}. It must match exactly, including indentation. View the file and copy the text from there.`);
      if (count > 1) throw new Error(`old_str occurs ${count} times in ${rel}. Add surrounding lines so it matches exactly once.`);
      const next = text.replace(old, () => String(input.new_str));
      fs.writeFileSync(abs, next);
      ctx.onEdit?.(rel, String(input.new_str).length);
      const at = text.slice(0, text.indexOf(old)).split('\n').length;
      return `Edited ${rel} at line ${at}.${syntaxNote(rel, next)}`;
    },
  },

  run_checks: {
    description: 'Run the static check on the game: syntax, imports, the kit folder, tuning.json, the asset manifest, calls that Phaser 4 removed, anything that reaches for the network. Instant. Run it after a batch of edits.',
    input_schema: { type: 'object', properties: {} },
    async run(ctx) {
      const check = checkProject(ctx.gameDir);
      const files = Object.entries(check.files).map(([f, v]) => `${f} (${v.lines} lines)`).join(', ');
      return `${checkText(check)}\n\nFiles: ${files}`;
    },
  },

  playtest: {
    description: 'Test-play the game in a real headless browser with bot.js: boot (no errors, the kit reports ready), flow (title, play, game over, restart), controls (every direction and action, pause, Escape), play (the bot can score) and a short soak with random input. Takes about ten seconds. With full: true it also runs a two-minute soak, the replay test and the layout check with screenshots at two screen sizes.',
    input_schema: { type: 'object', properties: { full: { type: 'boolean', description: 'Run every gate, as the forge does when you hand over.' } } },
    async run(ctx, input) {
      const check = checkProject(ctx.gameDir);
      if (!check.ok) return `The static check fails, so the game cannot be test-played yet:\n${checkText(check)}`;
      const runner = await ctx.getRunner();
      if (!runner) return `The headless test play is not available on this machine (${ctx.runnerNote}). The static check passes. The forge will try a simple browser test when you hand over.`;
      const report = await runner.run({ dir: ctx.gameDir, out: path.join(ctx.jobDir, 'qa'), mode: input.full ? 'full' : 'quick', touch: !!ctx.touch && !!input.full });
      ctx.state.playtests = (ctx.state.playtests || 0) + 1;
      ctx.state.lastReport = report;
      ctx.log(report.ok ? 'info' : 'warn', `Test play ${ctx.state.playtests}: ${report.ok ? 'all gates passed' : `failed ${report.failed.join(', ')}`}`);
      const warn = check.warnings.length ? `\n\nStatic warnings:\n${checkText({ problems: [], warnings: check.warnings })}` : '';
      return `${report.ok ? 'PASSED' : 'FAILED'} (${input.full ? 'every gate' : 'the quick set'}).\n${gateText(report)}${warn}`;
    },
  },

  screenshot: {
    description: 'Look at the running game: a picture of the title screen, of play after the bot has played for some seconds, or of the game-over screen, at 1280x720. Use it to check the layout, the colours and that things are where you think they are.',
    input_schema: {
      type: 'object',
      properties: {
        moment: { type: 'string', enum: ['title', 'play', 'gameover'], description: 'Which screen. Default: play.' },
        seconds: { type: 'number', description: 'For play: how many game seconds the bot plays first (default 5, at most 60).' },
      },
    },
    async run(ctx, input) {
      const check = checkProject(ctx.gameDir);
      if (!check.ok) return `The static check fails, so there is nothing to look at yet:\n${checkText(check)}`;
      const runner = await ctx.getRunner();
      if (!runner) return `Screenshots are not available on this machine (${ctx.runnerNote}).`;
      const moment = ['title', 'play', 'gameover'].includes(input.moment) ? input.moment : 'play';
      const shot = await runner.screenshot({ dir: ctx.gameDir, moment, seconds: Math.max(0.5, Math.min(60, Number(input.seconds) || 5)) });
      ctx.state.screenshots = (ctx.state.screenshots || 0) + 1;
      const file = path.join(ctx.jobDir, 'qa', `look-${ctx.state.screenshots}-${moment}.png`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, shot.png);
      ctx.log('info', `Looked at the ${moment} screen`);
      const s = shot.state || {};
      const facts = { screen: s.screen, score: s.score, lives: s.lives, level: s.level, player: s.player && { x: s.player.x, y: s.player.y, facing: s.player.facing, anim: s.player.anim }, objects: s.counts && s.counts.objects };
      return [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: shot.png.toString('base64') } },
        { type: 'text', text: `The ${moment} screen at 1280x720. State: ${JSON.stringify(facts)}${shot.errors.length ? `\nErrors: ${shot.errors.slice(0, 3).join(' | ')}` : ''}` },
      ];
    },
  },

  phaser_docs: {
    description: 'Look something up in the documentation of the exact engine version the game runs on (Phaser 4.2.1). Give a topic (animations, tweens, cameras, physics-arcade, particles, tilemaps, text-and-bitmaptext, groups-and-containers, time-and-timers, scenes, sprites-and-images, graphics-and-shapes, filters-and-postfx, geometry-and-math, events-system, v3-to-v4-migration, ...) to read its guide, or a class or method name (Phaser.Tweens.Tween, setTintMode, Camera.shake) to get its signature and description.',
    input_schema: { type: 'object', properties: { query: { type: 'string', description: 'A topic name, or a class, method or property name.' } }, required: ['query'] },
    async run(ctx, input) {
      const query = String(input.query || '').trim();
      const topics = loadDocs(ctx);
      const key = query.toLowerCase().replace(/[\s_]+/g, '-');
      const topic = topics.find((t) => t === key) || topics.find((t) => t.startsWith(key) || key.startsWith(t)) || (key.length > 3 ? topics.find((t) => t.includes(key)) : null);
      if (topic && !/[.#(]/.test(query)) {
        const text = fs.readFileSync(path.join(ctx.docsDir, 'skills', topic, 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\n/, '');
        return text.length > 24000 ? `${text.slice(0, 24000)}\n(cut: ask for a class or method name for more detail)` : text;
      }
      const hits = searchTypes(ctx, query);
      if (!hits.length) return `Nothing found for "${query}". Topics: ${topics.join(', ')}. Or give an exact class or method name.`;
      return hits.map((h) => `// in ${h.scope || 'Phaser'}\n${h.text}`).join('\n\n').slice(0, 16000);
    },
  },
};

/** Tool definitions in the shape the Messages API takes. */
export function toolSchemas(names, extra = {}) {
  return names.map((name) => {
    const t = extra[name] || TOOLS[name];
    if (!t) throw new Error(`Unknown tool "${name}".`);
    return { name, description: t.description, eager_input_streaming: true, input_schema: t.input_schema };
  });
}

/**
 * With eager input streaming the API no longer validates tool input, so we do: the right types, the
 * required fields, the allowed values. Returns '' when the input fits the schema.
 */
export function inputProblem(schema, input) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return 'The input was not a JSON object (it was probably cut off).';
  for (const key of schema.required || []) {
    if (input[key] === undefined || input[key] === null) return `"${key}" is missing.`;
  }
  for (const [key, spec] of Object.entries(schema.properties || {})) {
    const v = input[key];
    if (v === undefined || v === null) continue;
    const ok =
      spec.type === 'string' ? typeof v === 'string'
      : spec.type === 'integer' ? Number.isInteger(v)
      : spec.type === 'number' ? typeof v === 'number' && Number.isFinite(v)
      : spec.type === 'boolean' ? typeof v === 'boolean'
      : spec.type === 'array' ? Array.isArray(v)
      : spec.type === 'object' ? typeof v === 'object' && !Array.isArray(v)
      : true;
    if (!ok) return `"${key}" must be ${spec.type === 'array' ? 'a list' : `a ${spec.type}`}.`;
    if (spec.enum && !spec.enum.includes(v)) return `"${key}" must be one of: ${spec.enum.join(', ')}.`;
    if (spec.type === 'array' && spec.items && spec.items.type === 'string' && !v.every((x) => typeof x === 'string')) return `"${key}" must be a list of strings.`;
  }
  return '';
}
