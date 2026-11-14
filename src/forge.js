// The Cartridge Forge dashboard: opened by the empty cartridge.
//
//   form view   -> the player describes a game and picks options
//   build view  -> live progress while the "Director" (Opus) plans and Sonnet "builders" write the code
//   done view   -> the new cartridge is on the shelf; insert it
//
// The backend lives in server/forge/ (dev server only). Progress arrives as Server-Sent Events.
import './forge.css';
import { CartViewer } from './forge-viewer.js';
import { renderSlots } from './forge-slots.js';
import { spriteUrl } from './pixel.js';
import { avatar, AVATARS } from './account.js';
import { drawStandIn, fitToLabel, toDataUrl, loadImage } from './forge-art.js';

const FORM_KEY = 'gs64:forge-form';
const PHASES = [
  ['plan', 'Plan'],
  ['build', 'Build'],
  ['review', 'Review'],
  ['playtest', 'Playtest'],
  ['press', 'Press'],
];
const PHASE_INDEX = { plan: 0, delegate: 1, build: 1, review: 2, playtest: 3, press: 4, done: 5 };
const money = (n) => `$${(n || 0).toFixed(2)}`;
const coinText = (n) => `${n} coin${n === 1 ? '' : 's'}`;
/** 'claude-opus-5-5' -> 'Opus 5.5'. Read from the id, so a model change needs no edit here. */
const short = (model) => {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?=-|$)/.exec(model || '');
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : model || '';
};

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

// ---------- module state ----------

let ui = null; // { sfx, toast, onClose } from main.js
let host = null; // the #forge element
let panel = null;
let cfg = null;
let form = null;
let es = null;
let tick = 0;
let S = null; // the current run: view, phase, agents, notes, logs, usage ...
let refs = {};
let draft = null; // the pitch and artwork the player is previewing
let viewer = null; // the 3D cartridge in the preview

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
    boosters: cfg.boosters.filter((b) => b.on).map((b) => b.key),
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
  return base;
}

function saveForm() {
  try {
    localStorage.setItem(FORM_KEY, JSON.stringify(form));
  } catch {
    /* ignore */
  }
}

// ---------- open / close ----------

export async function openForge(options) {
  ui = options;
  if (!host) {
    host = h('div', { id: 'forge', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'forge-title' });
    document.body.append(host);
    host.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        closeForge();
      }
    });
  }
  host.hidden = false;
  document.body.classList.add('forge-open');

  {
    try {
      const res = await fetch('/api/forge/config', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const fresh = await res.json();
      const first = !cfg;
      cfg = fresh;
      if (first) form = loadForm();
    } catch (err) {
      host.replaceChildren(
        shell(
          h('div', { class: 'f-error' }, h('h3', {}, 'The forge is not running'), h('p', {}, 'The Cartridge Forge needs the local dev server (npm run dev). It cannot run on the deployed site.')),
        ),
      );
      return;
    }
  }

  const wantWallet = options?.view === 'wallet'; // the account chip on the shelf opens the wallet
  if (S?.view) {
    // reopening: show wherever the last run left off
    const again = { build: renderBuild, done: renderDone, preview: renderPreview };
    S.view === 'error' ? renderError(S.error) : (again[S.view] || renderForm)();
    if (wantWallet) openWallet();
    return;
  }
  const running = cfg.running;
  if (running) {
    S = freshRun(running);
    S.view = 'build';
    renderBuild();
    connect(running);
  } else {
    S = { view: 'form' };
    renderForm();
  }
  if (wantWallet) openWallet();
}

function closeForge() {
  if (!host) return;
  viewer?.dispose();
  viewer = null;
  refs.inWallet = false;
  host.hidden = true;
  document.body.classList.remove('forge-open');
  ui?.onClose?.();
}

// ---------- shared chrome ----------

function shell(...content) {
  const live = cfg?.mode === 'live';
  const head = h(
    'header',
    { class: 'f-head' },
    h('div', { class: 'f-brand' }, h('span', { class: 'f-kicker' }, 'Gamestation 64 Labs'), h('h2', { id: 'forge-title' }, 'Cartridge Forge')),
    cfg
      ? h(
          'div',
          { class: 'f-mode', 'data-mode': cfg.mode, title: live ? 'Real Claude calls. Billed to your API credits.' : 'No API key found: a free, scripted demo of the same flow.' },
          h('b', {}, live ? 'Live' : 'Demo'),
          h('span', {}, live ? `${short(cfg.models.director)} directs · ${short(cfg.models.builder)} builds` : 'free · scripted · simulated cost'),
        )
      : null,
    cfg?.wallet
      ? h(
          'button',
          { class: 'f-wallet', type: 'button', title: 'Signed in. Open your wallet.', onclick: openWallet },
          avatar(cfg.wallet.account?.avatar),
          h('span', { class: 'f-who' }, h('small', {}, 'Signed in'), h('em', { class: 'f-name' }, cfg.wallet.account?.name || 'Player 1')),
          h('span', { class: 'f-bal' }, h('i', { class: 'f-coin' }), h('b', {}, String(cfg.wallet.balance)), h('span', { class: 'f-cw' }, cfg.wallet.balance === 1 ? 'coin' : 'coins')),
        )
      : null,
    h('button', { class: 'f-x', type: 'button', 'aria-label': 'Close the forge', onclick: closeForge }, '✕'),
  );
  panel = h('section', { class: 'f-panel' }, head, ...content);
  return h('div', { class: 'f-wrap' }, h('div', { class: 'f-backdrop', onclick: () => S?.view === 'form' && closeForge() }), panel);
}

