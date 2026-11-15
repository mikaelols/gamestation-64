// The Cartridge Forge: opened by the empty cartridge. Four steps, shown as a track in the header:
//
//   1 Describe  the player describes a game and picks the options              renderForm()
//   2 Preview   the cartridge pitch and label art, the quality and the price  renderPreview()
//   3 Build     the game director plans, a team of AI helpers makes the parts renderBuild()
//   4 Play      the new cartridge is on the shelf: insert it                  renderDone()
//
// The player screens speak plainly, for people who do not code: no file names, line counts,
// dollars or model names. Those are one click away, under "Behind the scenes". The wallet and the
// slot machine open from the coin chip in the header and use the same frame, without the track.
//
// The backend lives in server/forge/ (dev server only). Build progress arrives as Server-Sent Events.
import './forge.css';
import { CartViewer } from './forge-viewer.js';
import { renderSlots } from './forge-slots.js';
import { spriteUrl } from './pixel.js';
import { avatar, AVATARS } from './account.js';
import { SHELLS } from './cartridge.js';
import { drawFrontLabel, loadLabelImage, LABEL_PX } from './label.js';
import { drawStandIn, fitToLabel, toDataUrl, loadImage } from './forge-art.js';

const FORM_KEY = 'gs64:forge-form';
// The forge's headline face. Loaded from Google Fonts the first time the forge opens, without a
// referrer. docs/FORGE.md says how to self-host it instead.
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Bowlby+One+SC&display=swap';
const STEPS = ['Describe', 'Preview', 'Build', 'Play'];

// The five stages of a build, in the words the player sees.
const BUILD_PHASES = [
  { key: 'plan', label: 'Plan', now: 'planning the game', done: 'the game is planned' },
  { key: 'build', label: 'Build', now: 'making the parts', done: 'the parts are made' },
  { key: 'review', label: 'Check', now: 'looking for mistakes', done: 'checked and fixed' },
  { key: 'playtest', label: 'Test play', now: 'playing it for real', done: 'played for real' },
  { key: 'press', label: 'Press', now: 'printing your cartridge', done: 'printed' },
];
const PHASE_INDEX = { plan: 0, delegate: 1, build: 1, review: 2, playtest: 3, press: 4, done: 5 };
const PHASE_SPAN = [[0, 12], [12, 72], [72, 82], [82, 94], [94, 100]]; // each stage on the progress bar, in %

// What the game director is doing, by stage: the pill and one line.
const DIRECTOR = {
  plan: ['Planning', (t) => `Reading the pitch${t ? ` for ${t}` : ''} and working out how it plays: the rules, the look and the sounds.`],
  build: ['Watching', () => 'The plan is ready. The team is making the parts of your game, and I check each one as it comes in.'],
  review: ['Checking', () => 'All the parts are in. I am putting them together and looking for mistakes to fix.'],
  playtest: ['Test-playing', () => 'Now I play it for real, in a hidden window, to catch anything that breaks.'],
  press: ['Finishing', () => 'It works. Printing your cartridge and putting it on the shelf.'],
  done: ['Signed off', (t) => `${t || 'Your game'} is ready to play.`],
};
// The "What happened" list, by stage.
const HAPPENED = {
  plan: (t) => `The game director read your pitch${t ? ` for ${t}` : ''}`,
  build: () => 'The game is planned, and the team got to work',
  review: () => 'All the parts are in. Checking them for mistakes',
  playtest: () => 'Test-playing your game in a hidden window',
  press: () => 'It works. Printing your cartridge',
};
// The quality tiers in plain words: [on the card, in "What you get"].
const QUALITY = {
  sketch: ['A fast first try', 'A fast first version, test-played by bots'],
  standard: ['Test-played, one round of changes', 'Test-played by bots, then one round of changes from the game director'],
  polished: ['Bigger game, two rounds of changes', 'A bigger game, test-played, with two rounds of changes'],
};
// Label colours of the draft cartridge on the form, by look.
const LOOK_COLORS = {
  'Surprise me': ['#ff6b35', '#6a0572'],
  'Retro pixel': ['#19d38a', '#0a6cf1'],
  'Neon vector': ['#00c2ff', '#7a3cff'],
  'Cute cartoon': ['#ff3d7f', '#ffb238'],
  'Minimal flat': ['#3bceac', '#540d6e'],
  'Hand-drawn': ['#ffd23f', '#ee4266'],
};
// The parts of a game a helper can make, matched on the helper's role and file names. This order
// is the order on screen. A helper that makes two parts is shown as "Effects and sound".
const PARTS = [
  { name: 'Gameplay', re: /\bgame\b|engine|world|entit|logic|physic|enem|level|player/i, what: 'how your game plays', bit: 'the rules', icon: 'pad' },
  { name: 'Graphics', re: /render|graphic|draw|sprite|visual|\bart\b|scene/i, what: 'how everything looks', bit: 'the pictures', icon: 'star' },
  { name: 'Effects', re: /effect|\bfx|particle|juice|shake/i, what: 'sparkles, shakes and flashes', bit: 'the sparkles', icon: 'sparkle' },
  { name: 'Sound', re: /sound|audio|music|sfx|synth/i, what: 'beeps, music and jingles', bit: 'the sounds', icon: 'note' },
  { name: 'Controls', re: /input|control|boot|main|\bui\b|hud|menu|screen|touch|pad/i, what: '', bit: 'the controls', icon: 'keys' },
  { name: 'Settings', re: /config|setting|const|data|tuning/i, what: 'speeds, scores and settings', bit: 'the settings', icon: 'dial' },
];

const ICONS = {
  check: '<svg viewBox="0 0 16 16"><path d="M3.4 8.4l2.9 2.9 6.3-6.6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  dice: '<svg viewBox="0 0 20 20"><rect x="2.8" y="2.8" width="14.4" height="14.4" rx="3.6" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="7" cy="7" r="1.35"/><circle cx="13" cy="7" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="7" cy="13" r="1.35"/><circle cx="13" cy="13" r="1.35"/></g></svg>',
  grid: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.2"/></svg>',
  clock: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.6"/><path d="M10 5.8V10l2.8 1.9"/></svg>',
  cart: '<svg viewBox="0 0 24 20"><path d="M2.5 18.5h19V7.2C21.5 3.6 17.4 1.5 12 1.5S2.5 3.6 2.5 7.2Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><rect x="6.5" y="5.5" width="11" height="7" rx="1.5" fill="currentColor"/></svg>',
  flip: '<svg viewBox="0 0 16 16"><path d="M2.5 8a5.5 5.5 0 0 1 9.4-3.9M13.5 8a5.5 5.5 0 0 1-9.4 3.9M12 1.5v3h-3M4 14.5v-3h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 20 20"><path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7Z" fill="#ffc83d" stroke="#a86f00" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  pad: '<svg viewBox="0 0 16 16"><rect x="1.5" y="4.5" width="13" height="7.5" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 6.8v3M3.5 8.3h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="10.6" cy="7.5" r="0.9" fill="currentColor"/><circle cx="12" cy="9.3" r="0.9" fill="currentColor"/></svg>',
  sparkle: '<svg viewBox="0 0 16 16"><path d="M8 1.8l1.6 4.6 4.6 1.6-4.6 1.6L8 14.2l-1.6-4.6L1.8 8l4.6-1.6Z" fill="currentColor"/></svg>',
  note: '<svg viewBox="0 0 16 16"><path d="M6 12.2V3.6l7-1.6v8.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="4.4" cy="12.2" r="1.9" fill="currentColor"/><circle cx="11.4" cy="10.4" r="1.9" fill="currentColor"/></svg>',
  keys: '<svg viewBox="0 0 16 16"><rect x="1.5" y="4" width="13" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><g fill="currentColor"><circle cx="4.5" cy="6.7" r="0.75"/><circle cx="7" cy="6.7" r="0.75"/><circle cx="9.5" cy="6.7" r="0.75"/><circle cx="12" cy="6.7" r="0.75"/></g><path d="M5 9.6h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  dial: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="6" cy="4.5" r="1.4" fill="#241d4f"/><circle cx="10.5" cy="8" r="1.4" fill="#241d4f"/><circle cx="5" cy="11.5" r="1.4" fill="#241d4f"/></svg>',
  team: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="5.5" cy="5.3" r="2.2"/><circle cx="11.2" cy="5.8" r="1.8"/><path d="M1.8 13.6c.5-2.7 2-4 3.7-4s3.2 1.3 3.7 4"/><path d="M9.9 13.3c.4-2 1.3-3.1 2.6-3.1s2.1 1.1 2.4 3.1"/></svg>',
  clapper: '<svg viewBox="0 0 16 16"><rect x="2" y="6.6" width="12" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2 6.6L3 3h11l-1 3.6Z" fill="currentColor"/><path d="M6 3.2L5 6.4M9.5 3.2L8.5 6.4" fill="none" stroke="#fff" stroke-width="1.1"/></svg>',
  code: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4L2 8l3.5 4M10.5 4L14 8l-3.5 4"/></svg>',
  coin: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.6" fill="#ffc83d" stroke="#a86f00" stroke-width="2"/><circle cx="10" cy="10" r="4.6" fill="none" stroke="#a86f00" stroke-width="1.6"/></svg>',
};

