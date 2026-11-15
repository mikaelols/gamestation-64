// The pinned engine and the Gamestation kit, and how they get into a game folder.
//
// Every kit game is self-contained, like a cartridge: its folder holds its own copy of the engine
// (kit/phaser.min.js), the kit modules (kit/*.js) and the pixel font. A game made today keeps
// working when the kit or the engine moves on, and nothing is ever fetched from the network.
//
// The engine version is pinned twice on purpose: here, and as an exact version in package.json.
// The copy comes from node_modules, so package-lock.json guarantees which bytes each game gets.
// To move to a new version: change ENGINE.version, run `npm install --save-dev --save-exact
// phaser@<version>`, update the removed-calls list in checks.js and the phaser playbook, then run
// `npm test` (the templates must pass their bots on the new engine).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { kitShell } from './shell.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export const ENGINE = { name: 'phaser', version: '4.2.1', file: 'phaser.min.js', licence: 'MIT' };
export const KIT = { version: '1.0.0' };
export const KIT_DIR = path.join(here, 'kit');
export const TEMPLATES_DIR = path.join(here, 'templates');

/** Files in a game folder that belong to the forge, not to the game: nobody edits them. */
export const PROTECTED = ['kit/', 'index.html'];
export const isProtected = (rel) => PROTECTED.some((p) => (p.endsWith('/') ? rel.startsWith(p) : rel === p));

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function packageDir(name) {
  return path.dirname(require.resolve(`${name}/package.json`));
}

/** The engine file in node_modules, after checking that it is the pinned version. */
export function engineSource() {
  let dir;
  try {
    dir = packageDir(ENGINE.name);
  } catch {
    throw new Error(`The game engine is not installed. Run "npm install" (it brings ${ENGINE.name} ${ENGINE.version}).`);
  }
  const found = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
  if (found !== ENGINE.version) {
    throw new Error(`The forge is pinned to ${ENGINE.name} ${ENGINE.version}, but node_modules has ${found}. Run "npm install", or follow the note in server/forge/engine.js to move the pin.`);
  }
  return path.join(dir, 'dist', ENGINE.file);
}

/** Where the engine's own documentation lives (its skill files and type definitions). */
export function engineDocsDir() {
  return packageDir(ENGINE.name);
}

const kitModules = () => fs.readdirSync(KIT_DIR).filter((f) => f.endsWith('.js')).sort();

let cachedFiles = null;
/** Every file of a game's kit folder as [relative path, Buffer]. Read once per process. */
function kitFiles() {
  if (cachedFiles) return cachedFiles;
  const files = [];
  for (const f of kitModules()) files.push([f, fs.readFileSync(path.join(KIT_DIR, f))]);
  files.push([ENGINE.file, fs.readFileSync(engineSource())]);
  const fontDir = path.join(packageDir('@fontsource/silkscreen'), 'files');
  files.push(['fonts/silkscreen-400.woff2', fs.readFileSync(path.join(fontDir, 'silkscreen-latin-400-normal.woff2'))]);
  files.push(['fonts/silkscreen-700.woff2', fs.readFileSync(path.join(fontDir, 'silkscreen-latin-700-normal.woff2'))]);
  const licences = [
    `Gamestation kit ${KIT.version}. This folder is written by the Cartridge Forge. It holds third-party software:`,
    '',
    `== ${ENGINE.name} ${ENGINE.version} (${ENGINE.file}) ==`,
    fs.readFileSync(path.join(packageDir(ENGINE.name), 'LICENSE.md'), 'utf8').trim(),
    '',
    '== Silkscreen (fonts/silkscreen-*.woff2) ==',
    fs.readFileSync(path.join(packageDir('@fontsource/silkscreen'), 'LICENSE'), 'utf8').trim(),
    '',
  ].join('\n');
  files.push(['LICENSES.txt', Buffer.from(licences)]);
  const info = { kit: KIT.version, engine: `${ENGINE.name} ${ENGINE.version}`, files: Object.fromEntries(files.map(([f, b]) => [f, sha(b)])) };
  files.push(['kit.json', Buffer.from(JSON.stringify(info, null, 2) + '\n')]);
  cachedFiles = files;
  return files;
}

/** Put the kit, the engine and the font into <gameDir>/kit/. */
export function stageKit(gameDir) {
  const dest = path.join(gameDir, 'kit');
  for (const [rel, buf] of kitFiles()) {
    const abs = path.join(dest, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
  }
  return dest;
}

/** Problems with a game's kit folder: files that are missing or no longer what the forge wrote. */
export function kitProblems(gameDir) {
  const problems = [];
  for (const [rel, buf] of kitFiles()) {
    const abs = path.join(gameDir, 'kit', rel);
    if (!fs.existsSync(abs)) problems.push({ file: `kit/${rel}`, message: 'This kit file is missing. The kit folder is written by the forge.' });
    else if (sha(fs.readFileSync(abs)) !== sha(buf)) problems.push({ file: `kit/${rel}`, message: 'This kit file was changed. The kit folder is read-only: change the game, not the kit.' });
  }
  return problems;
}

/** True when a staged game is built on the kit. */
export const isKitGame = (gameDir) => fs.existsSync(path.join(gameDir, 'kit', 'kit.json'));

function readTemplate(name) {
  const dir = path.join(TEMPLATES_DIR, name);
  const file = path.join(dir, 'template.json');
  if (!fs.existsSync(file)) return null;
  return { ...JSON.parse(fs.readFileSync(file, 'utf8')), dir };
}

/** The templates that exist, in a fixed order. */
export function listTemplates() {
  const order = ['single-screen', 'top-down', 'side-scroller', 'isometric', 'grid-puzzle'];
  const names = fs.existsSync(TEMPLATES_DIR) ? fs.readdirSync(TEMPLATES_DIR).filter((n) => fs.existsSync(path.join(TEMPLATES_DIR, n, 'template.json'))) : [];
  names.sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99 || a.localeCompare(b));
  return names.map(readTemplate);
}

export function getTemplate(name) {
  const t = readTemplate(String(name || ''));
  if (!t) throw new Error(`There is no template called "${name}". Templates: ${listTemplates().map((x) => x.name).join(', ')}`);
  return t;
}

/**
 * Start a game folder from a template: the template's files, the kit and the page shell.
 * `edit(rel, text)` may return changed text for a file (demo mode themes the game with it).
 */
export function stageTemplate(name, gameDir, { title, background, edit } = {}) {
  const t = getTemplate(name);
  const copy = (from, rel) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const next = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) copy(path.join(from, e.name), next);
      else if (next !== 'template.json') {
        const abs = path.join(gameDir, next);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        let buf = fs.readFileSync(path.join(from, e.name));
        if (edit && /\.(js|json)$/.test(next)) {
          const out = edit(next, buf.toString('utf8'));
          if (typeof out === 'string') buf = Buffer.from(out);
        }
        fs.writeFileSync(abs, buf);
      }
    }
  };
  fs.mkdirSync(gameDir, { recursive: true });
  copy(t.dir, '');
  stageKit(gameDir);
  fs.writeFileSync(path.join(gameDir, 'index.html'), kitShell(title || t.title, background));
  return t;
}