function mount(...content) {
  refs.inWallet = false;
  viewer?.dispose();
  viewer = null;
  host.replaceChildren(shell(...content));
}

// ---------- form view ----------

function chipGroup({ items, get, set, multi = false, label }) {
  const wrap = h('div', { class: 'f-chips', role: multi ? 'group' : 'radiogroup', 'aria-label': label });
  const paint = () => {
    const v = get();
    for (const b of wrap.children) b.setAttribute('aria-pressed', String(multi ? v.includes(b.dataset.key) : v === b.dataset.key));
  };
  for (const it of items) {
    const key = typeof it === 'string' ? it : it.key;
    const text = typeof it === 'string' ? it : it.label;
    wrap.append(
      h('button', {
        type: 'button',
        class: 'f-chip',
        'data-key': key,
        title: it.hint || false,
        disabled: it.locked || false,
        onclick: () => {
          if (it.locked) return;
          if (multi) {
            const v = new Set(get());
            v.has(key) ? v.delete(key) : v.add(key);
            set([...v]);
          } else set(key);
          paint();
          saveForm();
          ui?.sfx?.tick?.();
        },
      }, text),
    );
  }
  paint();
  return wrap;
}

function field(label, hint, control) {
  return h('div', { class: 'f-field' }, h('div', { class: 'f-label' }, label, hint ? h('em', {}, hint) : null), control);
}