const money = (n) => `$${(n || 0).toFixed(2)}`;
const coinText = (n) => `${n} coin${n === 1 ? '' : 's'}`;
const range = ([a, b]) => `${money(a)} – ${money(b)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const listText = (items) => (items.length < 2 ? items[0] || '' : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
/** 'claude-opus-5-5' -> 'Opus 5.5'. Read from the id, so a model change needs no edit here. */
const short = (model) => {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?=-|$)/.exec(model || '');
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : model || '';
};

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}

function lightness(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** One of the inline icons above, as an SVG element. */
function icon(name, cls = 'fs-ic') {
  const wrap = document.createElement('span');
  wrap.innerHTML = ICONS[name]; // our own constant markup
  const svg = wrap.firstChild;
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}
const coin = () => icon('coin', 'fs-coin');

// ---------- module state ----------

let ui = null; // { sfx, toast, view, games, onClose } from main.js
let host = null; // the #forge element
let panel = null;
let cfg = null;
let form = null;
let es = null;
let tick = 0;
let S = null; // the current run: view, phase, agents, notes, logs, usage ...
let refs = {};
let draft = null; // the pitch and artwork the player is previewing
let viewer = null; // the 3D cartridge on screen
let popover = null; // the open popover (games in a look, behind the scenes): { anchor, close }
let sideView = false; // the wallet or the slot machine is on screen, not one of the four steps

function defaultForm() {
  return {
    title: '',
    idea: '',
    genre: 'Surprise me',
    style: 'Surprise me',
    players: '1',
    difficulty: 'normal',
    length: 'medium',
    devices: ['keyboard'],
    boosters: [], // the suggested extras the player added
    ownExtras: [], // extras in the player's own words
    shell: 'auto',
    tier: 'standard',
    budgetUsd: null,
  };
}

function loadForm() {
  const base = defaultForm();
  try {
    const saved = JSON.parse(localStorage.getItem(FORM_KEY) || 'null');
    if (saved && typeof saved === 'object') Object.assign(base, saved);
  } catch {
    /* ignore */
  }
  if (!cfg.tiers[base.tier]) base.tier = 'standard';
  const known = new Set(cfg.boosters.map((b) => b.key));
  base.boosters = Array.isArray(base.boosters) ? base.boosters.filter((k) => known.has(k)) : [];
  base.ownExtras = Array.isArray(base.ownExtras) ? base.ownExtras.map(cleanExtra).filter((x) => x.length >= 2).slice(0, ownMax()) : [];
  base.devices = Array.isArray(base.devices) ? base.devices : [];
  if (!base.devices.includes('keyboard')) base.devices.unshift('keyboard');
  return base;
}

function saveForm() {
  try {
    localStorage.setItem(FORM_KEY, JSON.stringify(form));
  } catch {
    /* ignore */
  }
}

const ownMax = () => cfg?.ownExtras?.max || 5;
/** An extra in the player's own words, cleaned the same way the server cleans it. */
function cleanExtra(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, cfg?.ownExtras?.maxLength || 40)
    .trim();
}

// ---------- open / close ----------

function linkFont() {
  if (document.querySelector('link[data-forge-font]')) return;
  document.head.append(h('link', { rel: 'stylesheet', href: FONT_URL, referrerpolicy: 'no-referrer', 'data-forge-font': '' }));
}

export async function openForge(options) {
  ui = options;
  linkFont();
  document.documentElement.classList.add('forge-scale'); // 1rem follows the window while the forge is open
  if (!host) {
    host = h('div', { id: 'forge', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'forge-title' });
    document.body.append(host);
    host.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      if (!closePopover()) closeForge();
    });
  }
  host.hidden = false;
  document.body.classList.add('forge-open');

  try {
    const res = await fetch('/api/forge/config', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fresh = await res.json();
    const first = !cfg;
    cfg = fresh;
    if (first) form = loadForm();
  } catch {
    host.replaceChildren(
      shell(
        0,
        h(
          'main',
          { class: 'fs-main fs-errorview' },
          h('div', { class: 'fs-errcard' }, h('h3', { class: 'fs-bigtitle' }, 'The forge is not running'), h('p', {}, 'The Cartridge Forge needs the local dev server (npm run dev). It cannot run on the deployed site.')),
        ),
      ),
    );
    return;
  }

  const wantWallet = options?.view === 'wallet'; // the account chip on the shelf opens the wallet
  if (cfg.running && S?.id !== cfg.running) {
    beginRun(cfg.running); // a game is being made (maybe started in another tab): show it
    if (wantWallet) openWallet();
    return;
  }
  if (S?.view) {
    // reopening: show wherever the last run left off
    const again = { build: renderBuild, done: renderDone, preview: renderPreview };
    S.view === 'error' ? renderError(S.error) : (again[S.view] || renderForm)();
    if (wantWallet) openWallet();
    return;
  }
  renderForm();
  if (wantWallet) openWallet();
}

function closeForge() {
  if (!host) return;
  closePopover();
  viewer?.dispose();
  viewer = null;
  refs.inWallet = false;
  host.hidden = true;
  host.replaceChildren(); // the next open renders afresh, and pops in again
  document.body.classList.remove('forge-open');
  document.documentElement.classList.remove('forge-scale');
  ui?.onClose?.();
}

// ---------- popovers ----------

function openPopover(anchor, el, onClose) {
  closePopover();
  const onDown = (e) => {
    if (!el.contains(e.target) && !anchor.contains(e.target)) closePopover();
  };
  document.addEventListener('pointerdown', onDown, true);
  anchor.setAttribute('aria-expanded', 'true');
  popover = {
    anchor,
    close() {
      document.removeEventListener('pointerdown', onDown, true);
      const hadFocus = el.contains(document.activeElement);
      el.remove();
      anchor.setAttribute('aria-expanded', 'false');
      if (hadFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
      onClose?.();
    },
  };
}

/** Close the open popover. Returns true if there was one. */
function closePopover() {
  if (!popover) return false;
  const p = popover;
  popover = null;
  p.close();
  return true;
}

function popHead(title, closeLabel) {
  return h('div', { class: 'fs-pophead' }, h('b', {}, title), h('button', { type: 'button', class: 'fs-popx', 'aria-label': closeLabel, onclick: () => closePopover() }, icon('close')));
}

/**
 * "Behind the scenes": the developer details of a step (dollars, models, tokens, the log), in a
 * popover over the panel. `build` returns its content and is called again on every repaint.
 */
function devButton(build) {
  const btn = h('button', { type: 'button', class: 'fs-devbtn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, icon('code'), h('span', {}, 'Behind the scenes'));
  btn.addEventListener('click', () => {
    if (popover?.anchor === btn) return closePopover();
    const body = h('div', { class: 'fs-devbody' });
    const el = h('div', { class: 'fs-pop fs-dev', role: 'dialog', 'aria-label': 'Behind the scenes' }, popHead('Behind the scenes', 'Close behind the scenes'), body);
    const repaint = () => {
      const top = body.scrollTop;
      body.replaceChildren(...[build()].flat(Infinity).filter(Boolean));
      body.scrollTop = top;
    };
    repaint();
    panel.append(el);
    openPopover(btn, el, () => {
      if (refs.dev?.el === el) refs.dev = null;
    });
    refs.dev = { el, repaint };
    el.querySelector('.fs-popx').focus({ preventScroll: true });
  });
  return btn;
}
const repaintDev = () => refs.dev?.repaint();

function devLead() {
  return h(
    'p',
    { class: 'fs-devlead' },
    cfg.mode === 'live'
      ? `Live mode: ${short(cfg.models.director)} directs, ${short(cfg.models.engineer)} builds, ${short(cfg.models.pitch)} writes the pitch. Calls are billed to your API key.`
      : 'Demo mode: there is no ANTHROPIC_API_KEY, so every step is scripted and nothing is billed.',
  );
}

function devRow(label, sub, value, { sim = false, total = false } = {}) {
  return h(
    'div',
    { class: `fs-devrow${total ? ' total' : ''}` },
    h('span', {}, h('b', {}, label), sub ? h('small', {}, sub) : null),
    h('span', {}, value, sim ? h('em', { title: 'Simulated: nothing is billed' }, 'sim') : null),
  );
}

// ---------- paint scheduling: many events can land in one frame ----------

const queued = new Set();
let frameId = 0;
function schedule(fn) {
  queued.add(fn);
  if (frameId) return;
  frameId = requestAnimationFrame(() => {
    frameId = 0;
    const list = [...queued];
    queued.clear();
    for (const f of list) f();
  });
}

// ---------- the frame: header, step track, wallet chip ----------

const walletLabel = (w) => `${w.account?.name || 'Player 1'}, ${coinText(w.balance)}${w.held ? `, and ${w.held} on hold for a game` : ''}. Open the wallet`;

function walletChip(w) {
  return h(
    'button',
    { class: 'f-wallet', type: 'button', 'aria-label': walletLabel(w), title: 'Your wallet', onclick: openWallet },
    avatar(w.account?.avatar),
    h('span', { class: 'f-name' }, w.account?.name || 'Player 1'),
    h('i', { class: 'f-sep', 'aria-hidden': 'true' }),
    h('span', { class: 'f-bal' }, coin(), h('b', {}, String(w.balance))),
  );
}

const previewLine = (w) => (w.previewsLeft > 0 ? `${w.previewsLeft} free preview${w.previewsLeft === 1 ? '' : 's'} left this week` : 'No free previews left this week');

/** The small line under each step's name in the track. */
function trackSubs(step) {
  const tier = cfg.tiers[form.tier] || cfg.tiers.standard;
  const price = cfg.plan.tiers[form.tier];
  if (step === 1) {
    const preview = cfg.wallet.previewsLeft > 0 ? 'free preview' : `${coinText(cfg.plan.actions.extraPreview)} preview`;
    return ['your idea', preview, `from ${Math.min(...Object.values(cfg.plan.tiers))} coins`, 'on your shelf'];
  }
  if (step === 2) return ['your idea', 'pick the quality', `${price} coins · ${tier.minutes[0]}–${tier.minutes[1]} min`, 'on your shelf'];
  if (step === 3) return ['your idea', 'quality picked', S?.view === 'error' ? 'did not finish' : buildSub(), 'on your shelf'];
  return ['your idea', 'quality picked', S?.builtIn ? `built in ${S.builtIn}` : 'made', 'insert it'];
}

function track(step) {
  const subs = trackSubs(step);
  const ol = h('ol', { class: 'f-track' });
  STEPS.forEach((label, i) => {
    const n = i + 1;
    const state = n < step ? 'done' : n === step ? 'on' : 'todo';
    if (i) ol.append(h('li', { class: `f-trackline${n <= step ? ' lit' : ''}`, 'aria-hidden': 'true' }));
    const sub = h('small', {}, subs[i]);
    if (n === 3) refs.trackBuild = sub;
    ol.append(
      h(
        'li',
        { class: `f-trackstep ${state}`, 'aria-current': state === 'on' ? 'step' : false },
        h('span', { class: 'f-trackdot', 'aria-hidden': 'true' }, state === 'done' ? icon('check') : String(n)),
        h('span', { class: 'f-tracktext' }, h('b', {}, label), sub),
      ),
    );
  });
  return h('nav', { class: 'f-tracknav', 'aria-label': 'Steps' }, ol);
}

function shell(step, ...content) {
  const live = cfg?.mode === 'live';
  const building = S?.view === 'build' && step === 3;
  const head = h(
    'header',
    { class: 'f-head' },
    h(
      'div',
      { class: 'f-brand' },
      h(
        'span',
        { class: 'f-kicker' },
        'Gamestation 64 Labs',
        cfg ? h('b', { class: 'f-mode', 'data-mode': cfg.mode, title: live ? 'Live: real AI and real coins.' : 'Demo: a free, scripted run of the same steps. Nothing is billed.' }, live ? 'Live' : 'Demo') : null,
      ),
      h('h2', { id: 'forge-title' }, 'Cartridge Forge'),
    ),
    step && cfg ? track(step) : h('span'),
    h(
      'div',
      { class: 'f-headright' },
      cfg?.wallet ? walletChip(cfg.wallet) : null,
      h('button', { class: 'f-x', type: 'button', 'aria-label': building ? 'Close the forge. Your game keeps being made' : 'Close the forge', onclick: closeForge }, icon('close')),
    ),
  );
  panel = h('section', { class: 'f-panel' }, head, ...content);
  return h('div', { class: 'f-wrap' }, h('div', { class: 'f-backdrop', onclick: () => S?.view === 'form' && !sideView && closeForge() }), panel);
}

/** Show a step (1 to 4), or 0 for the wallet and the slot machine. */
function mountStep(step, ...content) {
  closePopover();
  viewer?.dispose();
  viewer = null;
  sideView = step === 0;
  const again = !!host.querySelector('.f-panel'); // moving on inside the forge: no pop-in, the content fades in
  const wrap = shell(step, ...content);
  if (again) wrap.classList.add('f-again');
  host.replaceChildren(wrap);
}

/** The wallet and the slot machine (forge-slots.js) show their content with this. */
function mount(...content) {
  refs = {};
  mountStep(0, ...content);
}

function cta({ main, sub, onclick, cls = '' }) {
  return h('button', { type: 'button', class: `fs-cta ${cls}`.trim(), onclick }, icon('cart', 'fs-ctaicon'), h('span', { class: 'fs-ctatext' }, h('b', {}, main), h('small', {}, sub)));
}

function setCta(btn, main, sub) {
  const text = btn.querySelector('.fs-ctatext');
  text.firstChild.replaceChildren(...[main].flat());
  text.lastChild.textContent = sub;
}

// ---------- the cartridge, drawn flat ----------

function shellLook(key) {
  const own = Object.hasOwn(SHELLS, key) ? SHELLS[key] : null;
  let c = own?.color || (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(key || '') ? key : SHELLS.grey.color);
  if (c.length === 4) c = `#${[...c.slice(1)].map((x) => x + x).join('')}`;
  return { color: c, clear: !!own?.clear, edge: mix(c, '#000000', 0.45), rim: mix(c, '#000000', 0.22), light: lightness(c) > 0.55 };
}

const shellName = (key) => (key === 'auto' ? 'Picked for you' : cap(String(key).replace(/-/g, ' ')));

const SHELL_SVG = (l) =>
  `<svg class="fs-cartsvg" viewBox="0 0 232 150" aria-hidden="true" focusable="false">${l.clear ? '<rect x="22" y="34" width="188" height="108" rx="6" fill="#1f4a35"/>' : ''}<path d="M7 150H225Q232 150 232 143V130L226.5 125.5V110.5L232 106V34C232 4 187.92 0 116 0C44.08 0 0 4 0 34V106L5.5 110.5V125.5L0 130V143Q0 150 7 150Z" fill="${l.color}" fill-opacity="${l.clear ? 0.62 : 1}" stroke="${l.edge}" stroke-width="2.6" stroke-linejoin="round"/><path d="M0 34C0 4 44.08 0 116 0C187.92 0 232 4 232 34L232 42C232 13 188 7 116 7C44 7 0 13 0 42Z" fill="#fff" fill-opacity="0.16"/><path d="M0 139V143Q0 150 7 150H225Q232 150 232 143V139Z" fill="#000" fill-opacity="0.2"/><path d="M40 8H192Q215 8 215 31V104Q215 112 207 112H25Q17 112 17 104V31Q17 8 40 8Z" fill="${l.rim}"/><rect x="10" y="123.5" width="40" height="20" rx="10" fill="${l.rim}"/><rect x="182" y="123.5" width="40" height="20" rx="10" fill="${l.rim}"/></svg>`;

