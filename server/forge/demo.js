// Demo mode: the same pipeline, the same events and the same dashboard, but no AI calls.
// A scripted "Director" and four "builders" assemble a ready-made arena game from demo-template/,
// themed from the player's idea. Used when there is no ANTHROPIC_API_KEY, so the whole flow
// (pitch, artwork, dashboard, live progress, static check, browser playtest, new cartridge) can be
// tried for free.
//
// The cost meter is SIMULATED: token counts are scripted to follow a smooth run of the same tier
// and are priced with the real price table (the models in MODELS), so the dashboard shows
// realistic numbers that sit inside the tier's estimate. Nothing is billed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIERS, SHELL_NAMES, MODELS } from './pricing.js';
import { checkProject, walk } from './checks.js';
import { gameShell } from './shell.js';
import { themeFor, deriveTitle, hash } from './theme.js';

const TEMPLATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'demo-template');

// How big the simulated token counts are, per tier (1 = the "Arcade standard" smooth run).
const SIM = {
  sketch: { speed: 0.6, dir: 0.6, build: 0.8, review: 0.6 },
  standard: { speed: 1, dir: 1, build: 1, review: 1 },
  polished: { speed: 1.4, dir: 2.4, build: 3, review: 3 },
};

export async function runDemo(job) {
  const spec = job.spec;
  const tier = TIERS[spec.tier] || TIERS.standard;
  const sim = SIM[spec.tier] || SIM.standard;
  const log = (level, who, text) => job.emit('log', { who, level, text });
  const directorModel = MODELS.director;
  const builderModel = MODELS.builder;

  const sleep = (ms) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(resolve, ms * sim.speed);
      job.abort.signal.addEventListener('abort', () => { clearTimeout(t); reject(new Error('cancelled')); }, { once: true });
    });

  const theme = themeFor(spec);
  const pitch = spec.pitch;
  const title = pitch?.title || deriveTitle(spec, theme);
  const acc = pitch?.colors?.length === 2 ? pitch.colors : theme.acc;
  const diff = { chill: 0.75, normal: 1, hard: 1.3, adaptive: 1.1 }[spec.difficulty] ?? 1;
  const roundTime = { quick: 45, medium: 90, long: 0 }[spec.length] ?? 90;
  const has = (key) => (spec.boosters || []).includes(key);
  const touch = (spec.devices || []).includes('touch');
  const config = {
    key: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game',
    title,
    glyph: theme.glyph,
    good: theme.good,
    bad: theme.bad,
    power: theme.power,
    colors: { bg1: theme.bg[0], bg2: theme.bg[1], accent: acc[0], accent2: acc[1] },
    difficulty: diff,
    roundTime,
    sound: has('sound'),
    juice: has('juice'),
    highscore: has('highscore'),
    powerups: has('powerups'),
    tutorial: has('tutorial'),
    pause: has('pause'),
    access: has('access'),
    touch,
  };

  // ---------- director: plan ----------
  job.emit('phase', { phase: 'plan' });
  job.emit('agent', { id: 'director', role: 'Director', model: directorModel, state: 'working' });
  log('info', 'director', pitch ? `Reading the approved pitch for "${title}"` : 'Reading the brief');
  const thoughts = [
    pitch ? `The player approved "${title}". The artwork is printed, so title and colours are fixed. ` : `The idea: "${spec.idea.slice(0, 120)}${spec.idea.length > 120 ? '…' : ''}". `,
    `Core loop in one line: move, grab ${theme.good}, dodge ${theme.bad}, keep the combo alive. `,
    `Difficulty "${spec.difficulty}" and a ${spec.length} session mean ${roundTime ? `a ${roundTime}-second round` : 'no timer, lives only'}. `,
    `Extras requested: ${spec.boosters?.length ? spec.boosters.join(', ') : 'none'}. `,
    'Splitting into four files so the builders never touch the same code: game, effects, sound and boot. ',
    'Contract: createGame({ canvas, audio, fx }) returns { resize, key, pointer, blur, update, draw }. ',
  ];
  job.addUsage('director', directorModel, { input_tokens: 2500, output_tokens: 0 });
  for (const t of thoughts) {
    job.emit('notes', { text: t });
    job.addUsage('director', directorModel, { output_tokens: Math.round((14000 / thoughts.length) * sim.dir) });
    await sleep(650);
  }

  const groups = (
    tier.maxBuilders >= 4
      ? [
          { id: 'b1', role: 'Game engine', files: ['game.js'] },
          { id: 'b2', role: 'Effects artist', files: ['fx.js'] },
          { id: 'b3', role: 'Sound designer', files: ['audio.js'] },
          { id: 'b4', role: 'Boot & input', files: ['main.js'] },
        ]
      : [
          { id: 'b1', role: 'Game engine', files: ['game.js', 'main.js'] },
          { id: 'b2', role: 'Effects & sound', files: ['fx.js', 'audio.js'] },
        ]
  ).map((g) => ({ ...g, file: g.files.join(' + ') }));

  job.emit('phase', { phase: 'delegate' });
  job.emit('plan', { files: groups.map((g) => ({ id: g.id, file: g.file, role: g.role })) });
  log('info', 'director', `Delegating ${groups.length} files to Sonnet builders (demo: scripted)`);
  for (const g of groups) job.emit('agent', { id: g.id, role: g.role, file: g.file, model: builderModel, state: 'queued', chars: 0 });
  await sleep(900);

  // ---------- builders ----------
  job.emit('phase', { phase: 'build' });
  fs.writeFileSync(path.join(job.gameDir, 'config.js'), `// Written by the Director: the numbers the builders read.\nexport const CONFIG = ${JSON.stringify(config, null, 2)};\n`);
  fs.writeFileSync(path.join(job.gameDir, 'index.html'), gameShell(title, theme.bg[0]));

  async function build(g, i) {
    const sources = g.files.map((f) => [f, fs.readFileSync(path.join(TEMPLATE_DIR, f), 'utf8')]);
    const total = sources.reduce((n, [, s]) => n + s.length, 0);
    await sleep(300 * i);
    job.emit('agent', { id: g.id, role: g.role, file: g.file, state: 'working', chars: 0 });
    job.addUsage('builders', builderModel, { input_tokens: 5000 });
    // What one builder writes in a smooth run: its file, the thinking around it and its share of
    // the tier's fix-round rewrites. The floor keeps the builders' simulated bill inside the
    // tier's estimate (TIERS[tier].split.builders); test-demo.mjs checks it.
    const outTokens = Math.max(17000, (total / 4) * 2.5) * sim.build * (g.files.length > 1 ? 1.3 : 1);
    const steps = 14 + Math.floor(Math.random() * 6);
    for (let s = 1; s <= steps; s++) {
      await sleep(260 + Math.random() * 260);
      job.addUsage('builders', builderModel, { output_tokens: Math.round(outTokens / steps) });
      job.emit('agent', { id: g.id, role: g.role, file: g.file, state: 'working', chars: Math.round((total * s) / steps) });
    }
    for (const [f, src] of sources) fs.writeFileSync(path.join(job.gameDir, f), src);
    const lines = sources.reduce((n, [, s]) => n + s.split('\n').length, 0);
    job.emit('agent', { id: g.id, role: g.role, file: g.file, state: 'done', chars: total, lines });
    log('info', g.id, `${g.file} written (${lines} lines)`);
  }
  await Promise.all(groups.map(build));

  // ---------- review ----------
  job.emit('phase', { phase: 'review' });
  log('info', 'director', 'Running the static check: syntax, imports, exports');
  await sleep(700);
  const check = checkProject(job.gameDir);
  if (!check.ok) throw new Error(`Static check failed: ${check.problems.map((p) => `${p.file}: ${p.message}`).join('; ')}`);
  log('info', 'director', `Static check passed (${Object.keys(check.files).length} modules)`);
  job.addUsage('director', directorModel, { input_tokens: 2000, cache_creation_input_tokens: 15000, output_tokens: Math.round(4000 * sim.review) });

  if (tier.playtest) {
    job.emit('phase', { phase: 'playtest' });
    log('info', 'director', 'Playtesting in a real browser frame');
    const report = await job.requestPlaytest();
    if (report.unavailable) log('warn', 'system', `Playtest skipped: ${report.note}`);
    else if (report.errors?.length) log('warn', 'playtest', `${report.errors.length} error(s): ${report.errors[0]}`);
    else log('info', 'playtest', `No errors. Canvas is drawing${report.animated ? ' and animating' : ''}.`);
    if (report.errors?.length) throw new Error(`Playtest found errors: ${report.errors.slice(0, 3).join(' | ')}`);
    job.addUsage('director', directorModel, { cache_read_input_tokens: 19000, input_tokens: 1500, output_tokens: Math.round(1500 * sim.review) });
  }

  // ---------- press ----------
  job.emit('phase', { phase: 'press' });
  const sentence = (spec.idea.split(/[.!?\n]/)[0] || spec.idea).trim();
  const controls = pitch?.controls || ['Arrows or WASD to move', touch ? 'drag to steer' : '', has('pause') ? 'P pauses' : ''].filter(Boolean).join(', ') + '.';
  const shell = spec.shell && spec.shell !== 'auto' ? spec.shell : SHELL_NAMES[hash(title) % SHELL_NAMES.length];
  job.addUsage('director', directorModel, { cache_read_input_tokens: 22000, input_tokens: 1000, output_tokens: Math.round(2500 * sim.review) });
  await sleep(900);
  job.emit('agent', { id: 'director', role: 'Director', state: 'done' });
  return {
    title,
    tagline: pitch?.tagline || `${sentence.slice(0, 66)}${sentence.length > 66 ? '…' : ''}`,
    description: (pitch?.long.split('\n')[0] || `${sentence.slice(0, 200)}.`).slice(0, 260),
    controls,
    genre: pitch?.genre || (spec.genre && spec.genre !== 'Surprise me' ? spec.genre : theme.genre),
    players: '1',
    shell,
    colors: acc,
    badge: 'Demo',
    files: walk(job.gameDir),
  };
}
