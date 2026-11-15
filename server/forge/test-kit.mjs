// Offline test of what the build pipeline stands on: the engine pin, the kit and how it is staged,
// the static checks of a kit game, the playbooks and the engineer's file tools. No browser, no API.
//   npm run test:forge
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE, KIT, KIT_DIR, engineSource, engineDocsDir, listTemplates, stageTemplate, kitProblems, isKitGame, isProtected } from './engine.js';
import { checkProject, REMOVED_ENGINE_CALLS } from './checks.js';
import { listPlaybooks, loadPlaybook, sectionOf, pickPlaybooks, perspectivePlaybook, SECTIONS, MAX_WORDS } from './playbooks.js';
import { TOOLS, resolveInJob, inputProblem, toolSchemas } from './tools.js';
import { rng } from './kit/qa.js';
import { createIso } from './kit/iso.js';
import { facingFromVector } from './kit/actor.js';
import engineerAgent from './agents/lead-engineer.js';
import directorAgent from './agents/game-director.js';
import { MODELS } from './pricing.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-kit-'));
const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', '..', 'package.json'), 'utf8'));

try {
  // ---------- the engine is pinned to one exact version, in two places that must agree ----------
  assert.equal(pkg.devDependencies[ENGINE.name], ENGINE.version, `package.json must pin ${ENGINE.name} to exactly ${ENGINE.version} (no ^ or ~): the forge copies it into every game`);
  assert.ok(fs.statSync(engineSource()).size > 500000, 'the engine file is there');
  assert.match(fs.readFileSync(path.join(KIT_DIR, 'qa.js'), 'utf8'), new RegExp(`KIT_VERSION = '${KIT.version.replace(/\./g, '\\.')}'`), 'engine.js and kit/qa.js agree on the kit version');
  assert.ok(fs.existsSync(path.join(engineDocsDir(), 'skills', 'v3-to-v4-migration', 'SKILL.md')), 'the engine ships its own guides, which phaser_docs reads');

  // ---------- templates ----------
  const templates = listTemplates();
  assert.ok(templates.some((t) => t.name === 'single-screen') && templates.some((t) => t.name === 'isometric'), 'the first two templates exist');
  for (const t of templates) {
    for (const key of ['name', 'title', 'perspective', 'summary', 'suits', 'movement', 'size', 'art', 'playbooks']) assert.ok(t[key], `template ${t.name} has "${key}" in template.json`);
    const dir = path.join(root, t.name);
    stageTemplate(t.name, dir, { title: 'Test' });
    assert.ok(isKitGame(dir), `${t.name}: staged with the kit`);
    const check = checkProject(dir);
    assert.deepEqual(check.problems, [], `${t.name}: passes the static check`);
    assert.deepEqual(check.warnings, [], `${t.name}: with no warnings`);
    assert.ok(!Object.keys(check.files).some((f) => f.startsWith('kit/')), `${t.name}: kit files are not listed as the game's files`);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'assets', 'manifest.json'), 'utf8'));
    const hero = manifest.assets.find((a) => a.kind === 'character' && (a.directions || 1) > 1);
    assert.ok(hero && hero.animations.idle && hero.animations.walk, `${t.name}: the hero has idle and walk for every facing`);
    assert.ok(/<script src="\.\/kit\/phaser\.min\.js">/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')), `${t.name}: the page loads the local engine`);
  }
  const iso = JSON.parse(fs.readFileSync(path.join(root, 'isometric', 'assets', 'manifest.json'), 'utf8')).assets.find((a) => a.id === 'hero');
  assert.equal(iso.directions, 8, 'the isometric hero has 8 facings');

  // ---------- the static checks of a kit game ----------
  const game = path.join(root, 'single-screen');
  const play = path.join(game, 'scenes', 'play.js');
  const original = fs.readFileSync(play, 'utf8');
  const problemsWith = (code, file = play) => {
    const before = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, `${before}\n${code}\n`);
    const check = checkProject(game);
    fs.writeFileSync(file, before);
    return check;
  };
  const says = (code, re, level = 'problems') => assert.ok(problemsWith(code)[level].some((p) => re.test(p.message)), `the check must flag: ${code}`);
  says('const a = sprite.setTintFill(0xffffff);', /setTintFill\(\) and tintFill were removed/);
  says('sprite.preFX.addGlow();', /preFX and postFX were removed/);
  says('const m = new Phaser.Display.Masks.BitmapMask(scene, o);', /BitmapMask was removed/);
  says('const p = new Phaser.Geom.Point(1, 2);', /Geom\.Point was removed/);
  says('const t = Phaser.Math.PI2;', /PI2 was removed/);
  says('sprite.setPipeline("Light2D");', /Pipelines were removed/);
  says('fetch("./data.json");', /reaches for the network/);
  says('const u = "https://example.com/x.png";', /external URL/);
  says('if (e.key === "Escape") quit();', /Escape/);
  says('alert("hi");', /alert\(\), confirm\(\) and prompt\(\)/);
  says('const g = new Phaser.Game({});', /boot\(\) from kit\/boot\.js/);
  says('import Phaser from "phaser";', /Only relative imports/);
  says('import { nope } from "../kit/input.js";', /does not export it/);
  says('import { x } from "../kit/missing.js";', /the kit has no missing\.js/);
  says('assets.add(this, "dragon", 0, 0);', /"dragon", which is not in assets\/manifest\.json/);
  says('const r = Math.random();', /Use rng from kit\/qa\.js/, 'warnings');
  says('localStorage.setItem("a", "b");', /Use save from kit\/tuning\.js/, 'warnings');
  says('setTimeout(() => {}, 100);', /Uses real time/, 'warnings');
  says('window.addEventListener("keydown", () => {});', /Reads the keyboard directly/, 'warnings');
  assert.equal(REMOVED_ENGINE_CALLS.length >= 9, true);
  // a call the kit itself offers must not be mistaken for a forbidden one
  assert.deepEqual(problemsWith('ui.text(this, 0, 0, "x"); this.hud.set("prompt", "PRESS START");').problems, []);
  assert.equal(fs.readFileSync(play, 'utf8'), original);

  // the kit folder is read-only: a change or a missing file is a problem
  const kitFile = path.join(game, 'kit', 'input.js');
  const kitText = fs.readFileSync(kitFile);
  fs.writeFileSync(kitFile, `${kitText}\n// hacked`);
  assert.ok(kitProblems(game).some((p) => p.file === 'kit/input.js' && /was changed/.test(p.message)), 'a changed kit file is found');
  assert.equal(checkProject(game).ok, false);
  fs.rmSync(kitFile);
  assert.ok(kitProblems(game).some((p) => p.file === 'kit/input.js' && /missing/.test(p.message)));
  fs.writeFileSync(kitFile, kitText);
  assert.deepEqual(kitProblems(game), []);

  // tuning.json and the manifest must be valid, and a character that turns needs idle and walk
  const tuningFile = path.join(game, 'tuning.json');
  const tuningText = fs.readFileSync(tuningFile, 'utf8');
  fs.writeFileSync(tuningFile, '{ "round": ');
  assert.ok(checkProject(game).problems.some((p) => p.file === 'tuning.json' && /Not valid JSON/.test(p.message)));
  fs.writeFileSync(tuningFile, tuningText);
  const manifestFile = path.join(game, 'assets', 'manifest.json');
  const manifestText = fs.readFileSync(manifestFile, 'utf8');
  const broken = JSON.parse(manifestText);
  delete broken.assets[0].animations.walk;
  broken.assets.push({ id: 'Bad Id', kind: 'monster', size: [0, 5] });
  fs.writeFileSync(manifestFile, JSON.stringify(broken));
  const bad = checkProject(game).problems.map((p) => p.message).join('\n');
  assert.match(bad, /has 8 facings but no "walk" animation\. A character that moves needs idle and walk frames for every facing/, 'the playbook rule is a check');
  assert.match(bad, /Every asset needs an id in lower case/);
  assert.match(bad, /kind must be one of/);
  assert.match(bad, /size must be \[width, height\]/);
  fs.writeFileSync(manifestFile, manifestText);
  fs.renameSync(path.join(game, 'bot.js'), path.join(game, 'bot.off'));
  assert.ok(checkProject(game).problems.some((p) => /bot\.js does not exist/.test(p.message)), 'every game ships its test bot');
  fs.renameSync(path.join(game, 'bot.off'), path.join(game, 'bot.js'));
  assert.equal(checkProject(game).ok, true);

  // ---------- playbooks: the Agent Skills format, the six sections, one page each ----------
  const books = listPlaybooks();
  for (const need of ['gs64-kit', 'phaser', 'single-screen', 'isometric-2to1', 'arcade', 'game-feel', 'controls-and-touch', 'screens-and-hud']) assert.ok(books.includes(need), `the ${need} playbook exists`);
  for (const name of books) {
    const raw = fs.readFileSync(path.join(here, 'playbooks', name, 'SKILL.md'), 'utf8');
    assert.match(raw, /^---\nname: [a-z0-9-]+\ndescription: .{40,}\n---\n/, `${name}: starts with the name and description of an Agent Skill`);
    const book = loadPlaybook(name);
    assert.equal(book.name, name, `${name}: the name matches its folder`);
    assert.ok(book.words <= MAX_WORDS, `${name}: ${book.words} words, a playbook is one page (at most ${MAX_WORDS})`);
    for (const s of SECTIONS) {
      if (name === 'phaser' && s === 'Asset rules') continue; // the engine playbook has "What changed since Phaser 3" instead
      assert.ok(sectionOf(book, s).length > 40, `${name}: has a "${s}" section`);
    }
    assert.ok(!/[\u2014]/.test(raw), `${name}: no em dashes`);
  }
  const isoBook = loadPlaybook('isometric-2to1');
  assert.match(sectionOf(isoBook, 'Must have'), /A hero who moves 8 ways has 8 facings/);
  assert.match(sectionOf(isoBook, 'Must have'), /Every facing has an idle and a walk animation/);
  assert.match(sectionOf(isoBook, 'QA checks'), /Each of the 8 inputs moves the hero the right way on the screen and plays `walk:<that facing>`/);
  assert.match(sectionOf(loadPlaybook('phaser'), 'What changed since Phaser 3'), /setTintMode\(Phaser\.TintModes\.FILL\)/);
  for (const t of templates) assert.ok(perspectivePlaybook(t.name), `template ${t.name} maps to a perspective playbook`);
  // the picker hands each agent only what it needs: four to six
  const base = { genre: 'Arcade', devices: ['keyboard'], boosters: ['juice'], players: '1', tier: 'standard' };
  assert.deepEqual(pickPlaybooks({ role: 'engineer', template: 'isometric', spec: base }), ['gs64-kit', 'phaser', 'isometric-2to1', 'screens-and-hud', 'arcade', 'game-feel']);
  assert.deepEqual(pickPlaybooks({ role: 'engineer', template: 'single-screen', spec: { ...base, devices: ['keyboard', 'touch'] } }), ['gs64-kit', 'phaser', 'single-screen', 'screens-and-hud', 'controls-and-touch', 'arcade']);
  assert.equal(pickPlaybooks({ role: 'engineer', template: 'single-screen', spec: { ...base, tier: 'sketch' } }).length, 5);
  assert.deepEqual(pickPlaybooks({ role: 'director', spec: base }), ['arcade', 'screens-and-hud', 'game-feel']);
  assert.ok(pickPlaybooks({ role: 'engineer', template: 'single-screen', spec: { ...base, genre: 'Racing' } }).includes('arcade'), 'an action genre without a playbook yet borrows arcade');
  assert.ok(!pickPlaybooks({ role: 'engineer', template: 'grid-puzzle', spec: { ...base, genre: 'Puzzle' } }).includes('arcade'), 'a puzzle does not');
  assert.ok(!pickPlaybooks({ role: 'engineer', template: 'grid-puzzle', spec: { ...base, genre: 'Surprise me' } }).includes('arcade'), 'nor a puzzle whose genre the player left open');
  assert.ok(pickPlaybooks({ role: 'engineer', template: 'isometric', spec: { ...base, genre: 'Surprise me' } }).includes('arcade'));
  assert.deepEqual(pickPlaybooks({ role: 'director', spec: { ...base, genre: 'Surprise me' } }), ['screens-and-hud', 'game-feel'], 'with no genre chosen the Director gets no genre playbook');
  assert.ok(pickPlaybooks({ role: 'engineer', template: 'grid-puzzle', spec: { ...base, genre: 'Puzzle' } }).includes('grid-puzzle'));

  // ---------- agents are data ----------
  for (const agent of [engineerAgent, directorAgent]) {
    for (const key of ['name', 'description', 'model', 'effort', 'tools', 'maxTurns', 'prompt']) assert.ok(agent[key], `${agent.name} has "${key}"`);
    for (const tier of ['sketch', 'standard', 'polished']) assert.ok(agent.effort[tier] && agent.maxTurns[tier] > 0, `${agent.name} has effort and turns for ${tier}`);
  }
  assert.equal(engineerAgent.model, MODELS.engineer);
  assert.equal(directorAgent.model, MODELS.director);
  assert.deepEqual(engineerAgent.maxTurns, { sketch: 40, standard: 80, polished: 160 });
  for (const name of engineerAgent.tools.filter((n) => n !== 'hand_over')) assert.ok(TOOLS[name] && typeof TOOLS[name].run === 'function', `the ${name} tool is one plain function`);
  assert.ok(!engineerAgent.tools.includes('bash') && !Object.keys(TOOLS).some((n) => /bash|shell|exec/.test(n)), 'agents get no shell');
  assert.ok(toolSchemas(['view', 'create']).every((t) => t.input_schema.type === 'object' && t.description.length > 40));

  // ---------- the file tools are confined to the job folder ----------
  const ctx = { jobDir: path.join(root, 'job'), gameDir: path.join(root, 'job', 'game'), state: {}, log() {}, docsDir: engineDocsDir() };
  stageTemplate('single-screen', ctx.gameDir, { title: 'Job' });
  const refuses = (rel, write, re) => assert.throws(() => resolveInJob(ctx, rel, { write }), re, `${write ? 'write' : 'read'} ${rel}`);
  refuses('../outside.js', true, /outside your workspace/);
  refuses('game/../../outside.js', true, /outside your workspace/);
  refuses('C:/Windows/system.ini', false, /outside your workspace|not part of your workspace/);
  refuses('/etc/passwd', false, /not part of your workspace/);
  refuses('game/kit/boot.js', true, /read-only/);
  refuses('game/index.html', true, /read-only/);
  refuses('design.md', true, /cannot write/);
  refuses('job.json', false, /not part of your workspace/);
  refuses('game/assets/hero.png', true, /only text files/);
  assert.equal(resolveInJob(ctx, 'game/scenes/play.js', { write: true }).rel, 'game/scenes/play.js');
  assert.equal(resolveInJob(ctx, './game\\tuning.json').rel, 'game/tuning.json', 'Windows slashes are understood');
  assert.equal(resolveInJob(ctx, 'game/kit/input.js').rel, 'game/kit/input.js', 'the kit can be read');
  assert.ok(isProtected('kit/qa.js') && isProtected('index.html') && !isProtected('main.js'));
  assert.match(await TOOLS.view.run(ctx, { path: 'game/kit/phaser.min.js' }), /Use phaser_docs/);
  assert.match(await TOOLS.view.run(ctx, { path: 'game/main.js', start_line: 1, end_line: 2 }), /^\(lines 1 to 2 of \d+\)/);
  await assert.rejects(TOOLS.view.run(ctx, { path: 'game/nope.js' }), /There is no game\/nope\.js/);
  assert.match(await TOOLS.run_checks.run(ctx, {}), /The static check found nothing/);
  assert.match(await TOOLS.phaser_docs.run(ctx, { query: 'no-such-thing-xyz' }), /Nothing found[\s\S]*Topics: /);
  // with eager input streaming the API does not validate tool input, so the forge does
  const schema = TOOLS.str_replace.input_schema;
  assert.equal(inputProblem(schema, { path: 'a', old_str: 'b', new_str: '' }), '');
  assert.match(inputProblem(schema, { path: 'a', old_str: 'b' }), /"new_str" is missing/);
  assert.match(inputProblem(schema, { path: 5, old_str: 'b', new_str: 'c' }), /"path" must be a string/);
  assert.match(inputProblem(schema, 'not an object'), /not a JSON object/);
  assert.match(inputProblem(TOOLS.screenshot.input_schema, { moment: 'boss' }), /must be one of: title, play, gameover/);

  // ---------- the kit's pure maths ----------
  rng.seed(42);
  const a = [rng.float(), rng.int(1, 6), rng.range(0, 10)];
  rng.seed(42);
  assert.deepEqual([rng.float(), rng.int(1, 6), rng.range(0, 10)], a, 'the same seed gives the same numbers');
  for (let i = 0; i < 200; i++) assert.ok(rng.int(1, 6) >= 1 && rng.int(1, 6) <= 6);
  const map = createIso({ tileW: 64, tileH: 32, originX: 320, originY: 30 });
  const s = { ...map.toScreen(3.5, 2.25) };
  const w = map.toWorld(s.x, s.y);
  assert.ok(Math.abs(w.x - 3.5) < 1e-9 && Math.abs(w.y - 2.25) < 1e-9, 'grid to screen and back');
  assert.deepEqual({ ...map.pick(320, 31) }, { col: 0, row: 0 }, 'the top corner belongs to tile 0,0');
  assert.ok(map.depth(2, 2) > map.depth(1, 2) && map.depth(1, 2, 10) > map.depth(1, 2), 'lower on the screen draws on top, height breaks ties');
  for (let k = 0; k < 8; k++) {
    const d = map.dirToWorld(Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4));
    assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9, 'every screen direction has the same speed on the map');
  }
  const right = { ...map.dirToWorld(1, 0) };
  const moved = { ...map.toScreen(right.x, right.y) };
  const origin = { ...map.toScreen(0, 0) };
  assert.ok(moved.x > origin.x && Math.abs(moved.y - origin.y) < 1e-9, '"right" walks right on the screen');
  assert.equal(facingFromVector(1, 0, 8, 'S'), 'E');
  assert.equal(facingFromVector(-0.7, -0.7, 8, 'S'), 'NW');
  assert.equal(facingFromVector(0, 1, 4, 'E'), 'S');
  assert.equal(facingFromVector(-1, 0, 2, 'E'), 'W');
  assert.equal(facingFromVector(0, 0, 8, 'NE'), 'NE', 'standing still keeps the facing');
  assert.equal(facingFromVector(Math.cos(0.5), Math.sin(0.5), 8, 'E'), 'E', 'a stick near the edge of a sector does not flip the facing');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('forge kit, checks, playbooks and tools OK');