/** A flat cartridge: the shell, the moulded logo and `label` (a canvas or an element) on top. */
function cartArt(look, label) {
  const box = h('div', { class: 'fs-cart' });
  box.innerHTML = SHELL_SVG(look); // colours come from our own table or a checked hex value
  box.append(h('img', { class: `fs-cartlogo${look.light ? ' on-light' : ''}`, src: '/logo.webp', alt: '', draggable: 'false' }), h('div', { class: 'fs-cartlabel' }, label));
  return box;
}

function blankLabel() {
  return h(
    'div',
    { class: 'fs-blanklabel' },
    h('i', { class: 'fs-blankcut', 'aria-hidden': 'true' }),
    h('span', { class: 'fs-blankplus', 'aria-hidden': 'true' }, icon('plus')),
    h('b', {}, 'Your game here'),
  );
}

// ---------- step 1: describe ----------

/** A row of option buttons; the chosen one has an outline. */
function choice({ items, get, set, label, cls = '', two = false, onPick }) {
  const wrap = h('div', { class: `fs-opts ${cls}`.trim(), role: 'group', 'aria-label': label });
  const paint = () => {
    for (const b of wrap.children) b.setAttribute('aria-pressed', String(b.dataset.key === get()));
  };
  for (const it of items) {
    const key = typeof it === 'string' ? it : it.key;
    const text = typeof it === 'string' ? it : it.label;
    wrap.append(
      h(
        'button',
        {
          type: 'button',
          class: `fs-opt${two ? ' two' : ''}`,
          'data-key': key,
          onclick: () => {
            set(key);
            paint();
            saveForm();
            ui?.sfx?.tick?.();
            onPick?.();
          },
        },
        two ? [h('b', {}, text), h('small', {}, it.hint)] : text,
      ),
    );
  }
  paint();
  return wrap;
}

function renderForm() {
  closePopover();
  refs = {};
  S = { view: 'form' };
  const o = cfg.options;

  // ----- 1 The idea -----
  const title = h('input', { id: 'fs-title', class: 'fs-field', type: 'text', maxlength: '26', autocomplete: 'off', spellcheck: 'false', placeholder: 'Leave empty and we will name it for you' });
  title.value = form.title;
  const idea = h('textarea', { id: 'fs-idea', class: 'fs-field fs-idea', maxlength: '1500', placeholder: 'A snail racing game where you drift around tight corners and every lap makes you faster…' });
  idea.value = form.idea;
  const count = h('span', { class: 'fs-count' });

  // the draft cartridge: a blank label until there is a title or an idea, then the shelf's own label
  const cardCanvas = h('canvas', { width: String(LABEL_PX.w), height: String(LABEL_PX.h) });
  const cardBlank = blankLabel();
  const cardSlot = h('div', { class: 'fs-cardart' });
  const cardTitle = h('b', { class: 'fs-cardtitle' });
  const cardLine1 = h('span', { class: 'fs-cardline' });
  const cardLine2 = h('span', { class: 'fs-cardline dim' });
  const cardNote = h('small', { class: 'fs-cardnote' });
  let shown = { shell: '', label: null };
  let labelFrame = 0;
  const dot = () => h('i', { 'aria-hidden': 'true' });
  const paintCard = () => {
    const t = form.title.trim();
    const blank = !t && !form.idea.trim();
    const key = form.shell === 'auto' ? 'grey' : form.shell;
    const label = blank ? cardBlank : cardCanvas;
    if (shown.shell !== key || shown.label !== label) {
      shown = { shell: key, label };
      cardSlot.replaceChildren(cartArt(shellLook(key), label));
    }
    if (!blank) {
      cancelAnimationFrame(labelFrame);
      labelFrame = requestAnimationFrame(() =>
        drawFrontLabel(cardCanvas, {
          slug: 'forge-draft',
          title: t || 'Untitled',
          genre: form.genre === 'Surprise me' ? '' : form.genre,
          players: form.players === '2' ? '1-2' : '1',
          colors: LOOK_COLORS[form.style] || LOOK_COLORS['Surprise me'],
          labelStyle: 'auto',
          status: 'playable',
          badge: '',
        }),
      );
    }
    cardTitle.textContent = t || (blank ? 'Your game here' : 'Untitled');
    cardLine1.replaceChildren(h('span', {}, form.genre === 'Surprise me' ? 'Any genre' : form.genre), dot(), h('span', {}, form.players === '2' ? '2 players' : '1 player'));
    cardLine2.replaceChildren(h('span', {}, form.shell === 'auto' ? 'Colour picked for you' : `${shellName(form.shell)} shell`), dot(), h('span', {}, form.style === 'Surprise me' ? 'Any look' : form.style));
    cardNote.textContent = blank ? 'Fill in the form and your cartridge takes shape here.' : 'Draft label. The artwork is painted in the preview.';
  };

  const syncIdea = () => {
    count.textContent = `${idea.value.length} / 1500`;
    paintCta();
  };
  title.addEventListener('input', () => {
    form.title = title.value;
    saveForm();
    paintCard();
    paintCta();
  });
  idea.addEventListener('input', () => {
    form.idea = idea.value;
    saveForm();
    syncIdea();
    paintCard();
  });

  let rolled = Math.floor(Math.random() * o.examples.length);
  const roll = h(
    'button',
    {
      type: 'button',
      class: 'fs-mini',
      onclick: () => {
        rolled = (rolled + 1 + Math.floor(Math.random() * Math.max(1, o.examples.length - 1))) % o.examples.length; // never the same one twice
        idea.value = o.examples[rolled];
        form.idea = idea.value;
        saveForm();
        syncIdea();
        paintCard();
        idea.focus();
        ui?.sfx?.tick?.();
      },
    },
    icon('dice'),
    h('span', {}, 'Roll an idea'),
  );

  const lookHint = h('button', { type: 'button', class: 'fs-hintlink', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, icon('grid'), h('span', {}));
  const paintLookHint = () => {
    lookHint.lastChild.textContent = form.style === 'Surprise me' ? 'See games made in every look' : `See games made in the ${form.style} look`;
  };
  const lookBox = h(
    'div',
    { class: 'fs-lookbox' },
    h('div', { class: 'fs-label mid' }, 'Look'),
    choice({
      items: o.styles,
      get: () => form.style,
      set: (v) => (form.style = v),
      label: 'Look',
      cls: 'cols3',
      onPick: () => {
        closePopover();
        paintLookHint();
        paintCard();
      },
    }),
    lookHint,
  );
  lookHint.addEventListener('click', () => toggleExamples(lookHint, lookBox));
  paintLookHint();

  const left = h(
    'section',
    { class: 'fs-col', 'aria-label': 'The idea' },
    h('h3', { class: 'fs-h' }, h('i', {}, '1'), 'The idea'),
    h('label', { class: 'fs-label', for: 'fs-title' }, 'Title', h('em', {}, 'optional')),
    title,
    h('label', { class: 'fs-label tight', for: 'fs-idea' }, 'Describe your game', h('em', {}, 'the more you say, the closer it gets')),
    idea,
    h('div', { class: 'fs-under' }, roll, count),
    h('div', { class: 'fs-label loose' }, 'Genre'),
    choice({ items: o.genres, get: () => form.genre, set: (v) => (form.genre = v), label: 'Genre', cls: 'cols4', onPick: paintCard }),
    lookBox,
    h('div', { class: 'fs-card' }, cardSlot, h('div', { class: 'fs-cardinfo' }, h('small', { class: 'fs-kick' }, 'Your cartridge'), cardTitle, cardLine1, cardLine2, cardNote)),
  );

  // ----- 2 Make it better -----
  const extrasCount = h('small', { class: 'fs-count' });
  const added = h('div', { class: 'fs-chips', role: 'group', 'aria-label': 'Extras you added' });
  const suggestLabel = h('div', { class: 'fs-sublabel' }, 'Suggestions');
  const suggested = h('div', { class: 'fs-chips', role: 'group', 'aria-label': 'Suggested extras' });
  const own = h('input', { class: 'fs-field fs-ownin', type: 'text', maxlength: String(cfg.ownExtras?.maxLength || 40), autocomplete: 'off', 'aria-label': 'Add your own extra' });
  const addOwnBtn = h('button', { type: 'button', class: 'fs-btn', onclick: () => addOwn() }, icon('plus'), h('span', {}, 'Add'));
  own.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      addOwn();
    }
  });

  const paintExtras = () => {
    const mine = cfg.boosters.filter((b) => form.boosters.includes(b.key));
    const chips = [
      ...mine.map((b) =>
        h('button', { type: 'button', class: 'fs-xchip', title: b.hint, 'aria-label': `Remove ${b.label}`, onclick: () => changed(() => (form.boosters = form.boosters.filter((k) => k !== b.key))) }, h('span', {}, b.label), icon('x')),
      ),
      ...form.ownExtras.map((x, i) =>
        h('button', { type: 'button', class: 'fs-xchip', title: x, 'aria-label': `Remove ${x}`, onclick: () => changed(() => (form.ownExtras = form.ownExtras.filter((_, j) => j !== i))) }, h('span', {}, x), icon('x')),
      ),
    ];
    added.replaceChildren(...(chips.length ? chips : [h('p', { class: 'fs-noextras' }, 'Nothing added yet. Tap a suggestion or write your own.')]));
    const rest = cfg.boosters.filter((b) => !form.boosters.includes(b.key));
    suggested.replaceChildren(
      ...rest.map((b) =>
        h('button', { type: 'button', class: 'fs-schip', title: b.hint, 'aria-label': `Add ${b.label}: ${b.hint}`, onclick: () => changed(() => (form.boosters = [...form.boosters, b.key])) }, icon('plus'), h('span', {}, b.label)),
      ),
    );
    suggestLabel.hidden = !rest.length;
    suggested.hidden = !rest.length;
    extrasCount.textContent = `${chips.length} added`;
    const full = form.ownExtras.length >= ownMax();
    own.disabled = full;
    addOwnBtn.disabled = full;
    own.placeholder = full ? `${ownMax()} of your own is the most there is room for` : 'Add your own, like a day and night cycle';
  };
  // After adding or removing a chip, keep the keyboard focus near where it was.
  const changed = (apply) => {
    const active = document.activeElement;
    const list = added.contains(active) ? added : suggested.contains(active) ? suggested : null;
    const at = list ? [...list.children].indexOf(active) : -1;
    apply();
    saveForm();
    paintExtras();
    ui?.sfx?.tick?.();
    if (list) {
      const next = list.children[Math.min(at, list.children.length - 1)];
      (next?.tagName === 'BUTTON' ? next : own.disabled ? addOwnBtn : own).focus({ preventScroll: true });
    }
  };
  const addOwn = () => {
    const text = cleanExtra(own.value);
    own.value = '';
    if (text.length >= 2) {
      const lower = text.toLowerCase();
      const same = cfg.boosters.find((b) => b.label.toLowerCase() === lower); // typing a suggestion adds the suggestion
      if (same) {
        if (!form.boosters.includes(same.key)) form.boosters = [...form.boosters, same.key];
      } else if (!form.ownExtras.some((x) => x.toLowerCase() === lower) && form.ownExtras.length < ownMax()) {
        form.ownExtras = [...form.ownExtras, text];
      }
      saveForm();
      paintExtras();
      ui?.sfx?.tick?.();
    }
    if (!own.disabled) own.focus({ preventScroll: true });
  };

  const row = (label, sub, control, cls = '') => h('div', { class: `fs-row ${cls}`.trim() }, h('div', { class: 'fs-rowlabel' }, h('b', {}, label), sub), control);

  const devices = h('div', { class: 'fs-checks', role: 'group', 'aria-label': 'Controls' });
  const paintDevices = () => {
    for (const b of devices.children) b.setAttribute('aria-pressed', String(form.devices.includes(b.dataset.key)));
  };
  for (const d of o.devices) {
    devices.append(
      h(
        'button',
        {
          type: 'button',
          class: 'fs-check',
          'data-key': d.key,
          'aria-disabled': d.locked ? 'true' : false,
          title: d.locked ? 'Every game works with a keyboard' : false,
          onclick: () => {
            if (d.locked) return;
            const on = new Set(form.devices);
            on.has(d.key) ? on.delete(d.key) : on.add(d.key);
            form.devices = o.devices.map((x) => x.key).filter((k) => on.has(k));
            paintDevices();
            saveForm();
            ui?.sfx?.tick?.();
          },
        },
        h('span', { class: 'fs-tickbox', 'aria-hidden': 'true' }, icon('check')),
        h('span', {}, d.label),
      ),
    );
  }
  paintDevices();

  const shellLabel = h('small', { class: 'fs-shellname' });
  const swatches = h('div', { class: 'fs-swatches', role: 'group', 'aria-label': 'Cartridge colour' });
  const paintSwatches = () => {
    for (const s of swatches.children) s.setAttribute('aria-pressed', String(s.dataset.key === form.shell));
    shellLabel.textContent = shellName(form.shell);
  };
  for (const s of o.shells) {
    const c = s.color;
    swatches.append(
      h(
        'button',
        {
          type: 'button',
          class: `fs-swatch${c ? '' : ' auto'}`,
          'data-key': s.key,
          'aria-label': c ? `${shellName(s.key)} shell` : 'Pick a colour for me',
          title: shellName(s.key),
          style: c ? `--c:${c};--e:${mix(c, '#000000', 0.35)};--g:${s.clear ? mix(c, '#ffffff', 0.45) : c}` : false,
          onclick: () => {
            form.shell = s.key;
            paintSwatches();
            paintCard();
            saveForm();
            ui?.sfx?.tick?.();
          },
        },
        c ? '' : 'Auto',
      ),
    );
  }
  paintSwatches();

  const right = h(
    'section',
    { class: 'fs-col', 'aria-label': 'Make it better' },
    h('h3', { class: 'fs-h' }, h('i', {}, '2'), 'Make it better'),
    h(
      'div',
      { class: 'fs-extras' },
      h('div', { class: 'fs-labelrow' }, h('span', { class: 'fs-label' }, 'Extras'), extrasCount),
      added,
      suggestLabel,
      suggested,
      h('div', { class: 'fs-ownrow' }, own, addOwnBtn),
    ),
    h(
      'div',
      { class: 'fs-rows' },
      row('Players', null, choice({ items: o.players, get: () => form.players, set: (v) => (form.players = v), label: 'Players', cls: 'cols2', onPick: paintCard })),
      row('Difficulty', null, choice({ items: o.difficulties, get: () => form.difficulty, set: (v) => (form.difficulty = v), label: 'Difficulty', cls: 'cols4' })),
      row('Round length', h('small', {}, 'how long one game lasts'), choice({ items: o.lengths, get: () => form.length, set: (v) => (form.length = v), label: 'Round length', cls: 'cols3', two: true })),
      row('Controls', null, devices),
      row('Colour', shellLabel, swatches, 'top'),
    ),
  );

  // ----- footer: the price range, then the button to the free preview -----
  const prices = Object.values(cfg.plan.tiers);
  const mins = Object.values(cfg.tiers).map((t) => t.minutes);
  const cheapest = Math.min(...prices);
  const priceFig = h(
    'div',
    { class: 'fs-pricefig' },
    h('b', { class: 'fs-gold' }, coin(), `${cheapest}-${Math.max(...prices)}`, h('small', {}, 'coins')),
    h('span', {}, icon('clock'), `${Math.min(...mins.map((m) => m[0]))}-${Math.max(...mins.map((m) => m[1]))} min to build`),
  );
  const priceText = h('div', { class: 'fs-pricetext' });
  const previews = h('small', { class: 'fs-pixelnote' });
  const paintFoot = () => {
    const have = cfg.wallet.balance;
    priceText.replaceChildren(
      h('b', {}, 'You pick the quality in the preview'),
      have < cheapest
        ? h('span', { class: 'fs-short' }, h('span', {}, `You have ${coinText(have)}, ${cheapest - have} short of the cheapest build.`), h('button', { type: 'button', class: 'fs-goldbtn', onclick: openWallet }, 'Get coins'))
        : h('small', {}, 'The price and the build time are shown side by side there. Nothing is charged before you press Build.'),
    );
    previews.textContent = previewLine(cfg.wallet);
  };
  refs.build = cta({ main: 'Build cartridge', sub: '', onclick: createDraft });
  const paintCta = () => {
    const ok = form.idea.trim().length >= 8;
    const same = draft && draft.key === specKey();
    refs.build.disabled = !ok;
    setCta(
      refs.build,
      'Build cartridge',
      !ok ? 'describe your game first' : same ? 'back to your preview' : cfg.wallet.previewsLeft > 0 ? 'free preview first' : `preview first: ${coinText(cfg.plan.actions.extraPreview)}`,
    );
  };
  refs.paintCta = paintCta;
  refs.onWallet = () => {
    paintFoot();
    paintCta();
  };
  const foot = h(
    'footer',
    { class: 'fs-foot fs-formfoot' },
    h('div', { class: 'fs-footprice' }, priceFig, h('i', { class: 'fs-vr', 'aria-hidden': 'true' }), priceText),
    h('div', { class: 'fs-ctabox' }, refs.build, previews),
  );

  mountStep(1, h('main', { class: 'fs-main fs-form' }, left, right), foot);
  paintCard();
  paintExtras();
  paintFoot();
  syncIdea();
  if (matchMedia('(min-width: 861px)').matches) setTimeout(() => idea.focus({ preventScroll: true }), 50);
}

