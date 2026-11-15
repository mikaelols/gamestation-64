// Every template, staged with the kit exactly as the forge stages it, must pass every gate in the
// headless runner: boot, flow, controls, play, soak, replay (strict: the same seed and input must
// give the same game) and screens. This is the test that the kit, the templates and the runner
// still agree with each other and with the pinned engine.
//   npm run test:templates              all templates
//   npm run test:templates -- isometric one of them
// It needs a Chromium-based browser on the machine (Edge or Chrome; FORGE_BROWSER points at another).
// Without one it says so loudly and does not fail: the other tests still cover the pipeline.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRunner, RunnerUnavailable } from './runner/index.js';
import { listTemplates, stageTemplate } from './engine.js';
import { checkProject } from './checks.js';

/**
 * The gates must also fail when they should. Two games are broken on purpose:
 *  - the isometric hero is given 4 facings: the playbook says an isometric hero who walks 8 ways
 *    needs 8, and the controls gate must say so;
 *  - a play scene that throws after a few seconds: the flow or the soak gate must catch it.
 * Then the dashboard's fallback test (used when no browser can start on the build machine) is
 * checked against a kit game: it reads the canvas back from outside, which WebGL only allows
 * because kit/boot.js notices it is being probed.
 */
async function checkRules(runner, root) {
  let bad = 0;
  const expectFail = async (name, dir, gate, re) => {
    const report = await runner.run({ dir, mode: 'quick' });
    const row = report.gates.find((g) => g.id === gate);
    if (report.ok || !row || row.status !== 'fail' || !re.test(row.detail)) {
      bad += 1;
      console.log(`FAILED ${name}: the ${gate} gate should have failed with ${re}\n  ${report.gates.map((g) => `${g.status} ${g.title}: ${g.detail.split('\n')[0]}`).join('\n  ')}`);
    } else console.log(`forge gate rule OK  (${name}: ${row.detail.split('\n')[0].slice(0, 110)})`);
  };

  const four = path.join(root, 'rule-four-facings');
  stageTemplate('isometric', four, {
    edit: (rel, text) => (rel === 'assets/manifest.json' ? text.replace('"directions": 8, "mirror": true', '"directions": 4, "mirror": true') : undefined),
  });
  await expectFail('an isometric hero with 4 facings', four, 'controls', /An isometric hero who moves in 8 directions needs 8 facings/);

  const crash = path.join(root, 'rule-crash');
  stageTemplate('single-screen', crash, {
    edit: (rel, text) => (rel === 'scenes/play.js' ? text.replace('    const T = tuning;\n    const dt =', '    if (this.score >= 20) this.noSuchThing.explode();\n    const T = tuning;\n    const dt =') : undefined),
  });
  const crashReport = await runner.run({ dir: crash, mode: 'quick' });
  const caught = crashReport.gates.find((g) => g.status === 'fail' && /noSuchThing|explode|undefined/.test(g.detail));
  if (crashReport.ok || !caught) {
    bad += 1;
    console.log(`FAILED a game that crashes while playing passed its gates:\n  ${crashReport.summary}`);
  } else console.log(`forge gate rule OK  (a crash in play is caught by the ${caught.id} gate)`);

  // the dashboard's fallback: the staged game in a frame under /__forge/<id>/, its canvas read from outside
  const host = path.join(root, 'probe');
  stageTemplate('single-screen', path.join(host, '__forge', 'job1'));
  fs.writeFileSync(path.join(host, 'index.html'), '<!doctype html><title>probe</title><body style="margin:0"><iframe id="f" src="/__forge/job1/index.html" style="width:640px;height:360px;border:0"></iframe>');
  const { serveDir } = await import('./runner/index.js');
  const { chromium } = await import('playwright-core');
  const server = await serveDir(host);
  const browser = await chromium.launch({ channel: runner.browser === 'msedge' || runner.browser === 'chrome' ? runner.browser : undefined, executablePath: runner.browser !== 'msedge' && runner.browser !== 'chrome' ? runner.browser : undefined, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    await page.goto(`${server.url}/index.html`);
    await page.waitForFunction(() => document.getElementById('f').contentWindow.__gs64?.ready, null, { timeout: 15000 });
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => {
      const canvas = document.getElementById('f').contentDocument.getElementById('game');
      const probe = document.createElement('canvas');
      probe.width = 24;
      probe.height = 16;
      const ctx = probe.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0, 24, 16);
      const d = ctx.getImageData(0, 0, 24, 16).data;
      const colours = new Set();
      for (let i = 0; i < d.length; i += 4) colours.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
      return colours.size;
    });
    if (seen > 2) console.log(`forge gate rule OK  (the dashboard's fallback test can read a kit game's canvas: ${seen} colours)`);
    else {
      bad += 1;
      console.log(`FAILED the dashboard's fallback test sees a blank canvas (${seen} colours): kit/boot.js must keep the drawing buffer when the game is framed under /__forge/.`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return bad;
}

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const templates = listTemplates().filter((t) => !only.length || only.includes(t.name));
if (!templates.length) {
  console.error(`No such template. Templates: ${listTemplates().map((t) => t.name).join(', ')}`);
  process.exit(2);
}

let runner;
try {
  runner = await createRunner();
} catch (err) {
  if (!(err instanceof RunnerUnavailable)) throw err;
  console.log(`\n  forge templates: SKIPPED. The headless runner could not start, so NO template was test-played.\n  ${err.message}\n`);
  process.exit(0);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-templates-'));
let failed = 0;
try {
  for (const t of templates) {
    const dir = path.join(root, t.name, 'game');
    stageTemplate(t.name, dir);
    const check = checkProject(dir);
    const t0 = Date.now();
    const report = await runner.run({ dir, out: path.join(root, t.name, 'qa'), mode: 'full', strict: true });
    const bad = [...check.problems.map((p) => `static: ${p.file}: ${p.message}`), ...report.gates.filter((g) => g.status !== 'pass').map((g) => `${g.status} ${g.title}: ${g.detail}`)];
    if (bad.length) {
      failed += 1;
      console.log(`FAILED ${t.name}\n  ${bad.join('\n  ')}`);
    } else {
      const play = report.gates.find((g) => g.id === 'play');
      console.log(`forge template ${t.name} OK  (${report.gates.length} gates, ${report.shots.length} screenshots, ${((Date.now() - t0) / 1000).toFixed(0)} s. ${play ? play.detail : ''})`);
    }
  }
  failed += await checkRules(runner, root);
} finally {
  await runner.close();
  fs.rmSync(root, { recursive: true, force: true });
}
if (failed) {
  console.error(`\n${failed} template${failed > 1 ? 's' : ''} failed. Run "npm run qa -- <template> --out <folder>" to see the screenshots.`);
  process.exit(1);
}
console.log(`forge templates OK  (${templates.length} of them, ${runner.browser})`);
