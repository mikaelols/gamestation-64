// The stylesheet (and the fonts it declares) is linked from index.html, not imported here, so the
// browser fetches it while this script is still downloading and the page never shows unstyled.

import { Color } from 'three';
import games, { roomImage } from 'virtual:games';
import config from './config.js';
import { Stage } from './scene.js';
import { CART } from './cartridge.js';
import { ensureFonts, loadLateFonts, gameColors, playersText } from './label.js';
import { sfx } from './audio.js';
import { bindInput } from './input.js';
import { initRoom } from './background.js';
import { paintAvatar } from './account.js';
import { applyOverrides } from './labelstore.js';
import { onUnlock, onProgress, onComplete, unlockFromGame, progressFromGame, forGame } from './achievements.js';
import { initPopups, showUnlock, showProgress, showComplete } from './popups.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const body = document.body;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Run something when the browser has nothing better to do, so it never competes with the opening. */
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300));

/** Show the page: fade out the splash screen from index.html and let the shelf appear. */
function reveal(...extra) {
  body.classList.add('ready', ...extra);
  setTimeout(() => $('boot')?.remove(), 1000);
}
const pad2 = (n) => String(n).padStart(2, '0');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches; // a phone or tablet
/** Set the words on a HUD button. (On phones the button shows an icon; the words are for screen readers.) */
const setLabel = (btn, text) => {
  const lbl = btn.querySelector('.lbl');
  if (lbl) lbl.textContent = text;
  else btn.textContent = text;
};

// Fullscreen: Safari on iPhone has none at all, and older iPads only the webkit-prefixed one.
const fsEnabled = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const fsExit = () => (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
const fsEnter = (el) => (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
const LAST_KEY = 'gs64:last';

const els = {
  canvas: $('stage'),
  info: $('info'),
  chips: $('chips'),
  title: $('title'),
  tagline: $('tagline'),
  play: $('btn-play'),
  playLabel: $('play-label'),
  counter: $('counter'),
  prev: $('btn-prev'),
  next: $('btn-next'),
  flip: $('btn-flip'),
  sound: $('btn-sound'),
  list: $('game-list'),
  deck: $('deck'),
  player: $('player'),
  eject: $('btn-eject'),
  full: $('btn-full'),
  toast: $('toast'),
  empty: $('empty'),
  account: $('btn-account'),
  settings: $('btn-settings'),
  trophies: $('btn-trophies'),
  trophyCount: $('trophy-count'),
  pops: $('ach-pops'),
};

const state = {
  busy: false, // a launch or eject animation is running
  playing: false,
  lastInput: performance.now(),
  nextAttract: 0,
  attractDir: 1,
  attracting: false,
};

let stage = null;
let frame = null; // the game's iframe while playing
let playing = null; // the game that iframe belongs to
let toastTimer = 0;
let escTimer = 0;

// ---------- small helpers ----------

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2400);
}

function slugFromHash() {
  const m = location.hash.match(/^#\/([^/]+)/);
  if (!m) return '';
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return '';
  }
}

function indexOfSlug(slug) {
  slug = config.renamedGames?.[slug] || slug; // an old link or a game picked last under its old name
  return games.findIndex((g) => g.slug === slug);
}

