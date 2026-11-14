// Offline test of the live pipeline (Director loop, delegation, builders, checks, finish).
// It runs the real runLive() against a scripted fake of the Anthropic client, so it costs nothing
// and needs no API key:   npm run test:forge
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Job } from './job.js';
import { runLive } from './live.js';
import { installGame } from './install.js';
import { makePitch, makeArtwork, draftDir } from './draft.js';
import { MODELS, PRICES } from './pricing.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const tpl = (f) => fs.readFileSync(path.join(here, 'demo-template', f), 'utf8');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-live-'));
fs.mkdirSync(path.join(root, 'public', 'games'), { recursive: true });

const usage = (i, o) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });
const FILES = ['main.js', 'game.js', 'fx.js', 'audio.js'];
const config = `export const CONFIG = { key:'t', title:'T', glyph:'x', good:'y', bad:'z', power:'p', colors:{bg1:'#000',bg2:'#111',accent:'#fff',accent2:'#f0f'}, difficulty:1, roundTime:60, sound:true, juice:true, highscore:true, powerups:true, tutorial:true, pause:true, access:false, touch:true };\n`;

const seen = { director: [], builders: [] };
let directorTurn = 0;
let brokeOnce = false;

function stream(message, events = []) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const e of events) yield e;
    },
    async finalMessage() {
      return message;
    },
  };
}

const fake = {
  beta: {
    messages: {
      stream(params) {
        // Only the Director is given tools, so this does not depend on which model plays which role.
        if (params.tools) {
          seen.director.push({ ...params, messages: structuredClone(params.messages) }); // the loop mutates its array
          directorTurn += 1;
          const think = [{ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: `turn ${directorTurn}. ` } }];
          if (directorTurn === 1) {
            return stream(
              {
                stop_reason: 'tool_use',
                usage: usage(3000, 9000),
                content: [
                  { type: 'thinking', thinking: 'plan', signature: 'x' },
                  {
                    type: 'tool_use',
                    id: 'tu1',
                    name: 'delegate_tasks',
                    input: {
                      design_doc: 'CONTRACT: createGame({canvas,audio,fx}) ...',
                      tasks: [...FILES, 'config.js'].map((file) => ({ file, role: `Builder ${file}`, brief: `Write ${file}` })),
                    },
                  },
                ],
              },
              think,
            );
          }
          if (directorTurn === 2) {
            // the first round deliberately broke fx.js: ask for a fix round
            return stream(
              {
                stop_reason: 'tool_use',
                usage: usage(14000, 2500),
                content: [{ type: 'tool_use', id: 'tu2', name: 'delegate_tasks', input: { tasks: [{ file: 'fx.js', role: 'Builder fx.js', brief: 'Fix the syntax error' }] } }],
              },
              think,
            );
          }
          if (directorTurn === 3) {
            return stream({ stop_reason: 'tool_use', usage: usage(17000, 800), content: [{ type: 'tool_use', id: 'tu3', name: 'playtest', input: {} }] }, think);
          }
          return stream(
            {
              stop_reason: 'tool_use',
              usage: usage(18000, 900),
              content: [
                {
                  type: 'tool_use',
                  id: 'tu4',
                  name: 'finish',
                  input: { title: 'Fake Fun', tagline: 'It is a test.', description: 'A game made by a fake.', controls: 'Arrows.', genre: 'Arcade', players: '1', shell: 'gold', colors: ['#112233', '#ff00aa'], badge: 'Test' },
                },
              ],
            },
            think,
          );
        }

        // builders
        seen.builders.push(params);
        const prompt = params.messages[0].content;
        const file = (prompt.match(/^File: (.+)$/m) || [])[1];
        let code = file === 'config.js' ? config : tpl(file);
        if (file === 'fx.js' && !brokeOnce) {
          brokeOnce = true;
          code = `// a builder that lost the plot\nexport function createFx( {\n  this is not javascript at all\n  const x = ;\n};\n`;
        }
        return stream(
          { stop_reason: 'end_turn', usage: usage(4000, 7000), content: [{ type: 'text', text: `Here you go:\n\`\`\`js\n${code}\n\`\`\`` }] },
          [{ type: 'content_block_delta', delta: { type: 'text_delta', text: code.slice(0, 50) } }],
        );
      },
    },
  },
};

