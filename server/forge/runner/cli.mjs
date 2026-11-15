// Run the gates on a template or on any kit game folder, from the command line.
//
//   npm run qa -- single-screen            a template: staged into a temp folder, then tested
//   npm run qa -- public/games/my-game     a game folder (it must be built on the kit)
//   npm run qa -- isometric --quick        the fast set of gates
//   npm run qa -- isometric --out qa-out   keep the report and the screenshots there
//   npm run qa -- isometric --touch        also test the phone viewport
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRunner, RunnerUnavailable } from './index.js';
import { stageTemplate, listTemplates, isKitGame } from '../engine.js';
import { checkProject } from '../checks.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : '';
};
const target = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out' && args[i - 1] !== '--seed');
if (!target) {
  console.log(`Usage: npm run qa -- <template or game folder> [--quick] [--touch] [--out <folder>] [--seed <n>]\nTemplates: ${listTemplates().map((t) => t.name).join(', ')}`);
  process.exit(2);
}

let dir = path.resolve(target);
let temp = '';
const template = listTemplates().find((t) => t.name === target);
if (template) {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), `forge-qa-${template.name}-`));
  dir = path.join(temp, 'game');
  stageTemplate(template.name, dir);
} else if (!fs.existsSync(dir) || !isKitGame(dir)) {
  console.error(`${target} is not a template and not a kit game folder (no kit/kit.json in it).`);
  process.exit(2);
}

const out = value('out') ? path.resolve(value('out')) : path.join(temp || dir, '..', 'qa');
let code = 0;
try {
  const check = checkProject(dir);
  for (const p of check.problems) console.log(`FAIL static: ${p.file}: ${p.message}`);
  for (const w of check.warnings) console.log(`warn static: ${w.file}: ${w.message}`);
  const runner = await createRunner();
  try {
    const report = await runner.run({ dir, out, mode: flag('quick') ? 'quick' : 'full', touch: flag('touch'), strict: !!template, seed: Number(value('seed')) || 7 });
    console.log(report.summary);
    console.log(`\n${report.ok && check.ok ? 'PASSED' : 'FAILED'} (${report.browser}). Report and screenshots: ${out}`);
    if (!report.ok || !check.ok) code = 1;
  } finally {
    await runner.close();
  }
} catch (err) {
  if (err instanceof RunnerUnavailable) console.error(`Could not run: ${err.message}`);
  else console.error(err);
  code = 1;
} finally {
  if (temp && !value('out')) console.log(`(temp folder kept for inspection: ${temp})`);
}
process.exit(code);