/** Dark or white text, whichever reads better on a game's two colours. */
function readableOn(c1, c2) {
  const lum = (c) => {
    const { r, g, b } = new Color(c); // linear RGB
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return (lum(c1) + lum(c2)) / 2 > 0.3 ? '#16112e' : '#ffffff';
}

function nudge(button) {
  button.classList.add('nudge');
  setTimeout(() => button.classList.remove('nudge'), 150);
}

function noteActivity() {
  state.lastInput = performance.now();
}

// ---------- selected game panel ----------

function showGame(index, dir = 1) {
  const game = games[index];
  const [c1, c2] = gameColors(game);
  root.style.setProperty('--accent', c1);
  root.style.setProperty('--accent2', c2);
  root.style.setProperty('--on-accent', readableOn(c1, c2));
  stage.setAccent(c1, c2);

  els.counter.textContent = `${pad2(index + 1)} / ${pad2(games.length)}`;
  paintTrophies(game);
  els.title.textContent = game.title;
  els.tagline.textContent = game.tagline || game.description || '';

  const playable = game.status === 'playable';
  const blank = game.status === 'blank';
  const chips = [];
  if (blank) chips.push(['Empty', 'soon']);
  else if (!playable) chips.push(['Coming soon', 'soon']);
  if (game.genre) chips.push([game.genre]);
  if (game.players) chips.push([playersText(game.players)]);
  if (game.year) chips.push([game.year]);
  els.chips.replaceChildren(
    ...chips.map(([text, cls]) => {
      const el = document.createElement('span');
      el.className = `chip${cls ? ` ${cls}` : ''}`;
      el.textContent = text;
      return el;
    }),
  );

  els.play.classList.toggle('soon', !playable && !blank);
  els.playLabel.textContent = blank ? 'Create a game' : playable ? 'Press start' : 'Coming soon';
  els.play.setAttribute(
    'aria-label',
    blank ? 'Open the Cartridge Forge to create a game' : playable ? `Play ${game.title}` : `${game.title} is coming soon`,
  );
  setLabel(els.flip, 'Flip');

  // replay the slide-in, from the side the roll is moving toward
  els.info.style.setProperty('--dir', String(dir || 1));
  els.info.classList.remove('swap');
  void els.info.offsetWidth;
  els.info.classList.add('swap');

  if (!stage.wrap) {
    els.prev.disabled = index === 0;
    els.next.disabled = index === games.length - 1;
  }

  [...els.list.children].forEach((a, i) => {
    if (i === index) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });

  // keep the address bar and "last picked" in step with the shelf
  history.replaceState(history.state, '', `#/${encodeURIComponent(game.slug)}`);
  if (config.rememberLastGame) {
    try {
      localStorage.setItem(LAST_KEY, game.slug);
    } catch {
      /* ignore */
    }
  }
}

// ---------- actions ----------

function step(dir) {
  if (state.busy || state.playing) return;
  noteActivity();
  if (!stage.step(dir)) sfx.tick();
  nudge(dir < 0 ? els.prev : els.next);
}

function flip() {
  if (state.busy || state.playing) return;
  noteActivity();
  const back = stage.flip();
  sfx.flip();
  setLabel(els.flip, back ? 'Front' : 'Flip');
}

function toggleSound() {
  sfx.setMuted(!sfx.muted);
  syncSound();
}

function syncSound() {
  setLabel(els.sound, sfx.muted ? 'Sound off' : 'Sound on');
  els.sound.setAttribute('aria-pressed', String(!sfx.muted));
}

function party() {
  const on = body.classList.toggle('party');
  stage.spinAll();
  sfx.cheat();
  toast(on ? 'Cheat activated · Disco room' : 'Cheat off');
}

/** Sizes that depend on where the 3D camera puts the cartridges. */
function layout() {
  stage.resize();
  const h = stage.height;
  const toPx = (worldY) => (0.5 - (worldY - stage.camY) / stage.visH) * h;
  root.style.setProperty('--arrow-top', `${Math.round(toPx(0))}px`);
  root.style.setProperty('--info-top', `${Math.round(toPx(-CART.H / 2 - 0.44))}px`);
  root.style.setProperty('--slot-w', `${Math.round(stage.cartPx() * 1.08)}px`);
  // An inserted cart stops with a bit less than half of it inside the deck.
  const deckTop = h - els.deck.offsetHeight;
  stage.setDropTarget(stage.screenYToWorld(deckTop) + 0.12);
}

// ---------- account chip (local dev server only) ----------

/** Who is signed in and how many coins they have. The profile and wallet live in the forge (dev server). */
function paintAccount(snap) {
  if (!snap?.account) return;
  paintAvatar($('acct-avatar'), snap.account.avatar);
  $('acct-name').textContent = snap.account.name;
  $('acct-coins').textContent = String(snap.balance);
  els.account.hidden = false;
  els.account.title = `${snap.account.name} is signed in · ${snap.balance} coins`;
}

async function initAccount() {
  if (!import.meta.env.DEV) return;
  window.addEventListener('gs64:wallet', (ev) => paintAccount(ev.detail));
  els.account.addEventListener('click', () => {
    if (state.busy || state.playing) return;
    openForgeDashboard('wallet');
  });
  try {
    const res = await fetch('/api/forge/wallet', { cache: 'no-store' });
    if (res.ok) paintAccount(await res.json());
  } catch {
    /* no forge here: the chip stays hidden */
  }
}

// ---------- achievements and settings ----------

/** The star belongs to the selected game: only a playable game has one, and it counts what was earned. */
function paintTrophies(game = games[stage?.index]) {
  if (!game) return;
  els.trophies.hidden = game.status !== 'playable';
  const { done, complete } = forGame(game);
  els.trophyCount.textContent = done ? String(done) : '';
  els.trophies.classList.toggle('complete', complete);
  els.trophies.title = `Achievements · ${game.title}`;
  els.trophies.setAttribute('aria-label', `Achievements for ${game.title}`);
}

/** Open one of the dialogs (loaded on first use). The shelf ignores keys and pointers meanwhile. */
async function openPanel(name, options = {}) {
  if (state.busy || state.playing) return;
  noteActivity();
  state.busy = true;
  sfx.tick();
  try {
    const panels = await import('./panels.js');
    await panels[name]({
      ...options,
      onClose: () => {
        state.busy = false;
        noteActivity();
        paintTrophies();
      },
    });
  } catch (err) {
    console.error('The dialog could not be opened.', err);
    state.busy = false;
    toast('That could not be opened');
  }
}

/** A picture was added to, or removed from, a cartridge's label (from the settings dialog). */
function labelChanged(slug, which, url) {
  const i = indexOfSlug(slug);
  if (i < 0) return;
  const game = games[i];
  const cart = stage.carts[i];
  if (which === 'label') {
    cart.setLabel(url || game.defaultLabel || '');
  } else {
    cart.setMask(url || game.defaultMask || '');
  }
  stage.current.pop.v += 5;
}

function initAchievements() {
  paintTrophies();
  initPopups(els.pops);
  onUnlock((a) => {
    paintTrophies();
    els.trophies.classList.remove('pulse');
    void els.trophies.offsetWidth;
    els.trophies.classList.add('pulse');
    // over the game while it is played; on the shelf (a game that reports late) as a toast
    if (state.playing) showUnlock(a);
    else toast(`${a.title} · ${a.game}`);
    sfx.achieve(a.secret ? 'secret' : a.tier);
  });
  onProgress((p) => {
    if (!state.playing) return;
    showProgress(p);
    sfx.progress();
  });
  onComplete((c) => {
    paintTrophies();
    if (!state.playing) return;
    showComplete(c);
    setTimeout(() => sfx.complete(), 1400);
  });
  // A game can award one itself (see the README): it posts a message to the page that embeds it.
  window.addEventListener('message', (ev) => {
    if (!frame || !playing || ev.source !== frame.contentWindow) return;
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'gs64:achievement') unlockFromGame(playing, msg);
    else if (msg.type === 'gs64:progress') progressFromGame(playing, msg);
  });
}