const spec = {
  mode: 'live', title: '', idea: 'a test game', genre: 'Arcade', style: 'Surprise me', players: '1', difficulty: 'normal',
  length: 'medium', devices: ['keyboard'], boosters: ['sound'], shell: 'auto', tier: 'polished', budgetUsd: 10,
  draftId: 'dtest',
  pitch: { title: 'Pitch Title', tagline: 'From the pitch.', long: 'Para one.\n\nPara two.', features: ['One', 'Two'], controls: 'Arrows.', genre: 'Arcade', colors: ['#112233', '#ff00aa'] },
};
// the draft's approved artwork, as the preview step leaves it
fs.mkdirSync(draftDir(root, 'dtest'), { recursive: true });
fs.writeFileSync(path.join(draftDir(root, 'dtest'), 'label.webp'), 'fake-webp');
const job = new Job('test-live', spec, root);
const meta = await runLive(job, { env: {}, client: fake });

// the whole conversation
assert.equal(directorTurn, 4, 'Director takes four turns: delegate, fix, playtest, finish');
assert.equal(seen.builders.length, 6, 'five first-round builders plus one fix builder');
assert.ok(seen.director[0].tools.some((t) => t.name === 'playtest'), 'playtest tool offered on this tier');
assert.equal(seen.director[0].model, MODELS.director, 'the Director role gets the Director model');
assert.equal(seen.builders[0].model, MODELS.builder, 'the builders get the builder model');
assert.ok(seen.builders.every((b) => !b.tools), 'builders get no tools');
// What Claude Opus 5.5 (the Director) rejects or changes: forced tool use and switched-off or
// budgeted thinking are a 400, and with no effort it would run at "medium".
for (const turn of seen.director) {
  assert.equal(turn.tool_choice, undefined, 'no forced tool_choice on the Director');
  assert.equal(turn.thinking?.type, 'adaptive', 'adaptive thinking on the Director');
  assert.equal(turn.output_config?.effort, 'high', 'the tier sets the Director effort explicitly');
}
for (const [role, model] of Object.entries(MODELS)) assert.ok(PRICES[model]?.output > 0, `${role} (${model}) has a price`);
const fixPrompt = seen.builders[5].messages[0].content;
assert.match(fixPrompt, /Current content of fx\.js/, 'the fix builder is shown the broken file');
assert.match(fixPrompt, /Syntax error/, 'and the automatic check result');
// tool results fed back to the Director carry the check output, never raw code
const round1 = JSON.stringify(seen.director[1].messages.at(-1));
assert.match(round1, /Syntax error/);
assert.ok(!round1.includes('getContext'), 'no source code is sent back to the Director');
assert.ok(round1.includes('createGame'), 'but the export lists are');

// outcome
assert.equal(meta.title, 'Pitch Title', 'the approved title wins over the Director');
assert.match(JSON.stringify(seen.director[0].messages[0]), /approved cartridge pitch/);
assert.deepEqual(meta.colors, ['#112233', '#ff00aa']);
assert.ok(job.usage.director.cost > 0 && job.usage.builders.cost > 0, 'usage and cost are metered per role');
assert.equal(job.usage.director.model, MODELS.director);
// four Director turns: 52,000 tokens in, 13,200 out, at the Director's price
const directorPrice = PRICES[MODELS.director];
assert.ok(Math.abs(job.usage.director.cost - (52000 * directorPrice.input + 13200 * directorPrice.output) / 1e6) < 1e-9, 'the Director is priced with its own row');
assert.ok(Math.abs(job.cost - job.usage.director.cost - job.usage.builders.cost) < 1e-9, 'the job total is the sum of the roles');
const installed = installGame(job, meta, root);
assert.equal(installed.slug, 'pitch-title');
const dest = path.join(root, 'public', 'games', 'pitch-title');
for (const f of [...FILES, 'config.js', 'index.html', 'game.json', 'label.webp']) assert.ok(fs.existsSync(path.join(dest, f)), `${f} installed`);
const json = JSON.parse(fs.readFileSync(path.join(dest, 'game.json'), 'utf8'));
assert.equal(json.shell, 'gold');
assert.equal(json.forge.mode, 'live');
assert.equal(json.labelStyle, 'art', 'the approved artwork becomes the cartridge label');
assert.equal(json.forge.pitch, 'Para one.\n\nPara two.');