/** "See games made in this look": the shelf's games with the look the player picked. */
function toggleExamples(btn, box) {
  if (popover?.anchor === btn) return closePopover();
  const any = form.style === 'Surprise me';
  const shelf = (ui?.games || []).filter((g) => g.status === 'playable');
  const list = (any ? shelf : shelf.filter((g) => g.style === form.style)).slice(-3); // the newest
  const title = any ? 'Games in every look' : `Games made in ${form.style}`;
  const el = h(
    'div',
    { class: 'fs-pop fs-examples', role: 'dialog', 'aria-label': title },
    popHead(title, 'Close the examples'),
    list.length ? h('div', { class: 'fs-exgrid' }, list.map((g) => exampleCard(g))) : null,
    h(
      'p',
      { class: list.length ? 'fs-popnote' : 'fs-exnone' },
      list.length ? 'From your shelf. Pick one to go to it.' : any ? 'There are no games on the shelf yet.' : `No games made in the ${form.style} look yet. Build one and it shows up here.`,
    ),
  );
  box.append(el);
  openPopover(btn, el);
  el.querySelector('.fs-popx').focus({ preventScroll: true });
}

function exampleCard(g) {
  const canvas = h('canvas', { width: String(LABEL_PX.w), height: String(LABEL_PX.h) });
  const paint = (img) => {
    try {
      drawFrontLabel(canvas, g, img);
    } catch (err) {
      console.warn('forge: example label', err);
    }
  };
  if (g.label) loadLabelImage(g.label).then(paint);
  else paint(null);
  return h(
    'button',
    {
      type: 'button',
      class: 'fs-excard',
      'aria-label': `${g.title}${g.genre ? `, ${g.genre}` : ''}. Go to it on the shelf`,
      onclick: () => {
        closeForge();
        location.hash = `#/${encodeURIComponent(g.slug)}`; // the shelf turns to it
      },
    },
    cartArt(shellLook(g.shell), canvas),
    h('b', {}, g.title),
    h('small', {}, g.genre || 'Game'),
  );
}

// ---------- step 2: preview ----------

/** The fields that decide what the pitch says: if none changed, the old draft is reused for free. */
function specKey() {
  const { title, idea, genre, style, players, difficulty, length, devices, boosters, ownExtras } = form;
  return JSON.stringify([title, idea.trim(), genre, style, players, difficulty, length, [...devices].sort(), [...boosters].sort(), [...(ownExtras || [])].sort()]);
}

async function refreshCredits() {
  try {
    const res = await fetch('/api/forge/config', { cache: 'no-store' });
    if (res.ok) cfg.credits = (await res.json()).credits;
  } catch {
    /* keep the old numbers */
  }
}