// ---------- launch / eject ----------

function startEscHold() {
  if (escTimer || !state.playing || state.busy) return;
  els.eject.classList.add('holding');
  escTimer = setTimeout(() => {
    cancelEscHold();
    eject();
  }, 700);
}

function cancelEscHold() {
  clearTimeout(escTimer);
  escTimer = 0;
  els.eject.classList.remove('holding');
}

function mountFrame(game) {
  // A fresh iframe per launch keeps the browser's Back button tied to "eject".
  frame = document.createElement('iframe');
  frame.title = game.title;
  frame.allow = 'fullscreen; gamepad; autoplay; accelerometer; gyroscope';
  frame.allowFullscreen = true;
  frame.addEventListener('load', () => {
    try {
      const win = frame.contentWindow;
      // Same-origin games: holding Esc ejects (a tap is left for the game's own menus).
      win.addEventListener('keydown', (ev) => ev.key === 'Escape' && !ev.repeat && startEscHold(), true);
      win.addEventListener('keyup', (ev) => ev.key === 'Escape' && cancelEscHold(), true);
      win.focus();
    } catch {
      /* cross-origin game: the Eject button and browser Back still work */
    }
  });
  playing = game;
  frame.src = game.url;
  els.player.prepend(frame);
  els.player.hidden = false;
  els.player.classList.add('fresh');
  setTimeout(() => els.player.classList.remove('fresh'), 3400);
}

/** The empty cartridge opens the Cartridge Forge (src/forge.js), a game-creation dashboard. */
async function openForgeDashboard(view) {
  state.busy = true; // the shelf ignores keys and pointers while the dashboard is open
  stage.current.pop.v += 8;
  sfx.tick();
  try {
    const { openForge } = await import('./forge.js');
    openForge({
      sfx,
      toast,
      view,
      games, // for "see games made in this look"
      onClose: () => {
        state.busy = false;
        noteActivity();
      },
    });
  } catch (err) {
    console.error('The forge could not be opened.', err);
    state.busy = false;
    toast('The forge is only available on the local dev server');
  }
}

