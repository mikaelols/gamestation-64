// The two dialogs of the shelf: Achievements (the star) and Settings (the gear).
// Loaded the first time either button is pressed, so the opening of the page never pays for them.

import { forGame, TIERS } from './achievements.js';
import { STAR, coin } from './coin.js';
import { canSave, loadAll, setPicture, urlFor } from './labelstore.js';
import { drawFrontLabel, loadLabelImage, LABEL_PX } from './label.js';

const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';

function el(tag, className, children = [], attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of [].concat(children)) node.append(c);
  return node;
}

/**
 * A modal dialog: Esc, the close button and a click on the dim backdrop all close it; Tab stays
 * inside it; focus goes back to what opened it. Returns `close`.
 */
function dialog({ title, sub, body, onClose }) {
  const opener = document.activeElement;
  const close = el('button', 'sheet-close', [], { type: 'button', 'aria-label': 'Close' });
  close.innerHTML = CLOSE;
  const heading = el('h2', '', title, { id: 'sheet-title' });
  const head = el('div', 'sheet-head', [heading, ...(sub ? [el('span', 'sub', sub)] : []), close]);
  const content = el('div', 'sheet-body', body);
  const sheet = el('div', 'sheet', [head, content], { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' });
  const modal = el('div', 'modal', sheet);
  document.body.append(modal);

  let closed = false;
  const shut = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    modal.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    onClose?.();
  };
  function onKey(ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      shut();
      return;
    }
    if (ev.key !== 'Tab') return;
    const items = [...sheet.querySelectorAll('button:not(:disabled), select, input, [href], [tabindex]:not([tabindex="-1"])')].filter(
      (n) => n.offsetParent !== null || n === document.activeElement,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (ev.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) {
      ev.preventDefault();
      first.focus();
    }
  }
  document.addEventListener('keydown', onKey, true);
  close.addEventListener('click', shut);
  modal.addEventListener('pointerdown', (ev) => {
    if (ev.target === modal) shut();
  });
  close.focus({ preventScroll: true });
  return shut;
}

const when = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- achievements ----------

/** The achievements of one game (the star on the shelf). */
export function openAchievements({ game, onClose } = {}) {
  const snap = forGame(game);
  // earned first (newest on top), then the ones counting up, then the rest, then the secrets
  const order = (a) => (a.at ? 0 : a.goal && a.have ? 1 : a.secret ? 3 : 2);
  const sorted = snap.items.slice().sort((a, b) => order(a) - order(b) || (a.at && b.at ? b.at - a.at : 0));

  const item = (a) => {
    const hidden = a.secret && !a.at;
    const tier = TIERS[a.tier];
    const li = el('li', `ach ${a.at ? 'done' : 'locked'}${hidden ? ' hidden' : ''} t-${hidden ? 'secret' : a.tier}`);
    const words = el('div', 'words', [
      el('b', '', hidden ? 'Secret achievement' : a.title),
      el('span', '', hidden ? 'Keep playing to find it.' : a.text),
    ]);
    if (a.at) {
      words.append(el('small', '', `Earned ${when(a.at)}${a.secret ? ' · Secret' : ''}`));
    } else if (a.goal) {
      const bar = el('div', 'mini', el('i'), { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(a.goal), 'aria-valuenow': String(a.have) });
      bar.style.setProperty('--p', `${(a.have / a.goal) * 100}%`);
      words.append(bar, el('small', '', `${a.have.toLocaleString()} / ${a.goal.toLocaleString()}`));
    }
    const side = hidden
      ? el('div', 'side', el('em', 'chip', '???'))
      : el('div', 'side', [el('em', 'chip', tier.name), el('small', 'pts', `${a.points} pts`)]);
    li.append(coin(hidden ? 'secret' : a.tier, { question: hidden }), words, side);
    return li;
  };

  const body = [];
  if (snap.total) {
    const bar = el('div', 'trophy-bar', el('i'), { role: 'progressbar', 'aria-label': 'Achievements earned', 'aria-valuemin': '0', 'aria-valuemax': String(snap.total), 'aria-valuenow': String(snap.done) });
    bar.style.setProperty('--done', `${Math.round((snap.done / snap.total) * 100)}%`);
    const tiers = el(
      'div',
      'ach-tiers',
      Object.entries(TIERS).map(([k, t]) => el('span', `t-${k}`, [el('i'), `${t.name} ${snap.tiers[k].done}/${snap.tiers[k].total}`])),
    );
    const head = el('div', 'ach-summary', [
      el('div', 'ach-game', [el('b', '', game.title), el('span', 'pts', `${snap.points} / ${snap.maxPoints} pts`)]),
      bar,
      tiers,
    ]);
    if (snap.complete) head.prepend(el('div', 'ach-complete', [coin('gold'), el('span', '', 'Cartridge complete')]));

    const list = el('ul', 'ach-list');
    let filter = 'all';
    const paint = () => {
      const shown = sorted.filter((a) => filter === 'all' || (filter === 'done' ? a.at : !a.at));
      list.replaceChildren(...(shown.length ? shown.map(item) : [el('li', 'ach-none', filter === 'done' ? 'Nothing earned yet. Press start and go get one.' : 'You have earned them all.')]));
    };
    const filters = el('div', 'ach-filters', [], { role: 'group', 'aria-label': 'Show' });
    for (const [k, label] of [['all', 'All'], ['done', 'Earned'], ['todo', 'To go']]) {
      const b = el('button', '', label, { type: 'button', 'aria-pressed': String(k === filter) });
      b.addEventListener('click', () => {
        filter = k;
        for (const x of filters.children) x.setAttribute('aria-pressed', String(x === b));
        paint();
      });
      filters.append(b);
    }
    paint();
    body.push(head, filters, list);
  } else {
    body.push(
      el('div', 'ach-empty', [
        el('span', 'big'),
        el('p', '', `${game.title} has no achievements yet.`),
        el('p', 'note', 'Each game has its own, and they show up here as you earn them.'),
      ]),
    );
    body[0].firstChild.innerHTML = STAR;
  }

  return dialog({ title: 'Achievements', sub: snap.total ? `${snap.done} / ${snap.total}` : game.title, body, onClose });
}

// ---------- settings ----------

/** Cut a picture to the label's proportions (what the cartridge does anyway) so it is small to keep. */
async function normalise(file, w, h, type) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadLabelImage(url);
    if (!img) throw new Error('That file is not a picture the browser can read.');
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d');
    const s = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) throw new Error('The picture could not be converted.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * @param {object} opts
 * @param {object[]} opts.games     the shelf's games (their `label` / `labelMask` are the live values)
 * @param {string}   opts.slug      the game to start on
 * @param {(slug: string, which: 'label'|'mask', url: string) => void} opts.onChange  a picture was added or removed ('' = removed)
 */
export async function openSettings({ games, slug, onChange, onClose }) {
  const list = games.filter((g) => g.status !== 'blank');
  const saving = await canSave();
  const saved = await loadAll();
  let game = list.find((g) => g.slug === slug) || list[0];

  const select = el('select', 'select', list.map((g) => el('option', '', g.title, { value: g.slug })), { id: 'set-game' });
  select.value = game?.slug || '';

  const canvas = Object.assign(document.createElement('canvas'), { width: LABEL_PX.w, height: LABEL_PX.h });
  const preview = el('div', 'label-preview', canvas);
  const legend = el('p', 'note');
  const message = el('p', 'warn');
  message.hidden = true;
  const say = (text) => {
    message.textContent = text || '';
    message.hidden = !text;
  };

  /** One picture slot: a title, help, the upload button and a reset button. */
  const slot = (which, name, help) => {
    const state = el('em', 'off', 'Not set');
    const input = el('input', 'visually-hidden', [], { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif,image/gif', id: `set-${which}` });
    const pick = el('span', 'btn primary', 'Choose picture');
    const label = el('label', 'file-pick', [input, pick]);
    const reset = el('button', 'btn', 'Reset', { type: 'button' });
    const root = el('div', 'pic', [el('div', 'what', [name, state]), el('p', 'help', help), el('div', 'row', [label, reset])]);
    if (!saving) {
      input.disabled = true;
      pick.style.opacity = '0.4';
    }
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file || !game) return;
      say('');
      if (!/^image\//.test(file.type)) return say('Pick an image file (PNG, JPG, WebP).');
      if (file.size > 20 * 1024 * 1024) return say('That picture is over 20 MB. Pick a smaller one.');
      try {
        const blob =
          which === 'label' ? await normalise(file, LABEL_PX.w * 2, LABEL_PX.h * 2, 'image/webp') : await normalise(file, LABEL_PX.w, LABEL_PX.h, 'image/png');
        const next = await setPicture(game.slug, which, blob);
        saved[game.slug] = next;
        onChange(game.slug, which, urlFor(game.slug, which, blob));
        await refresh();
      } catch (err) {
        say(err?.message || 'The picture could not be saved.');
      }
    });
    reset.addEventListener('click', async () => {
      if (!game) return;
      say('');
      try {
        const next = await setPicture(game.slug, which, null);
        if (next.label || next.mask) saved[game.slug] = next;
        else delete saved[game.slug];
        onChange(game.slug, which, urlFor(game.slug, which, null));
        await refresh();
      } catch (err) {
        say(err?.message || 'The picture could not be reset.');
      }
    });
    return { root, state, reset };
  };

  const front = slot('label', 'Front label', 'Replaces the label on the cartridge. Cropped to fit the 1024 × 522 label, so make it that size or the same proportions.');
  const mask = slot(
    'mask',
    'Shine mask',
    'A black and white picture, the same size as the label. Paint white where the label should be shiny, like foil, and black where it should stay matte. Grey is in between.',
  );

  let token = 0;
  async function refresh() {
    const mine = saved[game?.slug] || {};
    front.state.textContent = mine.label ? 'Your picture' : game?.defaultLabel ? 'From the game folder' : 'Made by the shelf';
    front.state.className = mine.label || game?.defaultLabel ? '' : 'off';
    front.reset.disabled = !mine.label;
    mask.state.textContent = mine.mask ? 'Your picture' : game?.defaultMask ? 'From the game folder' : 'Not set';
    mask.state.className = mine.mask || game?.defaultMask ? '' : 'off';
    mask.reset.disabled = !mine.mask;
    await paint();
  }

  async function paint() {
    if (!game) return;
    const mine = ++token;
    const [img, maskImg] = await Promise.all([game.label ? loadLabelImage(game.label) : null, game.labelMask ? loadLabelImage(game.labelMask) : null]);
    if (mine !== token) return;
    drawFrontLabel(canvas, game, img);
    legend.textContent = maskImg ? 'The blue glow in the preview is the shiny part.' : 'This is the label as it is on the cartridge.';
    if (!maskImg) return;
    // show the shiny part as a glow over the label
    const { w, h } = LABEL_PX;
    const tmp = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#000';
    tctx.fillRect(0, 0, w, h);
    const s = Math.max(w / maskImg.width, h / maskImg.height);
    tctx.drawImage(maskImg, (w - maskImg.width * s) / 2, (h - maskImg.height * s) / 2, maskImg.width * s, maskImg.height * s);
    const px = tctx.getImageData(0, 0, w, h);
    const d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      const m = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
      d[i] = 110;
      d[i + 1] = 225;
      d[i + 2] = 255;
      d[i + 3] = Math.round(m * 150);
    }
    tctx.putImageData(px, 0, 0);
    canvas.getContext('2d').drawImage(tmp, 0, 0);
  }

  select.addEventListener('change', () => {
    game = list.find((g) => g.slug === select.value) || game;
    say('');
    refresh();
  });

  const body = [
    el('h3', '', 'Cartridge labels'),
    el('div', 'field', [el('label', '', 'Game', { for: 'set-game' }), select]),
    preview,
    legend,
    ...(saving ? [] : [el('p', 'warn', 'This browser will not let the shelf keep pictures (a private window, perhaps), so they cannot be saved here.')]),
    message,
    front.root,
    mask.root,
    el(
      'p',
      'note',
      'Pictures you add are kept in this browser only. To give every visitor the same art, put label.png and label-mask.png in the game’s folder.',
    ),
  ];
  const shut = dialog({ title: 'Settings', body, onClose });
  refresh();
  return shut;
}