function renderForm() {
  S = { view: 'form' };
  const o = cfg.options;
  const tiers = cfg.tiers;
  const live = cfg.mode === 'live';

  const title = h('input', { class: 'f-input', type: 'text', maxlength: '26', placeholder: 'Leave empty and the Director names it', value: form.title, autocomplete: 'off' });
  title.addEventListener('input', () => { form.title = title.value; saveForm(); });

  const idea = h('textarea', { class: 'f-text', rows: '6', maxlength: '1500', placeholder: 'A snail racing game where you drift around tight corners and every lap makes you faster…' });
  idea.value = form.idea;
  const count = h('span', { class: 'f-count' });
  const syncIdea = () => {
    count.textContent = `${idea.value.length} / 1500`;
    refs.build && (refs.build.disabled = idea.value.trim().length < 8);
  };
  idea.addEventListener('input', () => { form.idea = idea.value; saveForm(); syncIdea(); });

  const spark = h(
    'div',
    { class: 'f-sparks' },
    h('span', {}, 'Need a spark?'),
    h('button', {
      type: 'button',
      class: 'f-link',
      onclick: () => {
        const pick = o.examples[Math.floor(Math.random() * o.examples.length)];
        idea.value = pick;
        form.idea = pick;
        saveForm();
        syncIdea();
        idea.focus();
      },
    }, '🎲 Roll an idea'),
  );

  const colA = h(
    'div',
    { class: 'f-col' },
    h('h3', { class: 'f-h' }, h('i', {}, '1'), 'The idea'),
    field('Title', 'optional', title),
    field('Describe your game', 'the more you say, the closer it gets', h('div', {}, idea, h('div', { class: 'f-underarea' }, spark, count))),
    field('Genre', null, chipGroup({ items: o.genres, get: () => form.genre, set: (v) => (form.genre = v), label: 'Genre' })),
    field('Look', null, chipGroup({ items: o.styles, get: () => form.style, set: (v) => (form.style = v), label: 'Visual style' })),
  );

  const boosterGrid = h('div', { class: 'f-boosters' });
  for (const b of cfg.boosters) {
    const input = h('input', { type: 'checkbox', checked: form.boosters.includes(b.key) });
    input.addEventListener('change', () => {
      const v = new Set(form.boosters);
      input.checked ? v.add(b.key) : v.delete(b.key);
      form.boosters = [...v];
      saveForm();
      ui?.sfx?.tick?.();
    });
    boosterGrid.append(h('label', { class: 'f-booster' }, input, h('span', { class: 'f-box' }), h('span', { class: 'f-btxt' }, h('b', {}, b.label), h('small', {}, b.hint))));
  }

  const swatches = h('div', { class: 'f-swatches', role: 'radiogroup', 'aria-label': 'Cartridge colour' });
  const paintSwatches = () => [...swatches.children].forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.key === form.shell)));
  for (const s of o.shells) {
    swatches.append(
      h('button', {
        type: 'button',
        class: `f-swatch${s.color ? '' : ' auto'}${s.clear ? ' clear' : ''}`,
        'data-key': s.key,
        title: s.label || s.key,
        style: s.color ? `--c:${s.color}` : false,
        onclick: () => { form.shell = s.key; paintSwatches(); saveForm(); ui?.sfx?.tick?.(); },
      }, s.color ? '' : 'Auto'),
    );
  }
  paintSwatches();

  const colB = h(
    'div',
    { class: 'f-col' },
    h('h3', { class: 'f-h' }, h('i', {}, '2'), 'Make it better'),
    boosterGrid,
    h(
      'div',
      { class: 'f-row' },
      field('Players', null, chipGroup({ items: o.players, get: () => form.players, set: (v) => (form.players = v), label: 'Players' })),
      field('Difficulty', null, chipGroup({ items: o.difficulties, get: () => form.difficulty, set: (v) => (form.difficulty = v), label: 'Difficulty' })),
    ),
    h(
      'div',
      { class: 'f-row' },
      field('Session', null, chipGroup({ items: o.lengths, get: () => form.length, set: (v) => (form.length = v), label: 'Session length' })),
      field('Controls', null, chipGroup({ items: o.devices, get: () => form.devices, set: (v) => (form.devices = v), multi: true, label: 'Controls' })),
    ),
    field('Cartridge colour', null, swatches),
  );

  // quality tier
  const summary = h('div', { class: 'f-summary' });
  const syncSummary = () => {
    const t = tiers[form.tier];
    const price = cfg.plan.tiers[form.tier];
    const have = cfg.wallet.balance;
    summary.replaceChildren(
      h('b', {}, coinText(price)),
      h('span', {}, `${t.minutes[0]}–${t.minutes[1]} min`),
      h('span', {}, `${t.maxBuilders} builders max`),
      h('span', { class: have < price ? 'f-short' : '' }, `you have ${have}`),
    );
  };
  refs.syncSummary = syncSummary;

  const tierCards = h('div', { class: 'f-tiers', role: 'radiogroup', 'aria-label': 'Quality' });
  const paintTiers = () => [...tierCards.children].forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.key === form.tier)));
  for (const [key, t] of Object.entries(tiers)) {
    tierCards.append(
      h('button', {
        type: 'button',
        class: 'f-tier',
        'data-key': key,
        onclick: () => { form.tier = key; paintTiers(); syncSummary(); saveForm(); ui?.sfx?.tick?.(); },
      },
      h('b', {}, t.label),
      h('small', {}, t.blurb),
      h('span', {}, coinText(cfg.plan.tiers[key]), ' · ', `${t.minutes[0]}–${t.minutes[1]} min`),
      ),
    );
  }
  paintTiers();

  refs.build = h('button', { class: 'f-go', type: 'button', onclick: createDraft }, h('span', {}, 'Build cartridge'));
  const foot = h(
    'footer',
    { class: 'f-foot' },
    h('div', { class: 'f-budget' }, h('div', { class: 'f-label' }, 'Build', h('em', {}, 'the preview is free')), summary),
    refs.build,
  );

  mount(h('div', { class: 'f-body' }, h('div', { class: 'f-cols' }, colA, colB), h('div', { class: 'f-tiers-wrap' }, h('h3', { class: 'f-h' }, h('i', {}, '3'), 'How much effort'), tierCards)), foot);
  syncIdea();
  syncSummary();
  setTimeout(() => idea.focus(), 50);
}

async function startBuild() {
  const btn = refs.go || refs.build;
  btn.disabled = true;
  try {
    const res = await fetch('/api/forge/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, draftId: draft?.id || '' }),
    });
    const data = await res.json();
    if (res.status === 409 && data.id) {
      S = freshRun(data.id);
      S.view = 'build';
      renderBuild();
      connect(data.id);
      return;
    }
    if (res.status === 402) {
      btn.disabled = false;
      ui?.toast?.(data.error || 'Not enough coins.');
      openWallet();
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    await refreshWallet();
    S = freshRun(data.id);
    S.view = 'build';
    S.creditsBefore = cfg.credits;
    ui?.sfx?.insert?.();
    renderBuild();
    connect(data.id);
  } catch (err) {
    btn.disabled = false;
    ui?.toast?.(String(err.message || err));
  }
}

// ---------- preview view: the cartridge, its artwork, the pitch and the bill ----------