async function launch() {
  if (state.busy || state.playing) return;
  noteActivity();
  const game = games[stage.index];
  if (game.status === 'blank') {
    openForgeDashboard();
    return;
  }
  if (game.status !== 'playable') {
    stage.deny();
    sfx.deny();
    toast('Coming soon · still in the workshop');
    return;
  }

  state.busy = true;
  layout();
  stage.setHover(-1);
  stage.setPress(false);
  body.classList.add('launching');
  sfx.tick();
  await wait(reducedMotion ? 60 : 260);

  stage.setLaunch(true); // the cartridge drops into the port
  await wait(330);
  sfx.insert();
  body.classList.add('power-on');
  await wait(520);

  sfx.power();
  body.classList.add('crt-on');
  await wait(580);

  if (game.launch === 'navigate') {
    location.href = game.url;
    return;
  }

  mountFrame(game);
  history.pushState({ playing: game.slug }, '', `#/${encodeURIComponent(game.slug)}/play`);
  state.playing = true;
  await wait(280);
  body.classList.add('crt-reveal');
  state.busy = false;
}

async function eject({ fromHistory = false } = {}) {
  if (!state.playing || state.busy) return;
  state.busy = true;
  cancelEscHold();
  els.eject.style.removeProperty('--hold');
  if (fsElement()) await Promise.resolve(fsExit()).catch(() => {});

  body.classList.remove('crt-reveal', 'crt-on');
  body.classList.add('crt-off');
  sfx.eject();
  await wait(390);

  frame?.remove();
  frame = null;
  playing = null;
  els.player.hidden = true;
  state.playing = false;
  stage.setLaunch(false); // the cartridge pops back out
  body.classList.remove('power-on');
  await wait(140);
  body.classList.remove('crt-off', 'launching');

  if (!fromHistory && /\/play$/.test(location.hash)) history.back();
  noteActivity();
  state.busy = false;
}

/** Put everything back if the page is restored mid-launch (e.g. browser Back from a full-page game). */
function resetLaunch() {
  frame?.remove();
  frame = null;
  playing = null;
  els.player.hidden = true;
  state.playing = false;
  state.busy = false;
  stage.setLaunch(false);
  body.classList.remove('launching', 'power-on', 'crt-on', 'crt-reveal', 'crt-off');
}

// ---------- attract mode ----------

function attract(now) {
  // A zero for either setting switches attract mode off (a zero interval would otherwise step every frame).
  if (!(config.attractAfter > 0) || !(config.attractEvery > 0)) return;
  if (games.length < 2 || state.busy || state.playing || stage.dragging) return;
  if (now - state.lastInput < config.attractAfter * 1000 || now < state.nextAttract) return;
  state.nextAttract = now + config.attractEvery * 1000;
  state.attracting = true;
  if (!stage.step(state.attractDir)) {
    state.attractDir *= -1;
    stage.step(state.attractDir);
  }
  state.attracting = false;
}

// ---------- boot ----------

