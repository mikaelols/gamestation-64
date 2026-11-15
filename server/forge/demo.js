// Demo mode: the same pipeline, the same events and the same dashboard, but no AI calls.
// A scripted "Game Director" and "Lead Engineer" take one of the real templates (the small games in
// templates/, built on the kit), theme it from the player's idea and put it through the real
// static check and the real test play. Used when there is no ANTHROPIC_API_KEY, so the whole flow
// (pitch, artwork, dashboard, live progress, gates, new cartridge) can be tried for free, and so
// that what lands on the shelf shows what a live build starts from.
//
// The cost meter is SIMULATED: token counts are scripted to follow a smooth run of the same tier
// (a design turn and a sign-off for the Director, a long cached tool loop for the engineer) and are
// priced with the real price table, so the dashboard shows realistic numbers that sit inside the
// tier's estimate. Nothing is billed.
import fs from 'node:fs';
import path from 'node:path';
import { TIERS, SHELL_NAMES } from './pricing.js';
import { checkProject, walk } from './checks.js';
import { themeFor, deriveTitle, hash } from './theme.js';
import { ENGINE, KIT, listTemplates, stageTemplate } from './engine.js';
import { createRunner, RunnerUnavailable } from './runner/index.js';
import directorAgent from './agents/game-director.js';
import engineerAgent from './agents/lead-engineer.js';

// The simulated run of each tier: how fast the demo plays, and the tokens of its two agents.
const SIM = {
  sketch: { speed: 0.6, design: 6000, turns: 22, read: 22000, write: 1500, out: 900 },
  standard: { speed: 1, design: 14000, turns: 55, read: 45000, write: 1600, out: 1300 },
  polished: { speed: 1.4, design: 22000, turns: 110, read: 80000, write: 1800, out: 1500 },
};

const PARTS = [
  { id: 'p1', role: 'Game rules', file: 'play.js', real: 'scenes/play.js' },
  { id: 'p2', role: 'Graphics list', file: 'assets/manifest.json' },
  { id: 'p3', role: 'Controls and screens', file: 'main.js' },
  { id: 'p4', role: 'Settings', file: 'tuning.json' },
];

/** The template that fits the idea best, among those that exist. */
export function demoTemplate(spec) {
  const names = listTemplates().map((t) => t.name);
  const idea = `${spec.idea || ''} ${spec.title || ''}`.toLowerCase();
  const wish = [];
  if (/\bisometric\b|\biso\b/.test(idea)) wish.push('isometric');
  if (/platform|jump|side.?scroll/.test(idea) || spec.genre === 'Platformer') wish.push('side-scroller');
  if (/puzzle|slide|sliding|brain/.test(idea) || spec.genre === 'Puzzle') wish.push('grid-puzzle');
  if (/maze|dungeon|explore|corridor|top.?down/.test(idea)) wish.push('top-down');
  if (spec.genre === 'Adventure') wish.push('isometric', 'top-down');
  wish.push('single-screen');
  return wish.find((n) => names.includes(n)) || names[0];
}