async function createDraft() {
  const btn = refs.build;
  if (draft && draft.key === specKey()) {
    renderPreview();
    return;
  }
  btn.disabled = true;
  setCta(btn, 'Writing the pitch…', 'one moment');
  try {
    const res = await fetch('/api/forge/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.status === 402) {
      refs.paintCta?.();
      ui?.toast?.(data.error || 'Not enough coins.');
      openWallet();
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (data.wallet) setWallet(data.wallet);
    draft = {
      id: data.id,
      key: specKey(),
      pitch: data.pitch,
      theme: data.theme,
      simulated: data.simulated,
      cost: { pitch: data.cost.pitch, art: 0 },
      coins: { preview: data.preview?.charged || 0, art: 0 },
      art: { state: 'working', url: '', source: '', model: '', error: '', free: false },
    };
    ui?.sfx?.insert?.();
    if (sideView || host.hidden) S = { view: 'preview' }; // the player went to the wallet meanwhile: Back lands here
    else renderPreview();
    generateArt();
  } catch (err) {
    refs.paintCta?.();
    ui?.toast?.(String(err.message || err));
  }
}

/** Ask the server for the label picture (OpenAI when it has a key, otherwise draw a stand-in here). */
async function generateArt({ standIn = false } = {}) {
  const mine = draft;
  const prev = mine.art;
  mine.art = { ...mine.art, state: 'working', error: '' };
  paintArt();
  paintPrice();
  try {
    let canvas;
    let source;
    let free = false;
    if (standIn) {
      canvas = drawStandIn(mine.theme || {}, mine.pitch.colors, mine.id.length * 977);
      source = 'simulated';
    } else {
      const res = await fetch(`/api/forge/drafts/${mine.id}/artwork`, { method: 'POST' });
      const data = await res.json();
      if (res.status === 402) {
        // not enough coins for a reprint: keep the picture there is
        mine.art = { ...prev, state: prev.url ? 'ready' : 'failed', error: prev.error || data.error };
        ui?.toast?.(data.error || 'Not enough coins.');
        paintArt();
        paintPrice();
        return;
      }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.wallet) setWallet(data.wallet);
      mine.coins.art += data.charged || 0;
      mine.cost.art += data.cost;
      mine.art.model = data.model;
      free = !!data.standIn;
      if (data.simulated) {
        await sleep(1800); // the printing takes a moment
        canvas = drawStandIn(data.theme || mine.theme || {}, mine.pitch.colors, mine.id.length * 977 + Math.round(mine.cost.art * 1000) + mine.coins.art * 31);
        source = 'simulated';
      } else {
        canvas = fitToLabel(await loadImage(data.url));
        source = 'openai';
      }
    }
    const dataUrl = toDataUrl(canvas);
    const up = await fetch(`/api/forge/drafts/${mine.id}/label`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (!up.ok) throw new Error((await up.json().catch(() => ({}))).error || 'The label could not be saved.');
    if (draft !== mine) return;
    mine.art = { ...mine.art, state: 'ready', url: dataUrl, source, free };
    if (refs.viewerHost?.isConnected) {
      viewer?.setLabel(dataUrl);
      viewer?.pop();
    }
    ui?.sfx?.power?.();
  } catch (err) {
    if (draft !== mine) return;
    mine.art = { ...mine.art, state: 'failed', error: String(err.message || err) };
    await refreshWallet(); // a failed reprint is refunded by the server
  }
  await refreshCredits();
  if (draft === mine) {
    paintArt();
    paintPrice();
    schedule(repaintDev);
  }
}

function shellForPreview() {
  return form.shell && form.shell !== 'auto' ? form.shell : 'grey';
}

function renderPreview() {
  closePopover();
  refs = {};
  S = { view: 'preview' };
  const p = draft.pitch;
  const o = cfg.options;

  refs.viewerHost = h('div', { class: 'fs-viewer', role: 'img', 'aria-label': `Your cartridge, ${p.title}. Drag it to turn it.` });
  refs.flip = h(
    'button',
    {
      type: 'button',
      class: 'fs-btn',
      onclick: () => {
        const back = viewer?.flip();
        refs.flip.lastChild.textContent = back ? 'Show the front' : 'Read the back';
      },
    },
    icon('flip'),
    h('span', {}, 'Read the back'),
  );
  refs.reprint = h('button', { type: 'button', class: 'fs-btn quiet', onclick: () => generateArt() }, h('span', {}, 'Reprint art'), coin(), h('b', { class: 'fs-gold' }, String(cfg.plan.actions.reprintArt)));
  refs.artNote = h('p', { class: 'fs-artnote', 'aria-live': 'polite' });
  const left = h('section', { class: 'fs-pv-left', 'aria-label': 'Your cartridge' }, refs.viewerHost, h('div', { class: 'fs-btns' }, refs.flip, refs.reprint), refs.artNote);

  const difficulty = o.difficulties.find((d) => d.key === form.difficulty)?.label;
  const rounds = o.lengths.find((l) => l.key === form.length)?.hint;
  const tags = [form.genre !== 'Surprise me' ? form.genre : p.genre, form.players === '2' ? '2 players' : '1 player', difficulty, rounds, form.style !== 'Surprise me' ? form.style : null].filter(Boolean);

  refs.tiers = h('div', { class: 'fs-tiers', role: 'group', 'aria-label': 'Quality' });
  for (const [key, t] of Object.entries(cfg.tiers)) {
    refs.tiers.append(
      h(
        'button',
        {
          type: 'button',
          class: 'fs-tier',
          'data-key': key,
          onclick: () => {
            form.tier = key;
            saveForm();
            paintPrice();
            ui?.sfx?.tick?.();
          },
        },
        h('span', { class: 'fs-tick', 'aria-hidden': 'true' }, icon('check')),
        h('b', {}, t.label),
        h('span', { class: 'fs-tierfacts' }, h('span', { class: 'fs-gold' }, coin(), String(cfg.plan.tiers[key])), h('span', {}, icon('clock'), `${t.minutes[0]}-${t.minutes[1]} min`)),
        h('small', {}, (QUALITY[key] || [t.blurb])[0]),
      ),
    );
  }
  refs.after = h('span', { class: 'fs-after' });
  refs.goBuild = cta({ main: 'Build', sub: '', onclick: () => (cfg.wallet.balance < cfg.plan.tiers[form.tier] ? openWallet() : startBuild()) });
  refs.features = h('ul', { class: 'fs-features' });
  // The pitch shows three lines, so the price box and "What you get" always fit on screen. The whole
  // text is one click away, and on the back of the cartridge.
  const paras = p.long.split(/\n+/).filter(Boolean);
  refs.pitch = h('div', { class: 'fs-pitch clamped' }, h('p', {}, paras.join(' ')));
  refs.more = h(
    'button',
    {
      type: 'button',
      class: 'fs-textbtn fs-more',
      'aria-expanded': 'false',
      onclick: () => {
        const open = !refs.pitch.classList.toggle('clamped');
        refs.pitch.replaceChildren(...(open ? paras.map((t) => h('p', {}, t)) : [h('p', {}, paras.join(' '))]));
        refs.more.textContent = open ? 'Show less' : 'Read it all';
        refs.more.setAttribute('aria-expanded', String(open));
      },
    },
    'Read it all',
  );

  const right = h(
    'section',
    { class: 'fs-pv-right', 'aria-label': 'The price and the pitch' },
    h(
      'div',
      { class: 'fs-pv-inner' },
      h('h3', { class: `fs-bigtitle${p.title.length > 16 ? ' long' : ''}` }, p.title),
      p.tagline ? h('p', { class: 'fs-tagline' }, p.tagline) : null,
      h('div', { class: 'fs-tags' }, tags.map((t) => h('span', {}, t))),
      h(
        'div',
        { class: 'fs-pricebox' },
        h('div', { class: 'fs-pbhead' }, h('b', {}, 'Choose the quality'), h('small', {}, 'price and build time')),
        refs.tiers,
        h('div', { class: 'fs-pbfoot' }, h('div', { class: 'fs-pbtext' }, refs.after, h('small', {}, 'You only pay when your game is ready. If something goes wrong, your coins come back.')), refs.goBuild),
      ),
      refs.pitch,
      refs.more,
      h('div', { class: 'fs-label' }, 'What you get'),
      refs.features,
      p.controls ? h('div', { class: 'fs-controls' }, h('b', {}, 'Controls'), h('span', {}, p.controls)) : null,
    ),
  );

  const w = cfg.wallet;
  const note = draft.coins.preview
    ? `This preview cost ${coinText(draft.coins.preview)}. Nothing more is charged until you press Build.`
    : `Nothing is charged until you press Build. ${w.previewsLeft > 0 ? 'Change the idea and the preview is made again, free.' : `A new preview costs ${coinText(cfg.plan.actions.extraPreview)}.`}`;
  const foot = h(
    'footer',
    { class: 'fs-foot' },
    h('button', { type: 'button', class: 'fs-btn', onclick: () => renderForm() }, icon('back'), h('span', {}, 'Edit idea')),
    h('p', { class: 'fs-footnote' }, note),
    h('div', { class: 'fs-footright' }, h('small', { class: 'fs-pixelnote' }, `${w.previewsLeft} of ${w.previewsPerWeek} free previews left`), devButton(devPreview)),
  );

  mountStep(2, h('main', { class: 'fs-main fs-preview' }, left, right), foot);
  try {
    viewer = new CartViewer(
      refs.viewerHost,
      {
        slug: `preview-${draft.id}`,
        title: p.title,
        tagline: p.tagline,
        description: p.long.replace(/\s+/g, ' '),
        genre: p.genre,
        players: form.players === '2' ? '1-2' : '1',
        year: new Date().getFullYear(),
        controls: p.controls,
        shell: shellForPreview(),
        colors: p.colors,
        badge: 'New',
        status: 'playable',
        labelStyle: 'auto',
        label: '',
      },
      { fit: 1.62 },
    );
    if (draft.art.url) viewer.setLabel(draft.art.url);
  } catch (err) {
    console.warn('3D viewer unavailable', err);
    refs.viewerHost.append(h('img', { class: 'f-flat', alt: '', src: draft.art.url || '' }));
  }
  refs.onWallet = () => {
    paintArt();
    paintPrice();
  };
  paintArt();
  paintPrice();
  const shown = refs.pitch.firstChild; // the clamped paragraph
  refs.more.hidden = shown.scrollHeight <= shown.clientHeight + 2; // a short pitch needs no button
}

function paintArt() {
  if (!refs.artNote?.isConnected || !draft) return;
  const a = draft.art;
  const working = a.state === 'working';
  const reprint = cfg.plan.actions.reprintArt;
  const broke = cfg.wallet.balance < reprint;
  refs.reprint.disabled = working || broke;
  refs.reprint.title = broke ? `New label art costs ${coinText(reprint)}. You have ${cfg.wallet.balance}.` : `Paint new label art for ${coinText(reprint)}`;
  refs.reprint.firstChild.textContent = working ? 'Painting…' : a.free ? 'Paint with AI' : 'Reprint art';
  const note = refs.artNote;
  note.className = `fs-artnote ${a.state}`;
  note.replaceChildren();
  if (working) {
    note.append(h('i', { class: 'f-spin' }), 'Painting the label art…');
  } else if (a.state === 'ready') {
    note.append(
      a.free
        ? `A free stand-in picture. Label art painted by AI costs ${coinText(reprint)}.`
        : a.source === 'openai'
          ? 'The label art is painted by AI. The shelf prints the title on top, so it is always spelled right.'
          : 'A stand-in picture for now, because AI label art is switched off. The title is printed on top either way.',
    );
  } else {
    note.append(
      h('b', {}, 'The label art could not be made.'),
      h('button', { class: 'fs-textbtn', type: 'button', onclick: () => generateArt() }, 'Try again'),
      'or',
      h('button', { class: 'fs-textbtn', type: 'button', onclick: () => generateArt({ standIn: true }) }, 'use a stand-in picture'),
    );
  }
}

/** The price box: the chosen quality, the coins left after it, the Build button and the tier line. */
function paintPrice() {
  if (!refs.tiers?.isConnected || !draft) return;
  const w = cfg.wallet;
  const tier = cfg.tiers[form.tier];
  const price = cfg.plan.tiers[form.tier];
  const after = w.balance - price;
  for (const b of refs.tiers.children) b.setAttribute('aria-pressed', String(b.dataset.key === form.tier));
  refs.after.textContent = after >= 0 ? `${coinText(after)} left after this build` : `${coinText(-after)} more needed for this quality`;
  refs.after.classList.toggle('short', after < 0);

  const btn = refs.goBuild;
  const working = draft.art.state === 'working';
  btn.disabled = working;
  btn.classList.toggle('gold', !working && after < 0);
  if (working) setCta(btn, 'Printing label…', 'one moment');
  else if (after < 0) setCta(btn, 'Get coins', `${-after} more for this quality`);
  else setCta(btn, [draft.art.state === 'failed' ? 'Build without art' : 'Build for', coin(), String(price)], `${tier.minutes[0]}–${tier.minutes[1]} min to build`);

  refs.features.replaceChildren(...draft.pitch.features.slice(0, 4).map((f) => h('li', {}, f)), h('li', { class: 'tier' }, (QUALITY[form.tier] || ['', tier.blurb])[1]));
  if (refs.trackBuild) refs.trackBuild.textContent = `${price} coins · ${tier.minutes[0]}–${tier.minutes[1]} min`;
  schedule(repaintDev);
}

function devPreview() {
  const live = cfg.mode === 'live';
  const tier = cfg.tiers[form.tier];
  const spent = draft.cost.pitch + draft.cost.art;
  const typical = spent + (tier.usd[0] + tier.usd[1]) / 2;
  const credits = cfg.credits;
  const used = live ? credits.spent : credits.simulated;
  const left = Math.max(0, credits.total - used);
  const gamesLeft = Math.max(0, Math.floor(left / Math.max(0.01, typical)));
  const pct = (n) => `${Math.min(100, Math.max(0, (n / credits.total) * 100)).toFixed(1)}%`;
  const artReal = !!cfg.art.key;
  return [
    devLead(),
    h('div', { class: 'fs-devhead' }, 'What this game costs us', h('small', {}, live ? 'estimate, in dollars' : 'simulated, nothing is billed')),
    devRow('Pitch', short(cfg.models.pitch), money(draft.cost.pitch), { sim: draft.simulated }),
    devRow('Label art', artReal ? `${cfg.art.model} · billed by OpenAI` : 'stand-in, drawn in the browser', draft.art.state === 'working' ? '…' : money(draft.cost.art), { sim: !artReal }),
    devRow('Director', `${short(cfg.models.director)} plans and reviews`, range(tier.split.director), { sim: !live }),
    devRow('Engineer', `${short(cfg.models.engineer)} · builds on the kit, with tools`, range(tier.split.engineer), { sim: !live }),
    devRow('Total', `against ${coinText(cfg.plan.tiers[form.tier])} charged`, range([spent + tier.usd[0], spent + tier.usd[1]]), { total: true }),
    h('div', { class: 'fs-devhead' }, live ? `Claude credits · $${credits.total.toFixed(0)} a month` : `Demo credits · $${credits.total.toFixed(0)} a month`, h('small', {}, live ? 'tracked by the forge, OpenAI not included' : 'simulated')),
    h('div', { class: 'fs-devbar', role: 'img', 'aria-label': `${money(left)} of ${money(credits.total)} left` }, h('i', { class: 'used', style: `width:${pct(used)}` }), h('i', { class: 'this', style: `width:${pct(typical)}` })),
    h(
      'div',
      { class: 'fs-devnote' },
      h('span', {}, `${money(left)} left this month · about ${gamesLeft} more game${gamesLeft === 1 ? '' : 's'} this size`),
      live
        ? null
        : h('button', {
            class: 'fs-textbtn',
            type: 'button',
            onclick: async () => {
              const r = await fetch('/api/forge/ledger/reset', { method: 'POST' });
              if (r.ok) {
                cfg.credits = await r.json();
                repaintDev();
              }
            },
          }, 'reset'),
    ),
    !artReal ? h('p', { class: 'fs-devnote' }, 'Add OPENAI_API_KEY to .env.local for real label art.') : null,
    draft.art.state === 'failed' && draft.art.error ? h('p', { class: 'fs-deverr' }, `Label art error: ${draft.art.error}`) : null,
  ];
}

async function startBuild() {
  const btn = refs.goBuild;
  btn.disabled = true;
  try {
    const res = await fetch('/api/forge/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, draftId: draft?.id || '' }),
    });
    const data = await res.json();
    if (res.status === 409 && data.id) {
      beginRun(data.id); // a game is already being made: show that one
      return;
    }
    if (res.status === 402) {
      paintPrice();
      ui?.toast?.(data.error || 'Not enough coins.');
      openWallet();
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWallet();
    ui?.sfx?.insert?.();
    beginRun(data.id, { fromDraft: true });
  } catch (err) {
    if (btn.isConnected) paintPrice();
    ui?.toast?.(String(err.message || err));
  }
}

// ---------- step 3: build ----------

function freshRun(id) {
  return {
    id,
    view: 'build',
    phase: 'plan',
    phaseAt: Date.now(),
    agents: new Map(),
    notes: '',
    logs: [],
    usage: null,
    cost: 0,
    startedAt: Date.now(),
    result: null,
    error: '',
    happened: [],
    pct: 0,
    title: '',
    pitch: null,
    art: '',
    tier: form.tier,
    devices: [...form.devices],
    players: form.players,
    shell: 'grey',
    creditsBefore: cfg.credits,
  };
}

/** Show a build and follow its events. `fromDraft`: it was started from the preview on screen. */
function beginRun(id, { fromDraft = false } = {}) {
  S = freshRun(id);
  if (fromDraft && draft) {
    Object.assign(S, { title: draft.pitch.title, pitch: draft.pitch, art: draft.art.state === 'ready' ? draft.art.url : '', shell: shellForPreview() });
  }
  renderBuild();
  connect(id);
  if (!fromDraft) loadRunInfo(id);
}

/** A build that was already running when the forge opened: fetch its title, quality and label. */
async function loadRunInfo(id) {
  try {
    const res = await fetch(`/api/forge/jobs/${id}`, { cache: 'no-store' });
    if (!res.ok) return;
    const spec = (await res.json()).spec || {};
    if (S?.id !== id) return;
    if (cfg.tiers[spec.tier]) S.tier = spec.tier;
    if (Array.isArray(spec.devices)) S.devices = spec.devices;
    if (spec.players) S.players = spec.players;
    S.pitch = spec.pitch || null;
    S.title = spec.pitch?.title || spec.title || '';
    S.shell = spec.shell && spec.shell !== 'auto' ? spec.shell : 'grey';
    if (spec.draftId) {
      for (const f of ['label.webp', 'label.png', 'label.jpg']) {
        const url = `/__forge/draft/${spec.draftId}/${f}`;
        if (await loadLabelImage(url)) {
          S.art = url;
          break;
        }
      }
    }
    if (S?.id === id && S.view === 'build' && refs.buildRoot?.isConnected) renderBuild();
  } catch {
    /* the build view works without it */
  }
}

const helpersOf = () => [...S.agents.values()].filter((a) => a.id !== 'director');
const deviceText = () => listText((S?.devices?.length ? S.devices : form.devices).map((d) => (d === 'touch' ? 'touch' : d)));

/** Which part of the game a helper makes, in plain words. */
function partOf(a) {
  const text = `${a.role || ''} ${a.file || ''}`;
  let hits = PARTS.filter((p) => p.re.test(text));
  if (!hits.length) hits = [PARTS[0]];
  hits = hits.slice(0, 2);
  const name = hits.map((p, i) => (i ? p.name.toLowerCase() : p.name)).join(' and ');
  const what = hits.length > 1 ? hits.map((p) => p.bit).join(' and ') : hits[0].what || deviceText();
  return { name, what, icon: hits[0].icon, rank: PARTS.indexOf(hits[0]) };
}

function agentFill(a) {
  if (a.state === 'done' || a.state === 'failed') return 100;
  if (a.state !== 'working') return 0;
  return Math.min(94, 8 + Math.sqrt(Math.max(0, a.chars || 0)) * 1.1);
}

function progressPct() {
  const at = PHASE_INDEX[S.phase] ?? 0;
  if (at >= 5) return 100;
  const [a, b] = PHASE_SPAN[at];
  const helpers = helpersOf();
  const f = at === 1 && helpers.length ? helpers.reduce((s, x) => s + agentFill(x), 0) / (helpers.length * 100) : 1 - Math.exp(-(Date.now() - (S.phaseAt || S.startedAt)) / 45000);
  return Math.max(S.pct || 0, Math.round(a + (b - a) * Math.min(0.96, f)));
}

/** [low, high] minutes left, from the progress so far once there is some, else from the tier. */
function minutesLeft() {
  const tier = cfg.tiers[S.tier] || cfg.tiers.standard;
  const m = (Date.now() - S.startedAt) / 60000;
  if (S.pct >= 15) {
    const est = (m / (S.pct / 100)) * (1 - S.pct / 100);
    return [est * 0.7, est * 1.4];
  }
  return [Math.max(0, tier.minutes[0] - m), Math.max(0, tier.minutes[1] - m)];
}

function leftText() {
  if (S.phase === 'press') return 'under a minute';
  const [lo, hi] = minutesLeft();
  if (hi < 1.5) return 'about a minute';
  return lo < 1 ? `up to ${Math.ceil(hi)} min` : `${Math.floor(lo)}–${Math.ceil(hi)} min`;
}

const buildSub = () => (S?.phase === 'done' ? 'done' : `${S?.pct || 0}% · ${S ? leftText() : ''} left`);

function renderBuild() {
  closePopover();
  refs = {};
  const title = S.title || 'your game';
  refs.phases = h(
    'ol',
    { class: 'fs-phases', 'aria-label': 'How your game gets made' },
    BUILD_PHASES.map((p) => h('li', {}, h('span', { class: 'fs-pdot', 'aria-hidden': 'true' }), h('span', { class: 'fs-ptext' }, h('b', {}, p.label), h('small', {})))),
  );

  refs.viewerHost = h('div', { class: 'fs-viewer', role: 'img', 'aria-label': `Your cartridge, ${title}, being made` });
  refs.pctText = h('b', {}, '0%');
  refs.bar = h('i', {});
  refs.progress = h('div', { class: 'fs-progress', role: 'progressbar', 'aria-label': 'How far along your game is', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, refs.bar);
  refs.time = h('b', {}, '0:00');
  refs.left = h('b', {}, '…');
  refs.held = h('b', { class: 'fs-gold' }, coin(), h('span', {}, '0'));
  const stat = (label, value) => h('div', { class: 'fs-stat' }, h('small', {}, label), value);
  const left = h(
    'section',
    { class: 'fs-bd-left', 'aria-label': 'Your cartridge' },
    h('div', { class: 'fs-stage' }, refs.viewerHost, h('span', { class: 'fs-sticker', 'aria-hidden': 'true' }, h('i', {}), 'Being made')),
    h('div', { class: 'fs-meter' }, h('div', { class: 'fs-meterhead' }, h('span', {}, 'Making your game'), refs.pctText), refs.progress),
    h('div', { class: 'fs-stats' }, stat('Time so far', refs.time), stat('Time left', refs.left), stat('On hold', refs.held)),
  );

  refs.dPill = h('span', { class: 'fs-pill' });
  refs.dLine = h('p', { class: 'fs-dline' });
  refs.teamSub = h('small', {});
  refs.team = h('div', { class: 'fs-team' });
  refs.happened = h('ol', { class: 'fs-happened', 'aria-live': 'polite' });
  const right = h(
    'section',
    { class: 'fs-bd-right', 'aria-label': 'Who is making your game' },
    h(
      'div',
      { class: 'fs-box' },
      h('div', { class: 'fs-boxhead' }, h('span', { class: 'fs-ibox', 'aria-hidden': 'true' }, icon('clapper')), h('span', { class: 'fs-boxtitle' }, h('b', {}, 'Game director'), h('small', {}, "plans your game and checks the team's work")), refs.dPill),
      refs.dLine,
    ),
    h('div', { class: 'fs-box' }, h('div', { class: 'fs-boxhead' }, h('span', { class: 'fs-ibox', 'aria-hidden': 'true' }, icon('team')), h('span', { class: 'fs-boxtitle' }, h('b', {}, 'The team'), refs.teamSub)), refs.team),
    h('div', { class: 'fs-box fs-happenedbox' }, h('div', { class: 'fs-boxlabel' }, 'What happened'), refs.happened),
  );

  refs.holdBig = h('b', {});
  const foot = h(
    'footer',
    { class: 'fs-foot' },
    h('div', { class: 'fs-footleft' }, h('button', { type: 'button', class: 'fs-btn', onclick: confirmCancel }, icon('x'), h('span', {}, 'Stop making it')), h('small', {}, 'your coins come back')),
    h('p', { class: 'fs-footnote' }, 'You can close the forge. Your game keeps being made while this page is open, and it lands on your shelf when it is ready.'),
    h('div', { class: 'fs-footright' }, h('div', { class: 'fs-hold' }, coin(), h('span', {}, refs.holdBig, h('small', {}, 'you pay when your game is ready'))), devButton(devBuild)),
  );

  refs.buildRoot = h('main', { class: 'fs-main fs-build' }, refs.phases, h('div', { class: 'fs-bd-grid' }, left, right));
  mountStep(3, refs.buildRoot, foot);
  try {
    const p = S.pitch;
    viewer = new CartViewer(
      refs.viewerHost,
      {
        slug: `build-${S.id}`,
        title: S.title || 'New game',
        tagline: p?.tagline || '',
        description: (p?.long || 'Being made right now.').replace(/\s+/g, ' '),
        genre: p?.genre || '',
        players: S.players === '2' ? '1-2' : '1',
        year: new Date().getFullYear(),
        controls: p?.controls || '',
        shell: S.shell || 'grey',
        colors: p?.colors || LOOK_COLORS[form.style] || LOOK_COLORS['Surprise me'],
        badge: 'New',
        status: 'playable',
        labelStyle: 'auto',
        label: '',
      },
      { fit: 1.6 },
    );
    if (S.art) viewer.setLabel(S.art);
  } catch (err) {
    console.warn('3D viewer unavailable', err);
    if (S.art) refs.viewerHost.append(h('img', { class: 'f-flat', alt: '', src: S.art }));
  }

  refs.onWallet = paintHeld;
  paintPhase();
  paintDirector();
  paintTeam();
  paintHappened();
  paintProgress();
  paintClock();
  paintHeld();
  clearInterval(tick);
  tick = setInterval(() => {
    if (!refs.time?.isConnected) return clearInterval(tick);
    paintClock();
    paintProgress();
  }, 500);
}

/** "Stop making it" asks once more before it stops a paid build. */
function confirmCancel(ev) {
  const btn = ev.currentTarget;
  const label = btn.lastChild;
  if (btn.dataset.sure) {
    btn.disabled = true;
    label.textContent = 'Stopping…';
    cancelRun();
    return;
  }
  btn.dataset.sure = '1';
  btn.classList.add('sure');
  label.textContent = 'Sure? Stop it';
  setTimeout(() => {
    if (!btn.isConnected || btn.disabled) return;
    delete btn.dataset.sure;
    btn.classList.remove('sure');
    label.textContent = 'Stop making it';
  }, 4000);
}

function paintPhase() {
  if (!refs.phases?.isConnected) return;
  const at = PHASE_INDEX[S.phase] ?? 0;
  const tier = cfg.tiers[S.tier] || {};
  [...refs.phases.children].forEach((li, i) => {
    const p = BUILD_PHASES[i];
    const state = i < at ? 'done' : i === at ? 'on' : 'todo';
    li.className = state;
    if (state === 'on') li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    li.querySelector('.fs-pdot').replaceChildren(state === 'done' ? icon('check') : state === 'on' ? h('i') : String(i + 1));
    const skipped = p.key === 'playtest' && tier.playtest === false;
    li.querySelector('small').textContent = skipped ? (state === 'done' ? 'skipped' : 'not in a quick sketch') : state === 'done' ? p.done : p.now;
  });
}

function paintDirector() {
  if (!refs.dPill?.isConnected) return;
  const key = S.agents.get('director')?.state === 'done' || S.phase === 'done' ? 'done' : DIRECTOR[S.phase] ? S.phase : 'build';
  const [pill, line] = DIRECTOR[key];
  refs.dPill.textContent = pill;
  refs.dPill.dataset.state = key;
  refs.dLine.textContent = line(S.title);
}

function paintTeam() {
  if (!refs.team?.isConnected) return;
  const helpers = helpersOf();
  refs.teamSub.textContent = helpers.length ? `the AI engineer is making ${helpers.length} part${helpers.length === 1 ? '' : 's'} of your game` : 'waiting for the plan';
  if (!helpers.length) {
    refs.team.replaceChildren(h('p', { class: 'fs-teamwait' }, 'The team starts as soon as the game director has a plan.'));
    return;
  }
  const rows = helpers.map((a) => ({ a, part: partOf(a) })).sort((x, y) => x.part.rank - y.part.rank || x.a.id.localeCompare(y.a.id, undefined, { numeric: true }));
  const seen = new Map();
  refs.team.replaceChildren(
    ...rows.map(({ a, part }) => {
      const n = (seen.get(part.name) || 0) + 1;
      seen.set(part.name, n);
      const state = a.state || 'queued';
      const status = { queued: 'Up next', working: 'Making', done: 'Ready', failed: 'Trouble' }[state] || 'Up next';
      return h(
        'div',
        { class: `fs-member ${state}` },
        h('span', { class: 'fs-mic', 'aria-hidden': 'true' }, icon(part.icon)),
        h('span', { class: 'fs-mtext' }, h('b', {}, n > 1 ? `${part.name} ${n}` : part.name), h('small', {}, part.what)),
        h('span', { class: 'fs-mstate' }, h('b', {}, state === 'done' ? icon('check') : null, status), h('span', { class: 'fs-mbar' }, h('i', { style: `width:${agentFill(a)}%` }))),
      );
    }),
  );
}

function addHappened(text, t = Date.now()) {
  if (S.happened.some((e) => e.text === text)) return;
  S.happened.push({ text, t });
  if (S.happened.length > 40) S.happened.shift();
  schedule(paintHappened);
}

function paintHappened() {
  if (!refs.happened?.isConnected) return;
  const items = S.happened.slice(-6);
  refs.happened.replaceChildren(
    ...(items.length ? items.map((e) => h('li', {}, h('time', {}, clock(e.t - S.startedAt)), h('span', {}, e.text))) : [h('li', { class: 'empty' }, h('time', {}, '0:00'), h('span', {}, 'Starting up…'))]),
  );
}

function paintProgress() {
  if (!refs.bar?.isConnected) return;
  S.pct = progressPct();
  refs.bar.style.width = `${S.pct}%`;
  refs.progress.setAttribute('aria-valuenow', String(S.pct));
  refs.pctText.textContent = `${S.pct}%`;
  if (refs.trackBuild) refs.trackBuild.textContent = buildSub();
}

function paintClock() {
  if (!refs.time?.isConnected) return;
  refs.time.textContent = clock(Date.now() - S.startedAt);
  const [lo, hi] = minutesLeft();
  if (S.phase === 'press' || hi < 1.5) refs.left.replaceChildren('<1', h('small', {}, ' MIN'));
  else refs.left.replaceChildren(lo < 1 ? `${Math.ceil(hi)}` : `${Math.floor(lo)}-${Math.ceil(hi)}`, h('small', {}, ' MIN'));
}

function paintHeld() {
  const held = cfg.wallet.held || 0;
  if (refs.held?.isConnected) refs.held.lastChild.textContent = String(held);
  if (refs.holdBig?.isConnected) refs.holdBig.textContent = `${held} on hold`;
}

function devBuild() {
  const live = cfg.mode === 'live';
  const c = S.creditsBefore || cfg.credits;
  const left = Math.max(0, c.total - ((live ? c.spent : c.simulated) + S.cost));
  const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  const helpers = helpersOf();
  const who = (l) => (l.who === 'director' ? 'D' : l.who === 'engineer' ? 'E' : /^b\d/.test(l.who) ? l.who.toUpperCase() : l.who === 'playtest' ? 'QA' : '·');
  return [
    devLead(),
    devRow('Cost so far', live ? 'billed to your API key' : 'simulated, nothing is billed', money(S.cost), { sim: !live }),
    devRow(live ? 'Claude credits left' : 'Demo credits left', `of $${c.total.toFixed(0)} this month`, money(left)),
    ...Object.entries(S.usage || {}).map(([role, u]) =>
      devRow(role === 'director' ? `Director · ${short(cfg.models.director)}` : `Engineer · ${short(cfg.models.engineer)}`, `${k(u.input + u.cacheRead + u.cacheWrite)} in · ${k(u.output)} out`, money(u.cost)),
    ),
    helpers.length ? h('div', { class: 'fs-devhead' }, 'Files') : null,
    ...helpers.map((a) => devRow(a.file || a.id, a.role || '', a.state === 'done' && a.lines ? `${a.lines} lines` : a.state === 'failed' ? a.detail || 'failed' : a.state || 'queued')),
    h('div', { class: 'fs-devhead' }, 'Director’s notes'),
    h('pre', { class: 'fs-devpre' }, S.notes || '…'),
    h('div', { class: 'fs-devhead' }, 'Log'),
    h('div', { class: 'fs-devlog', role: 'log' }, S.logs.slice(-60).map((l) => h('div', { class: `lv-${l.level || 'info'}` }, h('b', {}, who(l)), h('span', {}, l.text)))),
  ];
}

function onEvent(ev) {
  if (!S?.agents) return;
  if (ev.t && ev.t < S.startedAt) S.startedAt = ev.t; // a resumed run counts from its first event
  switch (ev.type) {
    case 'phase': {
      if (ev.phase !== S.phase) {
        S.phase = ev.phase;
        S.phaseAt = ev.t || Date.now();
      }
      const key = ev.phase === 'delegate' ? 'build' : ev.phase;
      if (HAPPENED[key]) addHappened(HAPPENED[key](S.title), ev.t);
      schedule(paintPhase);
      schedule(paintDirector);
      schedule(paintProgress);
      break;
    }
    case 'plan':
      for (const f of ev.files) {
        const prev = S.agents.get(f.id) || {};
        S.agents.set(f.id, { ...prev, id: f.id, role: f.role, file: f.file, state: prev.state || 'queued', chars: prev.chars || 0 });
      }
      schedule(paintTeam);
      schedule(repaintDev);
      break;
    case 'agent': {
      const prev = S.agents.get(ev.id) || {};
      const a = { ...prev, ...ev };
      S.agents.set(ev.id, a);
      if (ev.id !== 'director') {
        const { name, what } = partOf(a);
        const verb = / and |s$/.test(name) ? 'are' : 'is';
        if (a.state === 'done' && prev.state !== 'done') addHappened(`${name} ${verb} ready: ${what}`, ev.t);
        else if (a.state === 'working' && prev.state === 'done') addHappened(`Fixing ${name.toLowerCase()} after the check`, ev.t);
        else if (a.state === 'failed' && prev.state !== 'failed') addHappened(`${name} ran into trouble. The game director is on it`, ev.t);
      }
      schedule(paintTeam);
      schedule(paintDirector);
      schedule(paintProgress);
      schedule(repaintDev);
      break;
    }
    case 'notes':
    case 'say':
      S.notes = (S.notes + ev.text).slice(-2400);
      schedule(repaintDev);
      break;
    case 'log':
      S.logs.push(ev);
      if (S.logs.length > 120) S.logs.shift();
      schedule(repaintDev);
      break;
    case 'usage':
      S.cost = ev.cost;
      S.usage = ev.usage;
      schedule(repaintDev);
      break;
    case 'playtest-request':
      if (Date.now() - ev.t < 20000) runPlaytest(S.id, ev.url);
      break;
    case 'done':
      finish('done', ev);
      break;
    case 'error':
      finish('error', ev);
      break;
    case 'cancelled':
      finish('cancelled', ev);
      break;
    default:
  }
}

function connect(id) {
  es?.close();
  es = new EventSource(`/api/forge/jobs/${id}/events`);
  es.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data));
    } catch (err) {
      console.error('forge event', err);
    }
  };
}