async function boot() {
  document.title = `${config.title} ${config.titleAccent}`.trim();
  $('logo-img').alt = document.title; // the visible logo is an image (public/logo.webp)

  const room = initRoom(roomImage); // starts fetching the photo at once
  const fonts = ensureFonts(games); // ...and the fonts the first screen needs, in parallel

  if (!games.length) {
    els.empty.hidden = false;
    reveal('is-empty');
    return;
  }

  /** The plain list of games (screen readers, and the fallback without WebGL). */
  const buildGameList = () => {
    for (const game of games) {
      const a = document.createElement('a');
      const playable = game.status === 'playable';
      const [c1, c2] = gameColors(game);
      a.href = playable ? game.url : `#/${encodeURIComponent(game.slug)}`;
      a.textContent = playable ? game.title : game.status === 'blank' ? 'Empty cartridge (create a game)' : `${game.title} (coming soon)`;
      a.style.setProperty('--c1', c1);
      a.style.setProperty('--c2', c2);
      els.list.append(a);
    }
  };

  // Label pictures the player uploaded, and the folders' label-mask files: onto the games before
  // the cartridges are drawn. Never holds up the page for long.
  try {
    await Promise.race([applyOverrides(games), wait(1500)]);
  } catch {
    /* the shelf works without them */
  }

  try {
    stage = new Stage(els.canvas, games, { reducedMotion });
  } catch (err) {
    console.error('3D shelf unavailable, showing the plain list instead.', err);
    buildGameList();
    reveal('no-webgl');
    return;
  }

  if (import.meta.env.DEV) window.__stage = stage; // dev only: lets you poke at the 3D scene from the console
  syncSound();
  await fonts; // the labels are drawn with these

  // start on the linked game, else the one picked last time (if enabled), else the default
  let start = indexOfSlug(slugFromHash());
  if (start < 0 && config.rememberLastGame) {
    try {
      start = indexOfSlug(localStorage.getItem(LAST_KEY) || '');
    } catch {
      start = -1;
    }
  }
  if (start < 0) start = indexOfSlug(config.defaultGame || '');
  stage.select(Math.max(0, start), true);
  layout();
  showGame(stage.index, 1);

  // A game the forge just pressed: the page was reloaded onto its cartridge.
  try {
    const raw = sessionStorage.getItem('gs64:fresh');
    if (raw) {
      sessionStorage.removeItem('gs64:fresh');
      const fresh = JSON.parse(raw);
      setTimeout(() => {
        stage.current.pop.v += 10;
        sfx.power();
        toast(`New cartridge · ${fresh.title}`);
      }, 700);
    }
  } catch {
    /* ignore */
  }

  stage.onSelect = (index, dir) => {
    showGame(index, dir);
    if (!state.attracting) sfx.step();
  };

  const input = bindInput({
    canvas: els.canvas,
    stage,
    isLocked: () => state.busy,
    isPlaying: () => state.playing,
    actions: {
      left: () => step(-1),
      right: () => step(1),
      launch,
      flip,
      mute: toggleSound,
      back: () => eject(),
      activity: noteActivity,
      konami: party,
      selectIndex: (i) => {
        noteActivity();
        stage.select(i < 0 ? games.length - 1 : i);
      },
      ejectHold: (k) => els.eject.style.setProperty('--hold', String(k)),
    },
  });

  // buttons (blur after a mouse click so Enter goes back to "start", not the button)
  const onClick = (el, fn) =>
    el.addEventListener('click', (ev) => {
      fn();
      if (ev.detail > 0) el.blur();
    });
  onClick(els.prev, () => step(-1));
  onClick(els.next, () => step(1));
  onClick(els.play, launch);
  onClick(els.flip, flip);
  onClick(els.sound, toggleSound);
  onClick(els.eject, () => eject());
  onClick(els.trophies, () => openPanel('openAchievements', { game: games[stage.index] }));
  onClick(els.settings, () => openPanel('openSettings', { games, slug: games[stage.index]?.slug, onChange: labelChanged }));
  els.full.hidden = !fsEnabled(); // no point offering it where the browser cannot do it
  onClick(els.full, () => {
    if (fsElement()) fsExit()?.catch?.(() => {});
    else fsEnter(els.player)?.catch?.(() => {});
  });

  // Phones only let a page make sound after a tap. Wake the audio on the first one, so the very
  // first click on the shelf is heard (iOS needs this to happen on touchend or click).
  const unlockAudio = () => {
    sfx.unlock();
    for (const type of ['touchend', 'click', 'keydown']) window.removeEventListener(type, unlockAudio, true);
  };
  for (const type of ['touchend', 'click', 'keydown']) window.addEventListener(type, unlockAudio, { capture: true, passive: true });

  window.addEventListener('resize', layout);
  window.addEventListener('popstate', () => {
    if (state.playing) {
      if (!/\/play$/.test(location.hash)) eject({ fromHistory: true });
      return;
    }
    const i = indexOfSlug(slugFromHash());
    if (i >= 0 && !state.busy) stage.select(i);
  });
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) resetLaunch();
  });

  let lastDrawn = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    input.pollGamepad(now);
    if (state.playing && !state.busy) return; // the game gets the GPU to itself
    // On a phone, once nobody has touched it for a few seconds, draw 30 frames a second instead of
    // 60 to 120. The shelf only drifts then, and the battery lasts longer. Any touch, or the
    // shelf rolling, brings the full frame rate straight back.
    if (touch && !state.busy && !stage.dragging && now - state.lastInput > 3000 && now - lastDrawn < 30) {
      const rolling = Math.abs(stage.pos.v) > 0.02 || Math.abs(stage.target - stage.pos.x) > 0.002;
      if (!rolling) return;
    }
    lastDrawn = now;
    attract(now);
    stage.frame(now);
    room.update(stage.tiltY.x, stage.tiltX.x);
  }
  // Bring the shelf in together with the room photo, rather than over an empty backdrop, and only
  // once the 3D scene is warm (labels drawn, textures uploaded, shaders compiled) so the opening
  // animation does not stutter. If the photo is slow (3 s), go ahead anyway and let it fade in.
  await Promise.all([Promise.race([room.loaded, wait(3000)]), stage.prepare()]);
  requestAnimationFrame((now) => {
    reveal();
    loop(now);
    // None of this is needed to open the page, so it waits until the browser is idle.
    idle(() => {
      buildGameList();
      els.list.children[stage.index]?.setAttribute('aria-current', 'true');
      initAccount();
      initAchievements();
      loadLateFonts();
      stage.current.ensureBack(); // so the first flip has no hitch
    });
  });
}

boot().catch((err) => {
  // Never leave the splash screen up for good if something goes wrong.
  console.error('The shelf failed to start.', err);
  reveal();
});
