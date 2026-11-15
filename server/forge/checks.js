// Static checks for a generated game. Cheap, instant, and catches most "it doesn't even load" bugs
// before anyone spends a minute playtesting: syntax errors, missing files, imports of names the
// other module never exports, and anything that reaches for the network.
//
// Games built on the Gamestation kit get more: the kit folder must be untouched, tuning.json and
// the asset manifest must be valid, and the code must not use calls that Phaser 4 removed, reach
// for the network, bind Escape or go around the kit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isKitGame, kitProblems, ENGINE } from './engine.js';

/** Calls that Phaser 3 code uses and Phaser 4 no longer has (see the engine's own migration guide). */
export const REMOVED_ENGINE_CALLS = [
  [/\.setTintFill\s*\(|\.tintFill\b/, 'setTintFill() and tintFill were removed in Phaser 4. Use sprite.setTint(color).setTintMode(Phaser.TintModes.FILL), and clearTint() to undo it.'],
  [/\b(preFX|postFX)\b/, 'preFX and postFX were removed in Phaser 4. Use filters (object.filters.internal or .external), or kit/fx.js for common effects.'],
  [/\bBitmapMask\b|\bcreateBitmapMask\s*\(/, 'BitmapMask was removed in Phaser 4. Use object.filters.internal.addMask(maskObject).'],
  [/\bGeometryMask\b|\bcreateGeometryMask\s*\(/, 'GeometryMask only works on the old Canvas renderer. Use object.filters.internal.addMask(maskObject).'],
  [/\bGeom\.Point\b/, 'Phaser.Geom.Point was removed in Phaser 4. Use Phaser.Math.Vector2.'],
  [/\bMath\.PI2\b/, 'Phaser.Math.PI2 was removed in Phaser 4. Use Phaser.Math.TAU (which is now 2 * PI).'],
  [/\bPhaser\.Struct\.(Set|Map)\b/, 'Phaser.Struct.Set and Map were removed in Phaser 4. Use the native Set and Map.'],
  [/\.(setPipeline|setPostPipeline|resetPipeline|resetPostPipeline)\s*\(/, 'Pipelines were removed in Phaser 4. Use filters, or sprite.setLighting(true) for lights.'],
  [/\badd\.(mesh|plane)\s*\(|\bGameObjects\.(Mesh|Plane)\b/, 'Mesh and Plane were removed in Phaser 4.'],
  [/\btextures\.generate\s*\(|\bCreate\.GenerateTexture\b/, 'textures.generate() and Create.GenerateTexture were removed in Phaser 4. Pictures come from assets/manifest.json.'],
];

const KIT_RULES = [
  [/(?<![.\w$])fetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b|\bimportScripts\b/, 'The game reaches for the network. Games load nothing themselves: tuning.json and the manifest are loaded by the kit.'],
  [/\bhttps?:\/\/(?!www\.w3\.org)/, 'Mentions an external URL. Games must not load anything from the network.'],
  [/(?<![.\w$])(alert|confirm|prompt)\s*\(/, 'alert(), confirm() and prompt() are not allowed. Draw the message in the game.'],
  [/['"`]Escape['"`]|['"`]Esc['"`]|\bKeyCodes\.ESC\b|\bkeyCode\s*={2,3}\s*27\b/, 'The game uses the Escape key. Escape belongs to the console (holding it ejects the cartridge).'],
  [/\bnew\s+Phaser\.Game\s*\(/, 'Start the engine with boot() from kit/boot.js, not with new Phaser.Game().'],
];

const KIT_ADVICE = [
  [/\bMath\.random\s*\(/, 'Uses Math.random(). Use rng from kit/qa.js, so a run can be replayed from its seed.'],
  [/\blocalStorage\b/, 'Uses localStorage directly. Use save from kit/tuning.js: it cannot throw and keeps the gs64: prefix.'],
  [/\bthis\.load\.(image|spritesheet|atlas|audio|bitmapFont)\s*\(/, 'Loads a file by hand. Pictures and sounds come from assets/manifest.json through the kit, by id.'],
  [/\bDate\.now\s*\(|\bperformance\.now\s*\(|(?<![.\w$])set(Timeout|Interval)\s*\(/, 'Uses real time. Use the scene clock (this.time.delayedCall, the delta in update): real time ignores pause and breaks replays.'],
  [/addEventListener\s*\(\s*['"`]key(down|up)['"`]|\binput\.keyboard\b/, 'Reads the keyboard directly. Use input from kit/input.js, so gamepad, touch and the test bots work too.'],
  [/\bMath\.TAU\b/, 'Phaser.Math.TAU is 2 * PI in Phaser 4 (it was PI / 2 in Phaser 3). Check that this is what the code expects.'],
];

const KINDS = ['character', 'prop', 'pickup', 'tile', 'icon', 'ui', 'background'];

function readJson(dir, rel, problems) {
  const abs = path.join(dir, rel);
  if (!fs.existsSync(abs)) {
    problems.push({ file: rel, message: `${rel} does not exist.` });
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    problems.push({ file: rel, message: `Not valid JSON: ${err.message}` });
    return null;
  }
}

/** The extra checks of a game built on the kit. */
function checkKit(dir, js, sources, problems, warnings) {
  problems.push(...kitProblems(dir));

  const tuning = readJson(dir, 'tuning.json', problems);
  if (tuning && (typeof tuning !== 'object' || Array.isArray(tuning) || !Object.keys(tuning).length)) problems.push({ file: 'tuning.json', message: 'tuning.json must be an object holding the numbers of the game.' });

  const manifest = readJson(dir, 'assets/manifest.json', problems);
  const ids = new Set();
  if (manifest) {
    if (!Array.isArray(manifest.assets)) problems.push({ file: 'assets/manifest.json', message: 'The manifest needs an "assets" list.' });
    for (const a of Array.isArray(manifest.assets) ? manifest.assets : []) {
      const at = `asset "${a && a.id}"`;
      if (!a || typeof a.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(a.id)) problems.push({ file: 'assets/manifest.json', message: `Every asset needs an id in lower case (letters, digits, dashes). Found: ${JSON.stringify(a && a.id)}` });
      else if (ids.has(a.id)) problems.push({ file: 'assets/manifest.json', message: `${at} is listed twice.` });
      else ids.add(a.id);
      if (!a) continue;
      if (!KINDS.includes(a.kind)) problems.push({ file: 'assets/manifest.json', message: `${at}: kind must be one of ${KINDS.join(', ')}.` });
      if (!Array.isArray(a.size) || a.size.length !== 2 || !a.size.every((n) => Number.isInteger(n) && n > 0 && n <= 2048)) problems.push({ file: 'assets/manifest.json', message: `${at}: size must be [width, height] in whole pixels.` });
      if (a.directions != null && ![1, 2, 4, 8].includes(a.directions)) problems.push({ file: 'assets/manifest.json', message: `${at}: directions must be 1, 2, 4 or 8.` });
      if (a.kind === 'character' && a.directions > 1) {
        // the playbook rule: a character that turns needs idle and walk in every facing
        for (const need of ['idle', 'walk']) {
          if (!a.animations || !a.animations[need]) problems.push({ file: 'assets/manifest.json', message: `${at} has ${a.directions} facings but no "${need}" animation. A character that moves needs idle and walk frames for every facing.` });
        }
      }
      for (const [name, anim] of Object.entries(a.animations || {})) {
        if (!anim || !Number.isInteger(anim.frames) || anim.frames < 1 || anim.frames > 64) problems.push({ file: 'assets/manifest.json', message: `${at}: animation "${name}" needs frames (a whole number from 1 to 64).` });
      }
      if (a.file && (typeof a.file !== 'string' || /^([a-z]+:)?\/\//i.test(a.file) || a.file.includes('..'))) problems.push({ file: 'assets/manifest.json', message: `${at}: file must be a path inside the game folder.` });
      else if (a.file && !fs.existsSync(path.join(dir, a.file))) warnings.push({ file: 'assets/manifest.json', message: `${at}: ${a.file} does not exist, so the placeholder is drawn.` });
    }
  }

  if (!fs.existsSync(path.join(dir, 'bot.js'))) problems.push({ file: 'bot.js', message: 'bot.js does not exist. Every game ships the bot that test-plays it.' });
  else if (!/export\s+default\b/.test(sources['bot.js'] || '')) problems.push({ file: 'bot.js', message: 'bot.js must export default { play, lose, actions, budget }.' });

  const main = sources['main.js'] || '';
  if (main && !(/from\s+['"]\.\/kit\/boot\.js['"]/.test(main) && /\bboot\s*\(/.test(main))) problems.push({ file: 'main.js', message: 'main.js must import { boot } from "./kit/boot.js" and call boot({ ... }).' });

  let exposes = false;
  for (const f of js) {
    const code = stripComments(sources[f]);
    if (/\bqa\.expose\s*\(/.test(code)) exposes = true;
    for (const [re, message] of REMOVED_ENGINE_CALLS) if (re.test(code)) problems.push({ file: f, message });
    for (const [re, message] of KIT_RULES) if (re.test(code)) problems.push({ file: f, message });
    if (f === 'bot.js') continue;
    for (const [re, message] of KIT_ADVICE) if (re.test(code)) warnings.push({ file: f, message });
    for (const m of code.matchAll(/\bassets\.(?:add|entry|anim|dirs|origin|firstFrame)\s*\(\s*(?:this|scene)?\s*,?\s*['"]([a-z][a-z0-9-]*)['"]/g)) {
      if (manifest && !ids.has(m[1])) problems.push({ file: f, message: `Uses the asset "${m[1]}", which is not in assets/manifest.json.` });
    }
    for (const m of code.matchAll(/\bcreateActor\s*\([^)]*?\bid\s*:\s*['"]([a-z][a-z0-9-]*)['"]/g)) {
      if (manifest && !ids.has(m[1])) problems.push({ file: f, message: `Creates an actor for "${m[1]}", which is not in assets/manifest.json.` });
    }
  }
  if (js.length && !exposes) problems.push({ file: 'main.js', message: 'No scene calls qa.expose(). Every scene must report its screen (and the play scene its score, lives and player) so the game can be test-played.' });
}

const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

export function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out;
}

function syntaxProblem(rel, src) {
  const tmp = path.join(os.tmpdir(), `forge-check-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`);
  try {
    fs.writeFileSync(tmp, src);
    const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8', timeout: 15000 });
    if (r.status === 0) return null;
    const err = r.stderr || '';
    const line = (err.match(/\.mjs:(\d+)/) || [])[1];
    const msg = (err.match(/^(\w*Error: .*)$/m) || [])[1] || err.trim().split('\n').pop();
    return `${msg}${line ? ` (line ${line})` : ''}`;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function exportsOf(src) {
  const names = new Set();
  let wildcard = false;
  let hasDefault = /export\s+default\b/.test(src);
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const bits = part.trim().split(/\s+as\s+/);
      const name = (bits[1] || bits[0] || '').trim();
      if (!name) continue;
      if (name === 'default') hasDefault = true;
      else names.add(name);
    }
  }
  if (/export\s*\*\s*from/.test(src)) wildcard = true;
  return { names, hasDefault, wildcard };
}

function importsOf(src) {
  const out = [];
  const clean = stripComments(src);
  for (const m of clean.matchAll(/import\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
    const clause = m[1];
    const named = [];
    const brace = clause.match(/\{([^}]*)\}/);
    if (brace) {
      for (const part of brace[1].split(',')) {
        const n = part.trim().split(/\s+as\s+/)[0].trim();
        if (n) named.push(n);
      }
    }
    const head = clause.replace(/\{[^}]*\}/, '').replace(/\*\s*as\s+[\w$]+/, '').replace(/,/g, '').trim();
    out.push({ from: m[2], named, def: /^[A-Za-z_$][\w$]*$/.test(head) });
  }
  for (const m of clean.matchAll(/import\s*['"]([^'"]+)['"]/g)) out.push({ from: m[1], named: [], def: false });
  return out;
}

/**
 * Check every .js file in a staged game folder.
 * Returns { ok, problems: [{ file, message }], warnings: [...], files: { path: { lines, exports } } }
 */
export function checkProject(dir) {
  const problems = [];
  const warnings = [];
  const files = {};
  const kit = isKitGame(dir);
  const all = walk(dir).filter((f) => !f.startsWith('kit/')); // the kit folder is the forge's, and is checked by hash
  const js = all.filter((f) => /\.m?js$/.test(f));

  if (!all.includes('main.js')) problems.push({ file: 'main.js', message: 'The entry file main.js does not exist.' });

  const sources = {};
  const exp = {};
  for (const f of js) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    sources[f] = src;
    exp[f] = exportsOf(src);
    files[f] = { lines: src.split('\n').length, exports: [...exp[f].names, ...(exp[f].hasDefault ? ['default'] : [])] };
    const syn = syntaxProblem(f, src);
    if (syn) problems.push({ file: f, message: `Syntax error: ${syn}` });
    if (/\b(TODO|FIXME)\b|rest of (the )?(code|file)|implementation (goes )?here/i.test(src)) {
      warnings.push({ file: f, message: 'Contains a TODO or placeholder comment.' });
    }
    if (!kit && /\bhttps?:\/\/(?!www\.w3\.org)/.test(stripComments(src))) {
      warnings.push({ file: f, message: 'Mentions an external URL. Games must not load anything from the network.' });
    }
    if (files[f].lines < 6) warnings.push({ file: f, message: 'File is almost empty.' });
  }

  for (const f of js) {
    for (const imp of importsOf(sources[f])) {
      if (!imp.from.startsWith('.')) {
        problems.push({ file: f, message: `Imports "${imp.from}". Only relative imports of files in this project are allowed.` });
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), imp.from));
      if (kit && target.startsWith('kit/')) {
        // a kit module: read its exports from the staged copy
        const abs = path.join(dir, target);
        if (!fs.existsSync(abs)) {
          problems.push({ file: f, message: `Imports "${imp.from}" but the kit has no ${target.slice(4)}. Kit modules: ${fs.readdirSync(path.join(dir, 'kit')).filter((n) => n.endsWith('.js') && n !== ENGINE.file).join(', ')}` });
          continue;
        }
        if (target === `kit/${ENGINE.file}`) {
          problems.push({ file: f, message: 'Phaser is a global (the page loads it before the game). Do not import it.' });
          continue;
        }
        exp[target] ||= exportsOf(fs.readFileSync(abs, 'utf8'));
      } else if (!sources[target]) {
        problems.push({ file: f, message: `Imports "${imp.from}" but ${target} does not exist.` });
        continue;
      }
      const ex = exp[target];
      if (ex.wildcard) continue;
      for (const name of imp.named) {
        if (!ex.names.has(name)) problems.push({ file: f, message: `Imports { ${name} } from ${target}, which does not export it.` });
      }
      if (imp.def && !ex.hasDefault) problems.push({ file: f, message: `Imports the default export of ${target}, which has none.` });
    }
  }

  if (kit) checkKit(dir, js, sources, problems, warnings);

  return { ok: problems.length === 0, problems, warnings, files, kit };
}