function finish(kind, ev) {
  es?.close();
  es = null;
  clearInterval(tick);
  cfg.running = null;
  refreshWallet();
  const shown = !host.hidden && !sideView; // otherwise the wallet's Back button lands on the result
  if (kind === 'done') {
    S.view = 'done';
    S.phase = 'done';
    S.result = ev;
    S.builtIn = clock((ev.t || Date.now()) - S.startedAt);
    ui?.sfx?.power?.();
    if (host.hidden) ui?.toast?.(`Cartridge ready: ${ev.title}. Open the empty cartridge to insert it.`);
    else if (shown) renderDone();
  } else if (kind === 'error') {
    S.view = 'error';
    S.error = ev.message;
    S.refunded = ev.refunded || 0;
    if (host.hidden) ui?.toast?.('Your game did not get made. Open the forge to see why.');
    else if (shown) renderError(ev.message);
  } else {
    S = { view: 'form' };
    if (shown) renderForm();
    ui?.toast?.(ev.refunded ? `Stopped. Your ${coinText(ev.refunded)} are back.` : 'Stopped.');
  }
}

async function cancelRun() {
  if (!S?.id) return;
  try {
    await fetch(`/api/forge/jobs/${S.id}/cancel`, { method: 'POST' });
  } catch {
    /* the event stream reports the outcome */
  }
}