const range = ([a, b]) => `${money(a)} – ${money(b)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The fields that decide what the pitch says: if none changed, the old draft is reused for free. */
function specKey() {
  const { title, idea, genre, style, players, difficulty, length, devices, boosters } = form;
  return JSON.stringify([title, idea.trim(), genre, style, players, difficulty, length, [...devices].sort(), [...boosters].sort()]);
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
    S = { view: 'preview' };
    renderPreview();
    return;
  }
  btn.disabled = true;
  btn.firstChild.textContent = 'Writing the pitch…';
  try {
    const res = await fetch('/api/forge/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.status === 402) {
      btn.disabled = false;
      btn.firstChild.textContent = 'Build cartridge';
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
    S = { view: 'preview' };
    ui?.sfx?.insert?.();
    renderPreview();
    generateArt();
  } catch (err) {
    btn.disabled = false;
    btn.firstChild.textContent = 'Build cartridge';
    ui?.toast?.(String(err.message || err));
  }
}

/** Ask the server for the label picture (OpenAI when it has a key, otherwise draw a stand-in here). */
async function generateArt({ standIn = false } = {}) {
  const mine = draft;
  const prev = mine.art;
  mine.art = { ...mine.art, state: 'working', error: '' };
  paintArt();
  syncGo();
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
        syncGo();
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
    viewer?.setLabel(dataUrl);
    viewer?.pop();
    ui?.sfx?.power?.();
  } catch (err) {
    if (draft !== mine) return;
    mine.art = { ...mine.art, state: 'failed', error: String(err.message || err) };
    await refreshWallet(); // a failed reprint is refunded by the server
  }
  await refreshCredits();
  if (draft === mine) {
    paintArt();
    paintCost();
  }
}

function shellForPreview() {
  return form.shell && form.shell !== 'auto' ? form.shell : 'grey';
}

function renderPreview() {
  const p = draft.pitch;
  const live = cfg.mode === 'live';

  refs.viewerHost = h('div', { class: 'f-viewer', 'aria-label': `Cartridge: ${p.title}` });
  refs.artNote = h('div', { class: 'f-artnote' });
  refs.flip = h('button', { class: 'f-ghost', type: 'button', onclick: () => { const back = viewer?.flip(); refs.flip.textContent = back ? 'Show front' : 'Read the back'; } }, 'Read the back');
  refs.reprint = h('button', { class: 'f-ghost', type: 'button', onclick: () => generateArt() }, 'Reprint artwork');
  refs.costCard = h('div', { class: 'f-card f-cost' });
  refs.go = h('button', { class: 'f-go', type: 'button', onclick: startBuild }, h('span', {}, 'Build'));

  const specChips = [form.genre !== 'Surprise me' ? form.genre : p.genre, form.players === '2' ? '1–2 players' : '1 player', form.difficulty, form.length].filter(Boolean);

  const left = h('div', { class: 'f-previewleft' }, refs.viewerHost, h('div', { class: 'f-viewerbtns' }, refs.flip, refs.reprint), refs.artNote);
  const right = h(
    'div',
    { class: 'f-previewright' },
    h('small', { class: 'f-kicker' }, 'Your cartridge'),
    h('h3', { class: 'f-donetitle f-ptitle' }, p.title),
    h('p', { class: 'f-donetag f-ptag' }, p.tagline),
    h('div', { class: 'f-donemeta f-pmeta' }, specChips.map((c) => h('span', {}, c))),
    h('div', { class: 'f-label' }, 'The pitch'),
    h('div', { class: 'f-pitch' }, p.long.split(/\n+/).map((para) => h('p', {}, para))),
    h('div', { class: 'f-label' }, 'What you get'),
    h('ul', { class: 'f-features' }, p.features.map((f) => h('li', {}, f))),
    p.controls ? h('p', { class: 'f-controls' }, h('b', {}, 'Controls '), p.controls) : null,
    refs.costCard,
  );

  const foot = h(
    'footer',
    { class: 'f-foot' },
    h('button', { class: 'f-ghost', type: 'button', onclick: () => { S = null; renderForm(); } }, '← Edit idea'),
    h('div', { class: 'f-previewnote' }, live ? 'Nothing is built until you press Build.' : 'Demo: nothing is built or billed until you press Build.'),
    refs.go,
  );

  mount(h('div', { class: 'f-body f-preview' }, h('div', { class: 'f-previewgrid' }, left, right)), foot);
  try {
    viewer = new CartViewer(refs.viewerHost, {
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
    });
    if (draft.art.url) viewer.setLabel(draft.art.url);
  } catch (err) {
    console.warn('3D viewer unavailable', err);
    refs.viewerHost.append(h('img', { class: 'f-flat', alt: '', src: draft.art.url || '' }));
  }
  paintArt();
  paintCost();
}

/** The Build button: its label and whether it can be pressed (label printed, coins in the wallet). */
function syncGo() {
  if (!refs.go?.isConnected || !draft) return;
  const price = cfg.plan.tiers[form.tier];
  const have = cfg.wallet.balance;
  const working = draft.art.state === 'working';
  const broke = have < price;
  refs.go.disabled = working || broke;
  refs.go.firstChild.textContent = working
    ? 'Printing label…'
    : broke
      ? `Need ${price - have} more coins`
      : draft.art.state === 'failed'
        ? `Build without artwork · ${coinText(price)}`
        : `Build · ${coinText(price)}`;
}

function paintArt() {
  if (!refs.artNote?.isConnected) return;
  const a = draft.art;
  const working = a.state === 'working';
  const reprint = cfg.plan.actions.reprintArt;
  refs.reprint.disabled = working || cfg.wallet.balance < reprint;
  refs.reprint.title = cfg.wallet.balance < reprint ? `A reprint costs ${coinText(reprint)} and you have ${cfg.wallet.balance}.` : '';
  refs.reprint.textContent = working ? 'Printing the label…' : `${a.free ? 'Paint with AI' : 'Reprint artwork'} · ${coinText(reprint)}`;
  const note = refs.artNote;
  note.className = `f-artnote ${a.state}`;
  note.replaceChildren();
  if (working) {
    note.append(h('i', { class: 'f-spin' }), cfg.art.key ? `Asking ${cfg.art.model} to paint the label…` : 'Painting a stand-in label…');
  } else if (a.state === 'ready') {
    note.append(
      a.free
        ? `You have no coins, so this is the free stand-in label. A picture made by AI costs ${coinText(reprint)}.`
        : a.source === 'openai'
          ? `Label artwork by ${a.model || cfg.art.model} (OpenAI). Title and info are printed on top. The first picture is included in the build price.`
          : 'Stand-in artwork, drawn in your browser. Add OPENAI_API_KEY to .env.local for real AI artwork.',
    );
  } else {
    note.append(
      h('b', {}, 'The artwork could not be made. '),
      a.error,
      h(
        'div',
        { class: 'f-artfix' },
        h('button', { class: 'f-link', type: 'button', onclick: () => generateArt() }, 'Try again'),
        h('button', { class: 'f-link', type: 'button', onclick: () => generateArt({ standIn: true }) }, 'Use a stand-in picture'),
      ),
    );
  }
  syncGo();
}

function paintCost() {
  if (!refs.costCard?.isConnected) return;
  const live = cfg.mode === 'live';
  const plan = cfg.plan;
  const wallet = cfg.wallet;
  const tier = cfg.tiers[form.tier];
  const price = plan.tiers[form.tier];
  const after = wallet.balance - price;
  const broke = after < 0;

  // ----- developer view: what this costs us, in dollars -----
  const artReal = !!cfg.art.key;
  const spent = draft.cost.pitch + draft.cost.art;
  const lo = spent + tier.usd[0];
  const hi = spent + tier.usd[1];
  const typical = spent + (tier.usd[0] + tier.usd[1]) / 2;
  const row = (label, sub, value, kind, simulated) =>
    h('div', { class: `f-crow ${kind}` }, h('div', {}, h('b', {}, label), h('small', {}, sub)), h('span', {}, value, simulated ? h('em', { title: 'Simulated: nothing is billed' }, 'sim') : null));
  const credits = cfg.credits;
  const used = live ? credits.spent : credits.simulated;
  const left = Math.max(0, credits.total - used);
  const gamesLeft = Math.max(0, Math.floor(left / Math.max(0.01, typical)));
  const pct = (n) => `${Math.min(100, Math.max(0, (n / credits.total) * 100)).toFixed(1)}%`;

  const tierChips = chipGroup({
    items: Object.entries(cfg.tiers).map(([key, t]) => ({ key, label: t.label })),
    get: () => form.tier,
    set: (v) => {
      form.tier = v;
      paintCost();
    },
    label: 'Quality',
  });

  const coinRow = (label, sub, value) => h('div', { class: 'f-crow' }, h('div', {}, h('b', {}, label), h('small', {}, sub)), h('span', {}, value));

  refs.costCard.replaceChildren(
    h('div', { class: 'f-label' }, 'The bill', h('em', {}, 'in coins')),
    tierChips,
    h(
      'div',
      { class: 'f-crows' },
      coinRow(`Build · ${tier.label}`, tier.blurb, coinText(price)),
      coinRow('Label artwork', 'the first picture is included', draft.coins.art ? `${coinText(draft.coins.art)} (reprints)` : 'included'),
      coinRow('Preview', `${wallet.previewsLeft} of ${wallet.previewsPerWeek} free previews left this week`, draft.coins.preview ? coinText(draft.coins.preview) : 'free'),
      h('div', { class: 'f-crow total' }, h('div', {}, h('b', {}, 'To pay now'), h('small', {}, `${tier.minutes[0]}–${tier.minutes[1]} min to build · the coins come back if the build fails`)), h('span', {}, coinText(price))),
    ),
    h(
      'div',
      { class: 'f-wcard' },
      h('div', { class: 'f-wline' }, h('span', {}, 'Your wallet'), h('b', {}, coinText(wallet.balance))),
      h('div', { class: `f-wline${broke ? ' short' : ''}` }, h('span', {}, 'After this build'), h('b', {}, broke ? `${-after} coins short` : coinText(after))),
      broke ? h('button', { class: 'f-go f-getcoins', type: 'button', onclick: openWallet }, h('span', {}, 'Get coins')) : null,
    ),
    h(
      'details',
      { class: 'f-dev' },
      h('summary', {}, 'Cost to us · developer view'),
      h('div', { class: 'f-label' }, 'The bill in dollars', h('em', {}, live ? 'estimate' : 'simulated, nothing is billed')),
      h(
        'div',
        { class: 'f-crows' },
        row('Pitch', short(cfg.models.pitch), money(draft.cost.pitch), 'spent', draft.simulated),
        row('Label artwork', artReal ? `${cfg.art.model} · billed by OpenAI` : 'stand-in picture · OpenAI when keyed', draft.art.state === 'working' ? '…' : money(draft.cost.art), 'spent', !artReal),
        row('Director', `${short(cfg.models.director)} plans and reviews`, range(tier.split.director), 'est', !live),
        row('Builders', `${short(cfg.models.builder)} · up to ${tier.maxBuilders}`, range(tier.split.builders), 'est', !live),
        h('div', { class: 'f-crow total' }, h('div', {}, h('b', {}, 'Total'), h('small', {}, `against ${coinText(price)} charged`)), h('span', {}, range([lo, hi]))),
      ),
      h(
        'div',
        { class: 'f-credits' },
        h('div', { class: 'f-label' }, live ? `Claude credits · $${credits.total.toFixed(0)} a month` : `Demo Claude credits · $${credits.total.toFixed(0)} a month`, h('em', {}, live ? 'tracked by the forge, OpenAI not included' : 'simulated')),
        h(
          'div',
          { class: 'f-cbar', role: 'img', 'aria-label': `${money(left)} of ${money(credits.total)} left` },
          h('i', { class: 'used', style: `width:${pct(used)}` }),
          h('i', { class: 'this', style: `width:${pct(typical)}` }),
        ),
        h(
          'div',
          { class: 'f-cnote' },
          h('span', {}, `${money(left)} left this month`),
          h('span', {}, `about ${gamesLeft} more game${gamesLeft === 1 ? '' : 's'} this size`),
          live
            ? null
            : h('button', {
                class: 'f-link',
                type: 'button',
                onclick: async () => {
                  const r = await fetch('/api/forge/ledger/reset', { method: 'POST' });
                  if (r.ok) {
                    cfg.credits = await r.json();
                    paintCost();
                  }
                },
              }, 'reset'),
        ),
      ),
    ),
  );
  syncGo();
}

// ---------- build view ----------

function freshRun(id) {
  return { id, view: 'form', phase: 'plan', agents: new Map(), notes: '', logs: [], usage: null, cost: 0, startedAt: Date.now(), result: null, error: '' };
}

function renderBuild() {
  const steps = h('ol', { class: 'f-steps' }, PHASES.map(([key, label], i) => h('li', { 'data-key': key, 'data-i': i }, h('i', {}), label)));
  refs.steps = steps;
  refs.notes = h('div', { class: 'f-notes', 'aria-live': 'off' });
  refs.dState = h('span', { class: 'f-pill' }, 'thinking');
  refs.team = h('div', { class: 'f-team' });
  refs.log = h('div', { class: 'f-log', role: 'log' });
  refs.time = h('b', {}, '0:00');
  refs.cost = h('b', {}, money(0));
  refs.creditsLeft = h('b', { class: 'f-small' }, '…');
  refs.coinsHeld = h('b', {}, String(cfg.wallet.held));
  refs.bar = h('i', {});
  refs.tokens = h('div', { class: 'f-tokens' });
  const live = cfg.mode === 'live';

  const director = h(
    'section',
    { class: 'f-card f-director' },
    h('header', {}, h('div', { class: 'f-avatar d' }, 'D'), h('div', {}, h('b', {}, 'Director'), h('small', {}, short(cfg.models.director))), refs.dState),
    h('div', { class: 'f-label' }, 'Director’s notes'),
    refs.notes,
  );
  const team = h('section', { class: 'f-card' }, h('header', {}, h('div', { class: 'f-avatar b' }, 'B'), h('div', {}, h('b', {}, 'Builders'), h('small', {}, `${short(cfg.models.builder)} · in parallel`))), refs.team);
  const meters = h(
    'aside',
    { class: 'f-card f-meters' },
    h('div', { class: 'f-meter' }, h('small', {}, 'Elapsed'), refs.time),
    h('div', { class: 'f-meter' }, h('small', {}, 'Coins held'), refs.coinsHeld),
    h('div', { class: 'f-meter' }, h('small', {}, live ? 'Cost to us' : 'Cost to us (simulated)'), refs.cost, h('div', { class: 'f-meterbar' }, refs.bar)),
    h('div', { class: 'f-meter' }, h('small', {}, live ? 'Credits left' : 'Demo credits left'), refs.creditsLeft),
    refs.tokens,
    h('button', { class: 'f-cancel', type: 'button', onclick: cancelRun }, 'Cancel build'),
  );
  const logCard = h('section', { class: 'f-card f-logcard' }, h('div', { class: 'f-label' }, 'Activity'), refs.log);

  mount(
    h('div', { class: 'f-body' }, steps, h('div', { class: 'f-grid' }, director, team, meters, logCard), h('p', { class: 'f-hint' }, 'You can close this window. The build keeps going and the playtest runs while the forge page stays open.')),
  );

  // replay what we know
  paintPhase();
  refs.notes.textContent = S.notes;
  for (const a of S.agents.values()) paintAgent(a);
  for (const l of S.logs) paintLog(l, false);
  paintUsage();
  clearInterval(tick);
  tick = setInterval(() => {
    if (!refs.time?.isConnected) return clearInterval(tick);
    const s = Math.floor((Date.now() - S.startedAt) / 1000);
    refs.time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 500);
}

function paintPhase() {
  if (!refs.steps?.isConnected) return;
  const at = PHASE_INDEX[S.phase] ?? 0;
  for (const li of refs.steps.children) {
    const i = Number(li.dataset.i);
    li.classList.toggle('done', i < at);
    li.classList.toggle('on', i === at);
  }
}

function paintAgent(a) {
  if (!refs.team?.isConnected) return;
  if (a.id === 'director') {
    refs.dState.textContent = a.state === 'done' ? 'signed off' : 'thinking';
    refs.dState.dataset.state = a.state;
    return;
  }
  let el = refs.team.querySelector(`[data-id="${a.id}"]`);
  if (!el) {
    el = h('div', { class: 'f-agent', 'data-id': a.id }, h('div', { class: 'f-avatar b' }, a.id.replace('b', '')), h('div', { class: 'f-ainfo' }, h('b', {}), h('small', {}), h('div', { class: 'f-abar' }, h('i', {}))), h('span', { class: 'f-pill' }));
    refs.team.append(el);
  }
  el.dataset.state = a.state;
  el.querySelector('b').textContent = a.role || a.id;
  el.querySelector('small').textContent = a.state === 'done' && a.lines ? `${a.file} · ${a.lines} lines` : a.state === 'failed' ? a.detail || 'failed' : a.file || '';
  const kb = Math.max(0, a.chars || 0);
  const fill = a.state === 'done' ? 100 : a.state === 'queued' ? 0 : Math.min(94, 8 + Math.sqrt(kb) * 1.1);
  el.querySelector('.f-abar i').style.width = `${fill}%`;
  el.querySelector('.f-pill').textContent = { queued: 'waiting', working: kb ? `${(kb / 1000).toFixed(1)} kB` : 'starting', done: 'done', failed: 'failed' }[a.state] || a.state;
}

function paintLog(l, scroll = true) {
  if (!refs.log?.isConnected) return;
  const who = l.who === 'director' ? 'D' : /^b\d/.test(l.who) ? l.who.toUpperCase() : l.who === 'playtest' ? 'QA' : '·';
  refs.log.append(h('div', { class: `f-line lv-${l.level || 'info'}` }, h('b', {}, who), h('span', {}, l.text)));
  while (refs.log.children.length > 80) refs.log.firstChild.remove();
  if (scroll) refs.log.scrollTop = refs.log.scrollHeight;
}

function paintUsage() {
  if (!refs.cost?.isConnected) return;
  refs.cost.textContent = money(S.cost);
  if (refs.creditsLeft?.isConnected) {
    const c = S.creditsBefore || cfg.credits;
    refs.creditsLeft.textContent = money(Math.max(0, c.total - ((cfg.mode === 'live' ? c.spent : c.simulated) + S.cost)));
  }
  const cap = form?.budgetUsd ?? cfg.tiers[form?.tier]?.budgetUsd ?? 5;
  refs.bar.style.width = `${Math.min(100, (S.cost / cap) * 100)}%`;
  const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  refs.tokens.replaceChildren(
    ...Object.entries(S.usage || {}).map(([role, u]) =>
      h('div', { class: 'f-tok' }, h('b', {}, role === 'director' ? 'Director' : 'Builders'), h('small', {}, `${k(u.input + u.cacheRead + u.cacheWrite)} in · ${k(u.output)} out · ${money(u.cost)}`)),
    ),
  );
}

function onEvent(ev) {
  if (!S) return;
  if (ev.t && ev.t < S.startedAt) S.startedAt = ev.t; // a resumed run counts from its first event
  switch (ev.type) {
    case 'phase':
      S.phase = ev.phase;
      paintPhase();
      break;
    case 'plan':
      for (const f of ev.files) {
        const prev = S.agents.get(f.id) || {};
        const a = { ...prev, id: f.id, role: f.role, file: f.file, state: prev.state || 'queued', chars: prev.chars || 0 };
        S.agents.set(f.id, a);
        paintAgent(a);
      }
      break;
    case 'agent': {
      const prev = S.agents.get(ev.id) || {};
      const a = { ...prev, ...ev };
      S.agents.set(ev.id, a);
      paintAgent(a);
      break;
    }
    case 'notes':
    case 'say':
      S.notes = (S.notes + ev.text).slice(-2400);
      if (refs.notes?.isConnected) {
        refs.notes.textContent = S.notes;
        refs.notes.scrollTop = refs.notes.scrollHeight;
      }
      break;
    case 'log':
      S.logs.push(ev);
      if (S.logs.length > 120) S.logs.shift();
      paintLog(ev);
      break;
    case 'usage':
      S.cost = ev.cost;
      S.usage = ev.usage;
      paintUsage();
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
  if (kind === 'done') {
    S.view = 'done';
    S.result = ev;
    ui?.sfx?.power?.();
    if (host.hidden) ui?.toast?.(`Cartridge ready · ${ev.title}. Open the empty cartridge to insert it.`);
    else renderDone();
  } else if (kind === 'error') {
    S.view = 'error';
    S.error = ev.message;
    S.refunded = ev.refunded || 0;
    if (host.hidden) ui?.toast?.('The build failed. Open the forge for details.');
    else renderError(ev.message);
  } else {
    S = { view: 'form' };
    if (!host.hidden) renderForm();
    ui?.toast?.(ev.refunded ? `Build cancelled · ${coinText(ev.refunded)} returned` : 'Build cancelled');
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

// ---------- done / error ----------

function renderDone() {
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
  mount(
    h(
      'div',
      { class: 'f-body f-done' },
      h('div', { class: 'f-burst' }, '★'),
      h('small', { class: 'f-kicker' }, 'Cartridge ready'),
      h('h3', { class: 'f-donetitle' }, r.title),
      h('p', { class: 'f-donetag' }, r.tagline),
      h('div', { class: 'f-donemeta' }, r.genre ? h('span', {}, r.genre) : null, r.controls ? h('span', {}, r.controls) : null, h('span', {}, `${coinText(r.coins || 0)} spent · ${r.balance ?? cfg.wallet.balance} left`), h('span', { title: 'What it cost us' }, cfg.mode === 'live' ? `Cost to us ${money(r.cost)}` : `Cost to us ${money(r.cost)} (sim.)`)),
      h('div', { class: 'f-donebtns' }, h('button', { class: 'f-go', type: 'button', onclick: insert }, h('span', {}, 'Insert cartridge')), h('button', { class: 'f-ghost', type: 'button', onclick: () => { S = null; renderForm(); } }, 'Make another')),
    ),
  );
  setTimeout(() => host.querySelector('.f-go')?.focus(), 50);
}

function renderError(message) {
  mount(
    h(
      'div',
      { class: 'f-body f-error' },
      h('h3', {}, 'The build did not finish'),
      h('p', {}, message || 'Something went wrong.'),
      S?.refunded ? h('p', { class: 'f-refund' }, `Your ${coinText(S.refunded)} were returned to the wallet.`) : null,
      h('p', { class: 'f-hint' }, 'The files so far are kept in .forge/jobs/ for inspection.'),
      h('div', { class: 'f-donebtns' }, h('button', { class: 'f-go', type: 'button', onclick: () => { S = null; renderForm(); } }, h('span', {}, 'Back to the form'))),
    ),
  );
}

// ---------- wallet ----------

function setWallet(snapshot) {
  if (!snapshot) return;
  cfg.wallet = snapshot;
  const pill = host?.querySelector('.f-wallet');
  if (pill) {
    pill.querySelector('.f-bal b').textContent = String(snapshot.balance);
    pill.querySelector('.f-cw').textContent = snapshot.balance === 1 ? 'coin' : 'coins';
    pill.querySelector('.f-name').textContent = snapshot.account?.name || 'Player 1';
    const av = pill.querySelector('.avatar');
    if (av && snapshot.account) {
      const [c1, c2] = AVATARS[snapshot.account.avatar] || AVATARS[0];
      av.style.setProperty('--a1', c1);
      av.style.setProperty('--a2', c2);
    }
  }
  refs.syncSummary?.();
  if (refs.coinsHeld?.isConnected) refs.coinsHeld.textContent = String(snapshot.held);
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