export async function runDemo(job, ctx = {}) {
  const spec = job.spec;
  const tierKey = TIERS[spec.tier] ? spec.tier : 'standard';
  const tier = TIERS[tierKey];
  const sim = SIM[tierKey];
  const log = (level, who, text) => job.emit('log', { who, level, text });
  const directorModel = directorAgent.model;
  const engineerModel = engineerAgent.model;

  const sleep = (ms) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(resolve, ms * sim.speed);
      job.abort.signal.addEventListener('abort', () => { clearTimeout(t); reject(new Error('cancelled')); }, { once: true });
    });

  const theme = themeFor(spec);
  const pitch = spec.pitch;
  const title = pitch?.title || deriveTitle(spec, theme);
  const acc = pitch?.colors?.length === 2 ? pitch.colors : theme.acc;
  const sentence = (spec.idea.split(/[.!?\n]/)[0] || spec.idea).trim();
  const tagline = pitch?.tagline || `${sentence.slice(0, 66)}${sentence.length > 66 ? '…' : ''}`;
  const roundSeconds = { quick: 45, medium: 90, long: 0 }[spec.length] ?? 90;
  const name = demoTemplate(spec);
  if (!name) throw new Error('The forge has no templates to build from (server/forge/templates is empty).');

  // ---------- the Game Director: design ----------
  job.emit('phase', { phase: 'plan' });
  job.emit('agent', { id: 'director', role: 'Director', model: directorModel, state: 'working' });
  log('info', 'director', pitch ? `Reading the approved pitch for "${title}"` : 'Reading the brief');
  const thoughts = [
    pitch ? `The player approved "${title}". The artwork is printed, so the title and the colours are fixed. ` : `The idea: "${spec.idea.slice(0, 120)}${spec.idea.length > 120 ? '…' : ''}". `,
    `This fits the ${name} template: its view and its controls are what the idea needs. `,
    `Scope for ${tier.label}: ${tier.scope.mechanics}; ${tier.scope.content}. `,
    `A ${spec.length} session means ${roundSeconds ? `a ${roundSeconds}-second round` : 'no clock, lives only'}; difficulty "${spec.difficulty}". `,
    `Extras asked for: ${spec.boosters?.length ? spec.boosters.join(', ') : 'none'}. `,
    'Writing the design: the game in one sentence, the first 30 seconds, rules with numbers, controls, progression, win and lose, look and sound, and the acceptance criteria. ',
  ];
  job.addUsage('director', directorModel, { input_tokens: 6000, output_tokens: 0 });
  for (const t of thoughts) {
    job.emit('notes', { text: t });
    job.addUsage('director', directorModel, { output_tokens: Math.round(sim.design / thoughts.length) });
    await sleep(650);
  }
  fs.writeFileSync(path.join(job.dir, 'design.md'), `# ${title}\n\n(Demo mode: a scripted design. A live build has the Game Director write this document.)\n\n## The game in one sentence\n${tagline}\n\n## Decisions\n- Template: ${name}\n- Quality tier: ${tier.label}\n`);

  // ---------- the Lead Engineer: the template, themed ----------
  job.emit('phase', { phase: 'delegate' });
  job.emit('plan', { files: PARTS.map((p) => ({ id: p.id, file: p.file, role: p.role })) });
  log('info', 'director', `Design ready. Starting from the ${name} template (demo: scripted)`);
  for (const p of PARTS) job.emit('agent', { id: p.id, role: p.role, file: p.file, model: engineerModel, state: 'queued', chars: 0 });
  await sleep(700);

  job.emit('phase', { phase: 'build' });
  const template = stageTemplate(name, job.gameDir, {
    title,
    edit(rel, text) {
      if (rel === 'tuning.json') {
        const t = JSON.parse(text);
        t.title = title;
        t.tagline = tagline;
        if (t.round && typeof t.round.seconds === 'number') t.round.seconds = roundSeconds;
        if (t.round && typeof t.round.lives === 'number' && spec.difficulty === 'chill') t.round.lives += 1;
        return `${JSON.stringify(t, null, 2)}\n`;
      }
      if (rel === 'assets/manifest.json') {
        const m = JSON.parse(text);
        const hero = (m.assets || []).find((a) => a.kind === 'character' && (a.directions || 1) > 1) || (m.assets || []).find((a) => a.kind === 'character');
        const pickup = (m.assets || []).find((a) => a.kind === 'pickup');
        if (hero) hero.placeholder = { ...hero.placeholder, color: acc[0] };
        if (pickup) pickup.placeholder = { ...pickup.placeholder, color: acc[1] };
        return `${JSON.stringify(m, null, 2)}\n`;
      }
      if (rel === 'main.js') return text.replace(/(\btitle:\s*)(['"])(?:(?!\2).)*\2/, (all, key) => `${key}${JSON.stringify(title)}`);
      return undefined;
    },
  });
  log('info', 'engineer', `Template staged with kit ${KIT.version} on ${ENGINE.name} ${ENGINE.version}`);

  // the engineer's tool loop, simulated: many short turns on a cached conversation
  job.addUsage('engineer', engineerModel, { input_tokens: 2000, cache_creation_input_tokens: 14000 });
  const steps = 22;
  const perStep = sim.turns / steps;
  const sizes = Object.fromEntries(PARTS.map((p) => [p.id, fs.existsSync(path.join(job.gameDir, p.real || p.file)) ? fs.statSync(path.join(job.gameDir, p.real || p.file)).size : 800]));
  for (let s = 1; s <= steps; s++) {
    await sleep(240 + Math.random() * 220);
    job.addUsage('engineer', engineerModel, {
      cache_read_input_tokens: Math.round(sim.read * perStep * (0.5 + s / steps)),
      cache_creation_input_tokens: Math.round(sim.write * perStep),
      output_tokens: Math.round(sim.out * perStep),
    });
    const part = PARTS[Math.min(PARTS.length - 1, Math.floor(((s - 1) / steps) * PARTS.length))];
    const from = Math.floor(((PARTS.indexOf(part)) / PARTS.length) * steps);
    const share = Math.min(1, (s - from) / (steps / PARTS.length));
    job.emit('agent', { id: part.id, role: part.role, file: part.file, state: share >= 1 ? 'done' : 'working', chars: Math.round(sizes[part.id] * share) });
    if (share >= 1) log('info', 'engineer', `${part.role} done (${part.file})`);
  }

  // ---------- the gates: real ----------
  job.emit('phase', { phase: 'review' });
  log('info', 'engineer', 'Handing over. Running the static check');
  await sleep(500);
  const check = checkProject(job.gameDir);
  if (!check.ok) throw new Error(`Static check failed: ${check.problems.map((p) => `${p.file}: ${p.message}`).join('; ')}`);
  log('info', 'playtest', `Static check passed (${Object.keys(check.files).length} files, kit untouched)`);

  let qa = { ok: null, note: 'not test-played' };
  let controls = '';
  let runner = ctx.runner;
  let ownRunner = false;
  if (runner === undefined) {
    try {
      runner = await createRunner();
      ownRunner = true;
    } catch (err) {
      if (!(err instanceof RunnerUnavailable)) throw err;
      runner = null;
      log('warn', 'system', `Headless test play is not available: ${err.message}`);
    }
  }
  job.emit('phase', { phase: 'playtest' });
  if (runner) {
    try {
      log('info', 'playtest', 'Test-playing in a headless browser with the game\'s bot');
      const report = await runner.run({ dir: job.gameDir, out: path.join(job.dir, 'qa'), mode: tierKey === 'sketch' ? 'quick' : 'full', touch: (spec.devices || []).includes('touch') });
      for (const g of report.gates) log(g.status === 'fail' ? 'warn' : 'info', 'playtest', `${g.status.toUpperCase()} ${g.title}`);
      if (!report.ok) throw new Error(`The test play failed: ${report.gates.filter((g) => g.status === 'fail').map((g) => `${g.title}: ${g.detail.split('\n')[0]}`).join(' | ')}`);
      qa = { ok: true, gates: Object.fromEntries(report.gates.map((g) => [g.id, g.status])) };
      controls = report.meta?.controls || '';
    } finally {
      if (ownRunner) await runner.close().catch(() => {});
    }
  } else {
    const report = await job.requestPlaytest();
    if (report.unavailable) log('warn', 'system', `Playtest skipped: ${report.note}`);
    else if (report.errors?.length) log('warn', 'playtest', `${report.errors.length} error(s): ${report.errors[0]}`);
    else log('info', 'playtest', `No errors. Canvas is drawing${report.animated ? ' and animating' : ''}.`);
    if (report.errors?.length) throw new Error(`Playtest found errors: ${report.errors.slice(0, 3).join(' | ')}`);
    qa = { ok: null, note: report.unavailable ? `not test-played: ${report.note}` : 'a short browser test only' };
  }

  // ---------- the Game Director: sign-off ----------
  job.emit('phase', { phase: 'press' });
  job.addUsage('director', directorModel, { cache_read_input_tokens: 8000, input_tokens: 3000, output_tokens: 1500 + tier.fixRounds * 1500 });
  await sleep(900);
  const shell = spec.shell && spec.shell !== 'auto' ? spec.shell : SHELL_NAMES[hash(title) % SHELL_NAMES.length];
  job.emit('agent', { id: 'director', role: 'Director', state: 'done' });
  return {
    title,
    tagline,
    description: (pitch?.long.split('\n')[0] || `${sentence.slice(0, 200)}.`).slice(0, 260),
    controls: (controls || pitch?.controls || 'Arrows or WASD to move. P pauses.').slice(0, 100),
    genre: pitch?.genre || (spec.genre && spec.genre !== 'Surprise me' ? spec.genre : theme.genre),
    players: '1',
    shell,
    colors: acc,
    badge: 'Demo',
    build: { template: template.name, kit: KIT.version, engine: `${ENGINE.name} ${ENGINE.version}`, qa, aiMade: { design: false, code: false, art: false, sound: false, label: false } },
    files: walk(job.gameDir),
  };
}