// ---------- step 4: play ----------

function renderDone() {
  closePopover();
  refs = {};
  const r = S.result;
  const insert = () => {
    try {
      sessionStorage.setItem('gs64:fresh', JSON.stringify({ slug: r.slug, title: r.title }));
    } catch {
      /* ignore */
    }
    location.hash = `#/${encodeURIComponent(r.slug)}`;
    location.reload();
  };
  refs.viewerHost = h('div', { class: 'fs-viewer fs-doneviewer', role: 'img', 'aria-label': `Your cartridge, ${r.title}. Drag it to turn it.` });
  const chips = [r.genre, cap(deviceText()), S.builtIn ? `Built in ${S.builtIn}` : null].filter(Boolean);
  const main = h(
    'main',
    { class: 'fs-main fs-done' },
    h('span', { class: 'fs-readybadge' }, icon('star'), 'Cartridge ready'),
    refs.viewerHost,
    h('h3', { class: `fs-bigtitle${r.title.length > 16 ? ' long' : ''}` }, r.title),
    r.tagline ? h('p', { class: 'fs-tagline' }, r.tagline) : null,
    h('div', { class: 'fs-tags' }, chips.map((c) => h('span', {}, c)), h('span', { class: 'gold' }, coin(), `${r.coins || 0} spent`)),
    r.controls ? h('p', { class: 'fs-donecontrols' }, r.controls) : null,
  );
  refs.insert = cta({ main: 'Insert cartridge', sub: 'play it now', onclick: insert });
  const foot = h(
    'footer',
    { class: 'fs-foot fs-donefoot' },
    h('button', { type: 'button', class: 'fs-btn', onclick: () => renderForm() }, icon('plus'), h('span', {}, 'Make another')),
    h('div', { class: 'fs-footmid' }, h('p', { class: 'fs-footnote' }, `It is on your shelf now, at the end of the row. You have ${coinText(r.balance ?? cfg.wallet.balance)} left.`), devButton(devDone)),
    refs.insert,
  );
  mountStep(4, main, foot);
  try {
    viewer = new CartViewer(
      refs.viewerHost,
      {
        slug: r.slug,
        title: r.title,
        tagline: r.tagline,
        description: (S.pitch?.long || r.tagline || '').replace(/\s+/g, ' '),
        genre: r.genre,
        players: r.players,
        year: new Date().getFullYear(),
        controls: r.controls,
        shell: r.shell || 'grey',
        colors: r.colors?.length === 2 ? r.colors : S.pitch?.colors,
        badge: 'AI',
        status: 'playable',
        labelStyle: 'auto',
        label: '',
      },
      { fit: 1.55 },
    );
    if (r.label || S.art) viewer.setLabel(r.label || S.art);
  } catch (err) {
    console.warn('3D viewer unavailable', err);
  }
  setTimeout(() => refs.insert?.focus({ preventScroll: true }), 50);
}

