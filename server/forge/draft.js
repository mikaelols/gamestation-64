// The step between "Build cartridge" and the real build: a draft. It holds the cartridge pitch
// (title, extended description, features) and the label artwork, so the player can see what they
// are about to pay for before the Director starts.
//
//   pitch    Claude Sonnet 5.5 in live mode, a template in demo mode
//   artwork  the OpenAI image API when OPENAI_API_KEY is set, otherwise drawn in the browser
import fs from 'node:fs';
import path from 'node:path';
import { MODELS, ART, costOf } from './pricing.js';
import { createClient, ask, extractJson } from './claude.js';
import { PITCH_SYSTEM, pitchBrief } from './prompts.js';
import { themeFor, deriveTitle } from './theme.js';

const hex = (s) => typeof s === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());
const clip = (s, n) => String(s ?? '').trim().slice(0, n);

export const draftDir = (root, id) => path.join(root, '.forge', 'drafts', id);

export function normalizePitch(raw, spec, theme) {
  const features = (Array.isArray(raw.features) ? raw.features : []).map((f) => clip(f, 80)).filter(Boolean).slice(0, 6);
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).filter(hex).slice(0, 2);
  return {
    title: clip(spec.title || raw.title, 26) || deriveTitle(spec, theme),
    tagline: clip(raw.tagline, 80),
    long: clip(raw.long, 1100),
    features: features.length ? features : ['A small, tight arcade loop'],
    controls: clip(raw.controls, 100),
    genre: clip(raw.genre, 24) || theme.genre,
    colors: colors.length === 2 ? colors : theme.acc,
    art: clip(raw.art, 900),
  };
}

// ---------- pitch ----------

export async function makePitch(spec, ctx) {
  const theme = themeFor(spec);
  if (spec.mode !== 'live') return simulatePitch(spec, theme);

  const client = await createClient(ctx);
  let cost = 0;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const msg = await ask(client, {
      model: MODELS.pitch,
      max_tokens: 4000,
      system: PITCH_SYSTEM,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: pitchBrief(spec) }],
    });
    cost += costOf(MODELS.pitch, msg.usage);
    if (msg.stop_reason === 'refusal') throw new Error('The pitch writer declined this idea. Try describing it differently.');
    try {
      const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      return { pitch: normalizePitch(extractJson(text), spec, theme), cost, simulated: false, model: MODELS.pitch };
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`The pitch writer did not return a usable pitch (${lastError?.message}).`);
}

/** Demo mode: a plausible pitch from templates, and a plausible bill for it. */
function simulatePitch(spec, theme) {
  const sentence = (spec.idea.split(/[.!?\n]/)[0] || spec.idea).trim();
  const roundTime = { quick: 'a 45-second round', medium: 'a 90-second round', long: 'a run with no clock, only lives' }[spec.length] || 'a 90-second round';
  const hardness = { chill: 'a gentle pace that lets you learn the patterns', normal: 'a steady pace that bites back', hard: 'a fast pace that punishes every mistake', adaptive: 'a pace that adapts to how well you are doing' }[spec.difficulty] || 'a steady pace';
  const has = (k) => spec.boosters.includes(k);
  const title = deriveTitle(spec, theme);
  const own = (spec.ownExtras || []).map((x) => `${x[0].toUpperCase()}${x.slice(1)}`);
  const features = [
    `Combo multiplier up to ×8 for back-to-back ${theme.good}`,
    `${spec.difficulty[0].toUpperCase()}${spec.difficulty.slice(1)} difficulty: ${hardness}`,
    ...own.slice(0, 2),
    `${roundTime[0].toUpperCase()}${roundTime.slice(1)}`,
    has('powerups') ? `Shield ${theme.power} and magnet 🧲 power-ups` : null,
    has('highscore') ? 'Your best score is remembered' : null,
    has('juice') ? 'Particles, screen shake and floating score text' : null,
    has('sound') ? 'Synthesised sound effects, no downloads' : null,
    has('access') ? 'High-contrast outlines and reduced-motion support' : null,
  ].filter(Boolean).slice(0, 6);
  const pitch = {
    title,
    tagline: clip(sentence, 66) + (sentence.length > 66 ? '…' : ''),
    long: `${sentence}. You steer ${theme.glyph} around a single-screen arena, grabbing ${theme.good} for points while ${theme.bad} drift in from the edges and start to curve toward you.\n\nEvery eight pickups the level climbs and the hazards speed up. Expect ${roundTime}, ${hardness}, and a combo meter that rewards staying brave.`,
    features,
    controls: `Arrows or WASD to move${spec.devices.includes('touch') ? ', drag to steer' : ''}.`,
    genre: spec.genre && spec.genre !== 'Surprise me' ? spec.genre : theme.genre,
    colors: theme.acc,
    art: `${spec.style !== 'Surprise me' ? `${spec.style} style. ` : ''}${sentence}. Hero ${theme.glyph} in the centre, glowing ${theme.good} around it, ${theme.bad} closing in from the corners. Palette ${theme.bg[0]} to ${theme.acc[0]}.`,
  };
  const usage = { input_tokens: 1400, output_tokens: 900 };
  return { pitch, cost: costOf(MODELS.pitch, usage), simulated: true, model: MODELS.pitch, theme };
}