// budget guard
const tight = new Job('test-budget', { ...spec, budgetUsd: 0.05 }, root);
directorTurn = 0;
brokeOnce = true;
await assert.rejects(runLive(tight, { env: {}, client: fake }), /Budget reached/);

console.log(`forge live pipeline OK  (cost metered: $${job.cost.toFixed(2)} for this scripted run)`);

// ---------- the preview step: pitch and artwork ----------
{
  const pitchClient = {
    beta: {
      messages: {
        stream: (params) => {
          assert.equal(params.model, MODELS.pitch);
          assert.match(params.messages[0].content, /snail/);
          const text = 'Sure!\n```json\n' + JSON.stringify({
            title: 'Snail Drift Extremely Long Name Here', tagline: 'Slow is the new fast.', long: 'You race a snail.\n\nIt gets faster.',
            features: ['Drift around corners', 'Laps get faster'], controls: 'Arrows.', genre: 'Racing', colors: ['#00ff88', 'nope'], art: 'A snail with a racing helmet.',
          }) + '\n```';
          return stream({ stop_reason: 'end_turn', usage: usage(1500, 1000), content: [{ type: 'text', text }] });
        },
      },
    },
  };
  const made = await makePitch({ ...spec, idea: 'a snail racing game', title: '' }, { env: {}, client: pitchClient });
  assert.equal(made.simulated, false);
  assert.equal(made.pitch.title.length <= 26, true, 'title is clipped');
  assert.equal(made.pitch.colors.length, 2, 'a bad colour falls back to the theme palette');
  assert.ok(made.cost > 0.01 && made.cost < 0.05, `pitch costs a few cents (${made.cost})`);

  const demo = await makePitch({ ...spec, mode: 'demo', idea: 'Ghost collects candy.' }, { env: {} });
  assert.equal(demo.simulated, true);
  assert.ok(demo.pitch.long.includes('\n\n') && demo.pitch.features.length >= 3);

  // artwork: no key -> simulated; with a key -> the OpenAI call
  const draft = { id: 'dart', spec, pitch: made.pitch };
  const none = await makeArtwork(draft, { env: {} }, root);
  assert.equal(none.simulated, true);

  const realFetch = globalThis.fetch;
  let sent = null;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), init, body: JSON.parse(init.body) };
    return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: Buffer.from('PNGDATA').toString('base64') }], usage: { input_tokens: 400, output_tokens: 3000 } }) };
  };
  const art = await makeArtwork(draft, { env: { OPENAI_API_KEY: 'sk-test', OPENAI_IMAGE_OPTIONS: '{"quality":"low"}' } }, root);
  assert.equal(sent.url, 'https://api.openai.com/v1/images/generations');
  assert.equal(sent.init.headers.Authorization, 'Bearer sk-test');
  assert.equal(sent.body.model, 'gpt-image-2.5-flare');
  assert.equal(sent.body.quality, 'low', 'OPENAI_IMAGE_OPTIONS is merged into the request');
  assert.match(sent.body.prompt, /no text/i, 'the prompt forbids lettering, the title is printed by the shelf');
  assert.equal(fs.readFileSync(path.join(draftDir(root, 'dart'), 'raw.png'), 'utf8'), 'PNGDATA');
  assert.ok(Math.abs(art.cost - (400 * 5 + 3000 * 30) / 1e6) < 1e-9, 'cost comes from the reported token usage');

  globalThis.fetch = async () => ({ ok: false, status: 403, statusText: 'Forbidden', json: async () => ({ error: { message: 'Your organization must be verified.' } }) });
  await assert.rejects(makeArtwork(draft, { env: { OPENAI_API_KEY: 'sk-test' } }, root), /403.*must be verified/);
  globalThis.fetch = realFetch;
}

fs.rmSync(root, { recursive: true, force: true });
console.log('forge pitch and artwork OK');