function devDone() {
  const r = S.result;
  const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  return [
    devLead(),
    devRow('Cost to us', cfg.mode === 'live' ? 'Claude, for this build' : 'simulated, nothing is billed', money(r.cost), { sim: cfg.mode !== 'live' }),
    ...Object.entries(S.usage || {}).map(([role, u]) => devRow(role === 'director' ? 'Director' : 'Engineer', `${k(u.input + u.cacheRead + u.cacheWrite)} in · ${k(u.output)} out`, money(u.cost))),
    devRow('Folder', 'the game, its label and game.json', `public/games/${r.slug}/`),
    devRow('Quality', cfg.tiers[S.tier]?.blurb || '', cfg.tiers[S.tier]?.label || S.tier),
  ];
}

function renderError(message) {
  closePopover();
  refs = {};
  const main = h(
    'main',
    { class: 'fs-main fs-errorview' },
    h(
      'div',
      { class: 'fs-errcard' },
      h('h3', { class: 'fs-bigtitle' }, 'Your game did not get made'),
      h('p', {}, 'Something went wrong while it was being made. Your idea and the preview are kept, so you can try again.'),
      h('p', { class: 'fs-refund' }, coin(), S?.refunded ? `Your ${coinText(S.refunded)} are back in your wallet.` : 'Nothing was charged.'),
      cta({ main: 'Back to the form', sub: 'your idea is kept', onclick: () => renderForm() }),
    ),
  );
  const foot = h(
    'footer',
    { class: 'fs-foot' },
    h('span'),
    h('p', { class: 'fs-footnote' }, 'Trying again with the same idea reuses the preview, so it costs nothing extra.'),
    devButton(() => [
      devLead(),
      h('div', { class: 'fs-devhead' }, 'What went wrong'),
      h('pre', { class: 'fs-devpre' }, message || 'No message.'),
      h('p', { class: 'fs-devnote' }, `The files so far are kept in .forge/jobs/${S?.id || ''} for inspection.`),
    ]),
  );
  mountStep(3, main, foot);
}

// ---------- wallet ----------

function setWallet(snapshot) {
  if (!snapshot) return;
  cfg.wallet = snapshot;
  const chip = host?.querySelector('.f-wallet');
  if (chip) {
    chip.querySelector('.f-bal b').textContent = String(snapshot.balance);
    chip.querySelector('.f-name').textContent = snapshot.account?.name || 'Player 1';
    chip.setAttribute('aria-label', walletLabel(snapshot));
    const av = chip.querySelector('.avatar');
    if (av && snapshot.account) {
      const [c1, c2] = AVATARS[snapshot.account.avatar] || AVATARS[0];
      av.style.setProperty('--a1', c1);
      av.style.setProperty('--a2', c2);
    }
  }
  refs.onWallet?.();
  window.dispatchEvent(new CustomEvent('gs64:wallet', { detail: snapshot })); // the chip on the shelf
}

async function refreshWallet() {
  try {
    const res = await fetch('/api/forge/wallet', { cache: 'no-store' });
    if (res.ok) setWallet(await res.json());
  } catch {
    /* keep the old numbers */
  }
}

/** Open the wallet from wherever the player is; Back returns to that screen. */
function openWallet() {
  if (refs.inWallet) return;
  closePopover();
  const views = { form: renderForm, preview: renderPreview, build: renderBuild, done: renderDone, error: () => renderError(S.error) };
  // work out where to go back to when Back is pressed, not now: a build may finish meanwhile
  renderWallet(() => (views[S?.view] || renderForm)());
}

const WHAT = { grant: 'Gift', preview: 'Preview', hold: 'Build started', capture: 'Build finished', release: 'Build returned', reprint: 'Artwork reprint', refund: 'Refund', purchase: 'Coins bought', bonus: 'Bonus', spin: 'Slot spin', freespin: 'Welcome spin', win: 'Slot win' };

function renderWallet(back) {
  const w = cfg.wallet;
  const plan = cfg.plan;
  const firstPack = !w.entries.some((e) => e.kind === 'purchase');
  const base = 0.1;

  const slotCard = h(
    'div',
    { class: 'f-slotcard' },
    h('div', { class: 'f-slotcard-art', 'aria-hidden': 'true' }, h('img', { class: 'f-pxicon', alt: '', src: spriteUrl('slot') })),
    h(
      'div',
      { class: 'f-slotcard-text' },
      h('b', {}, 'Slot machine'),
      h(
        'small',
        {},
        w.welcomeSpinsLeft > 0
          ? `${w.welcomeSpinsLeft} free welcome spins, and every one pays. After that it is a game of chance, and the house wins in the long run.`
          : 'A game of chance: the house wins in the long run. The odds are on the machine.',
      ),
    ),
    h(
      'button',
      { class: 'f-go', type: 'button', onclick: () => renderSlots({ h, mount, ui, getWallet: () => cfg.wallet, setWallet, refreshWallet, back: () => renderWallet(back), coinText }) },
      h('span', {}, w.welcomeSpinsLeft > 0 ? 'Play free spins' : 'Play'),
    ),
  );

  const nameInput = h('input', { class: 'f-input', type: 'text', maxlength: '18', value: w.account?.name || 'Player 1', 'aria-label': 'Your name', autocomplete: 'off' });
  const saveAccount = async (patch = {}) => {
    try {
      const res = await fetch('/api/forge/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nameInput.value, avatar: w.account?.avatar, ...patch }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setWallet(data);
      renderWallet(back);
    } catch (err) {
      ui?.toast?.(String(err.message || err));
    }
  };
  const accountCard = h(
    'div',
    { class: 'f-accountcard' },
    h('div', { class: 'f-label' }, 'Your account', h('em', {}, 'a local profile: real sign-in comes with accounts')),
    h('div', { class: 'f-acctrow' }, avatar(w.account?.avatar), nameInput, h('button', { class: 'f-ghost', type: 'button', onclick: () => saveAccount() }, 'Save name')),
    h('div', { class: 'f-avatars' }, AVATARS.map((_, i) => h('button', { type: 'button', 'aria-label': `Avatar ${i + 1}`, 'aria-pressed': String(i === (w.account?.avatar || 0)), onclick: () => saveAccount({ avatar: i }) }, avatar(i)))),
  );

  const packs = h(
    'div',
    { class: 'f-packs' },
    plan.packs.map((p) => {
      const bonus = Math.round((p.coins / (p.usd / base) - 1) * 100);
      return h(
        'div',
        { class: 'f-pack' },
        h('b', {}, p.name),
        h('span', { class: 'f-packcoins' }, h('i', { class: 'f-coin' }), `${p.coins}`),
        h('small', {}, bonus ? `+${bonus}% bonus · ` : '', `${(p.coins / plan.tiers.standard).toFixed(1)} Standard builds`),
        firstPack ? h('small', { class: 'f-firstbonus' }, `+${plan.free.firstPackBonusCoins} coins on your first pack`) : null,
        h('button', {
          class: 'f-ghost',
          type: 'button',
          onclick: async (ev) => {
            ev.currentTarget.disabled = true;
            try {
              const res = await fetch('/api/forge/wallet/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack: p.name }) });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
              setWallet(data);
              ui?.sfx?.power?.();
              ui?.toast?.(`${p.name} pack added · ${data.balance} coins`);
              renderWallet(back);
            } catch (err) {
              ui?.toast?.(String(err.message || err));
              ev.currentTarget.disabled = false;
            }
          },
        }, `Buy · $${p.usd}`),
      );
    }),
  );

  const rows = w.entries.map((e) =>
    h(
      'div',
      { class: 'f-tx' },
      h('span', { class: 'f-txdate' }, new Date(e.ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
      h('span', { class: 'f-txwhat' }, h('b', {}, WHAT[e.kind] || e.kind), h('small', {}, e.note)),
      h('span', { class: `f-txdelta${e.delta > 0 ? ' plus' : e.delta < 0 ? ' minus' : ''}` }, e.delta > 0 ? `+${e.delta}` : e.delta === 0 ? '·' : String(e.delta)),
      h('span', { class: 'f-txbal' }, String(e.balanceAfter)),
    ),
  );

  mount(
    h(
      'div',
      { class: 'f-body f-walletview' },
      h('button', { class: 'f-ghost f-back', type: 'button', onclick: back }, '← Back'),
      h(
        'div',
        { class: 'f-wtop' },
        h('div', { class: 'f-wbal' }, h('i', { class: 'f-coin big' }), h('b', {}, String(w.balance)), h('span', {}, w.balance === 1 ? 'coin' : 'coins')),
        h(
          'div',
          { class: 'f-wfacts' },
          w.held ? h('p', {}, h('b', {}, `${w.held} held`), ' for a build in progress. They come back if it fails.') : null,
          h('p', {}, h('b', {}, `${w.previewsLeft} of ${w.previewsPerWeek}`), ' free previews left this week (a pitch with a stand-in label).'),
          h('p', {}, 'A build costs ', h('b', {}, Object.entries(plan.tiers).map(([k, c]) => `${c} (${cfg.tiers[k].label})`).join(' · ')), '.'),
        ),
      ),
      slotCard,
      h('h3', { class: 'f-h' }, h('i', {}, '+'), 'Get coins'),
      packs,
      h('p', { class: 'f-hint f-left' }, 'This is a simulated checkout: no money moves. Coins have no cash value and cannot be transferred. The real shop comes with accounts and payments (see docs/PRICING.md).'),
      accountCard,
      h('h3', { class: 'f-h' }, h('i', {}, '≡'), 'Transactions'),
      h('div', { class: 'f-txs' }, h('div', { class: 'f-tx head' }, h('span', {}, 'When'), h('span', {}, 'What'), h('span', {}, 'Coins'), h('span', {}, 'Balance')), rows),
    ),
  );
  refs.inWallet = true;
}

// ---------- browser playtest ----------

/**
 * The server asks for a playtest: load the staged game in a hidden same-origin frame, press a few
 * keys, collect script errors and check that the canvas actually draws something that moves.
 */
async function runPlaytest(jobId, url) {
  const frame = h('iframe', { class: 'f-probe', title: 'playtest', 'aria-hidden': 'true', tabindex: '-1' });
  const errors = [];
  const warnings = [];
  const onMsg = (e) => {
    if (e.source !== frame.contentWindow || !e.data?.forge) return;
    (e.data.kind === 'error' ? errors : warnings).push(String(e.data.message));
  };
  window.addEventListener('message', onMsg);
  document.body.append(frame);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let rendered = false;
  let animated = false;
  let note = '';
  try {
    frame.src = url;
    await new Promise((res) => {
      frame.addEventListener('load', res, { once: true });
      setTimeout(res, 8000);
    });
    await wait(900);
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    const canvas = doc?.getElementById('game');
    if (!canvas) {
      errors.push('There is no <canvas id="game"> on the page.');
    } else {
      const probe = document.createElement('canvas');
      probe.width = 24;
      probe.height = 16;
      const pctx = probe.getContext('2d', { willReadFrequently: true });
      const sample = () => {
        try {
          pctx.clearRect(0, 0, 24, 16);
          pctx.drawImage(canvas, 0, 0, 24, 16);
          const d = pctx.getImageData(0, 0, 24, 16).data;
          const seen = new Set();
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) {
            seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
            sum += d[i] + d[i + 1] * 3 + d[i + 2] * 7;
          }
          return { colors: seen.size, sum };
        } catch {
          return null;
        }
      };
      const key = (type, k) => canvas.dispatchEvent(new win.KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k, bubbles: true, cancelable: true }));
      const tap = async (k, ms = 90) => { key('keydown', k); await wait(ms); key('keyup', k); };

      const s1 = sample();
      await tap(' ');
      await tap('Enter');
      canvas.dispatchEvent(new win.MouseEvent('click', { bubbles: true, clientX: 120, clientY: 120 }));
      await wait(500);
      for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) await tap(k, 450);
      const s2 = sample();
      await wait(500);
      const s3 = sample();
      if (!s2) {
        rendered = true;
        note = 'The canvas could not be read back (maybe WebGL), so drawing was not verified.';
      } else {
        rendered = s2.colors > 2 || (s3?.colors || 0) > 2;
        animated = [s1, s2].some((s) => s && s3 && s.sum !== s3.sum);
      }
      if (!rendered) errors.push('The canvas stayed blank: nothing was drawn.');
    }
  } catch (err) {
    errors.push(`Playtest harness error: ${err.message}`);
  } finally {
    window.removeEventListener('message', onMsg);
    frame.remove();
  }
  try {
    await fetch(`/api/forge/jobs/${jobId}/playtest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ errors, warnings, rendered, animated, note }),
    });
  } catch {
    /* the server times the request out */
  }
}