// ---------- artwork ----------

export function artPrompt(draft) {
  const { pitch, spec } = draft;
  return [
    `Wide landscape cover illustration for a retro 1990s video-game cartridge label. The game is "${pitch.title}": ${pitch.tagline}`,
    pitch.art,
    'Bold, vibrant, high-contrast painted box art with strong shapes and a clear focal point in the middle of the picture. Keep the lower fifth of the picture calmer so a title can be printed over it.',
    'Absolutely no text, no letters, no numbers, no logos, no watermark and no frame in the picture.',
  ].join('\n\n').slice(0, 3800);
}

/**
 * Ask OpenAI for the label picture. Returns { simulated: true } when there is no OPENAI_API_KEY
 * (the browser then draws a stand-in), otherwise saves raw.png into the draft folder.
 */
export async function makeArtwork(draft, ctx, root) {
  const key = ctx.env.OPENAI_API_KEY;
  if (!key) return { simulated: true, cost: ART.typical, theme: themeFor(draft.spec), prompt: artPrompt(draft), model: ART.model };

  const model = ctx.env.OPENAI_IMAGE_MODEL || ART.model;
  let extra = {};
  try {
    extra = ctx.env.OPENAI_IMAGE_OPTIONS ? JSON.parse(ctx.env.OPENAI_IMAGE_OPTIONS) : {};
  } catch {
    throw new Error('OPENAI_IMAGE_OPTIONS in .env.local is not valid JSON.');
  }
  const body = { model, prompt: artPrompt(draft), size: ctx.env.OPENAI_IMAGE_SIZE || ART.size, n: 1, ...extra };
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = json?.error?.message || res.statusText;
    throw new Error(`OpenAI image API (${model}) answered ${res.status}: ${why}`);
  }
  const item = json?.data?.[0];
  let bytes = null;
  if (item?.b64_json) bytes = Buffer.from(item.b64_json, 'base64');
  else if (item?.url) bytes = Buffer.from(await (await fetch(item.url)).arrayBuffer());
  if (!bytes?.length) throw new Error('OpenAI returned no image.');

  const dir = draftDir(root, draft.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'raw.png'), bytes);

  // OpenAI bills image models by token. Use the reported usage when there is one.
  const u = json.usage;
  const cost = u && (u.input_tokens || u.output_tokens) ? ((u.input_tokens || 0) * ART.textIn + (u.output_tokens || 0) * ART.imageOut) / 1e6 : ART.typical;
  return { simulated: false, cost, model, file: 'raw.png' };
}

/** The browser sends the finished label (cropped and compressed); keep it for the install step. */
export function storeLabel(root, id, dataUrl) {
  const m = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) throw Object.assign(new Error('Expected a base64 image.'), { status: 400 });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const dir = draftDir(root, id);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['label.webp', 'label.png', 'label.jpg']) fs.rmSync(path.join(dir, f), { force: true });
  const file = `label.${ext}`;
  fs.writeFileSync(path.join(dir, file), Buffer.from(m[2], 'base64'));
  return file;
}

