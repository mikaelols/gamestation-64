// Vikersund GP mods: the shared base.
//
// Vikersund GP is only here as a built bundle (assets/index-*.js), so its extra features live in this folder as plain
// readable scripts that hook into the running game instead of being compiled into it:
//
//   vgp.js            this file: finds the game, storage, texts in two languages, dialogs, keys, a per-frame hook,
//                     and the start-up screen that stays until the menu is whole
//   sponsors.js       the one list of sponsors (name, logo, colours)
//   achievements.js   which achievements a jump earns, kept in the browser (and reported to the Gamestation shelf)
//   gate.js           the starting gate: lower it for a gate compensation bonus
//   record-replay.js  a moving hill record, and a slow-motion replay when it is beaten
//   cosmetics.js      the locker's catalogue: bib number, skis, suit and helmet styles, and what unlocks them
//   jumper-kit.js     paints those onto the jumper
//   jumper-models.js  gives the jumper modelled shapes (skis, bindings, boots, body, helmet) made in Blender
//   changing-room.js  the room he stands in while the locker is open
//   menu.js           the Achievements and Locker buttons in the main menu, and their screens
//   sponsor-boards.js "Presented by": sponsor logos on the scorecard and on the replay
//   olympic-flags.js  the Olympic mode's nations and their flags, as they were in 1952 and in 1994
//   olympic-hills.js  the Olympic hills as real shapes (K-72, K-90, K-120), swapped in under the running game
//   olympic-venue.js  the Olympic hill (rings, cauldron, flags, the look of the era) and the medal ceremony
//   olympic-arena.js  what stood round those hills in 1952 and 1994: tower, stands, the second hill of the pair
//   olympic-director.js the producer: the opening shots of an event, and the camera work of the medal ceremony
//   alpine-physics.js the alpine skier as a ski on snow: edges, skid, drag, the fixed step (vikersund-gp/SLALOM.md)
//   alpine-course.js  the alpine hills, the courses and their gates, the gate rules, the scripted driver
//   alpine-world.js   the alpine slope on screen: snow, gates, nets, start and finish, spray and tracks
//   alpine-skier.js   the alpine skier's figure, posed from the simulation
//   alpine.js         one alpine run: taking over from the jumping game, keys and touch, camera, HUD, sound
//   alpine-event.js   an alpine event of the Olympic mode: the field, two runs, the boards
//   drive-physics.js  the drive to Bislett: the court's car on snow and ice, the fixed step (vikersund-gp/DRIVE.md)
//   drive-town.js     Oslo's streets as numbers, the route, the clocks, the scripted driver, one run
//   drive-traffic.js  the traffic, the trams and the people in the street, the horn, the penalties
//   drive-world.js    the town on screen: streets, fronts, landmarks, the car, the traffic, plumes and tracks
//   drive.js          one drive: taking over from the jumping game, keys, touch, pad, camera, HUD, sound, arrival
//   drive-event.js    the drive as the opening of the Oslo Games: the errand, on time or too late
//   olympics.js       the Olympic mode: Oslo 1952 and Lillehammer 1994 as one run, from the menu button to the medals
//   mods.css          how all of it looks
//
// The game gives us `window.__game` (scene, renderer, camera, jumper, hill, events, input, settings, ...) and calls
// `__gs64jump(result)` once for every scored jump, before anything else uses the result (a one-line hook in function
// Sm of the bundle; if the game is rebuilt, put it back: wrap the function that returns { distance, total, ... }).
// Everything else here uses only what the running game offers. If a hook is missing, that feature stays off and the
// game plays as before.
(() => {
  'use strict';

  const readyFns = [];
  const frameFns = [];
  const keyFns = [];
  const bus = new Map();
  let locks = 0;
  let saved = null;

  const vgp = (window.__vgp = {
    /** the running game (window.__game), once it exists */
    game: null,

    /** Run `fn(game)` when the game is up (at once if it already is). */
    ready(fn) {
      if (vgp.game) fn(vgp.game);
      else readyFns.push(fn);
    },

    // ---------- storage: JSON under "vgp.<key>" in this browser ----------
    store: {
      get(key, fallback) {
        try {
          const raw = localStorage.getItem(`vgp.${key}`);
          return raw == null ? fallback : { ...fallback, ...JSON.parse(raw) };
        } catch {
          return fallback;
        }
      },
      set(key, value) {
        try {
          localStorage.setItem(`vgp.${key}`, JSON.stringify(value));
        } catch {
          /* private window: it lasts until the page closes */
        }
      },
    },

    // ---------- texts ----------
    /** 'nb' or 'en', following the game's own language setting. */
    lang() {
      const fromGame = vgp.game?.settings?.lang;
      if (fromGame) return fromGame === 'nb' ? 'nb' : 'en';
      try {
        return JSON.parse(localStorage.getItem('monsterbakken.settings.v1') || '{}').lang === 'nb' ? 'nb' : 'en';
      } catch {
        return 'en';
      }
    },
    /** Pick the text for the current language from { en, nb }. */
    t(text) {
      return typeof text === 'string' ? text : (text?.[vgp.lang()] ?? text?.en ?? '');
    },

    // ---------- a little event bus of our own ----------
    // 'result' (the scored jump; listeners may change it), 'achievement', 'locker', 'lang', 'phase'
    on(name, fn) {
      if (!bus.has(name)) bus.set(name, []);
      bus.get(name).push(fn);
      return () => bus.set(name, bus.get(name).filter((f) => f !== fn));
    },
    emit(name, payload) {
      for (const fn of bus.get(name) || []) {
        try {
          fn(payload);
        } catch (err) {
          console.error(`[vgp] ${name} listener failed`, err);
        }
      }
    },

    // ---------- per frame ----------
    /** Run `fn(dt)` every frame, after the game has moved everything and just before the picture is drawn. */
    beforeRender(fn) {
      frameFns.push(fn);
    },

    // ---------- keys ----------
    /**
     * `fn(event)` sees every key press before the game does. Return true to keep the key from the game.
     * The newest handler is asked first.
     */
    onKey(fn) {
      keyFns.unshift(fn);
      return () => keyFns.splice(keyFns.indexOf(fn), 1);
    },

    /** Keep the game from reacting to keys (a dialog or the replay is up). Call the returned function to let go. */
    lockInput() {
      const input = vgp.game?.input;
      if (locks++ === 0 && input) {
        saved = { keys: input.gameKeysEnabled, buttons: input.buttonsHandleKeys };
        input.gameKeysEnabled = false;
        input.buttonsHandleKeys = true;
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (--locks === 0 && input && saved) {
          input.gameKeysEnabled = saved.keys;
          input.buttonsHandleKeys = saved.buttons;
          input.keys?.clear?.();
          input.refresh?.();
          input.clearPrimary?.();
          saved = null;
        }
      };
    },
    get inputLocked() {
      return locks > 0;
    },

    // ---------- small DOM helper ----------
    el(tag, className, children = [], attrs = {}) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'text') node.textContent = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      }
      for (const c of [].concat(children)) if (c != null) node.append(c);
      return node;
    },
    /** The game's UI layer: where our panels go so they scale and look like the game's own. */
    ui() {
      return document.querySelector('.mb-ui');
    },

    // ---------- dialogs ----------
    /**
     * A dialog in the game's own style (the same markup as its Settings sheet).
     * { title, sub?, body: Node[], className?, onClose?, backdrop? } -> { el, sheet, close }
     * Esc, the Close button and a click on the dim background close it (unless `backdrop: false`, when the background
     * is left to the caller); the game ignores keys meanwhile.
     */
    sheet({ title, sub, body, className = '', onClose, backdrop = true }) {
      const { el } = vgp;
      const release = vgp.lockInput();
      const closeBtn = el('button', 'mb-btn ghost', [el('span', '', vgp.t({ en: 'Close', nb: 'Lukk' })), el('kbd', 'kb-only', 'Esc')], { type: 'button' });
      const head = el('div', 'sheet-head', [el('h2', '', title), sub ? el('div', 'vgp-sub', sub) : null]);
      const sheet = el('div', `mb-sheet vgp-sheet ${className}`, [head, el('div', 'sheet-body', body), el('div', 'sheet-foot', closeBtn)], { role: 'dialog', 'aria-modal': 'true' });
      const modal = el('div', `mb-modal vgp-modal ${className}`, sheet);
      vgp.ui()?.append(modal);
      let open = true;
      const close = () => {
        if (!open) return;
        open = false;
        offKey();
        modal.remove();
        release();
        onClose?.();
      };
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && ev.code === 'Escape') close();
        return true; // every key stays with the dialog
      });
      closeBtn.addEventListener('click', close);
      if (backdrop) modal.addEventListener('pointerdown', (ev) => ev.target === modal && close());
      closeBtn.focus({ preventScroll: true });
      return { el: modal, sheet, head, close };
    },

    /** One line that slides in at the top for a moment. */
    toast(text) {
      const ui = vgp.ui();
      if (!ui) return;
      // several can come at once (one jump can earn three achievements): they stack
      let stack = ui.querySelector('.vgp-toasts');
      if (!stack) ui.append((stack = vgp.el('div', 'vgp-toasts')));
      const node = vgp.el('div', 'vgp-toast mb-plate', text);
      stack.append(node);
      setTimeout(() => node.classList.add('out'), 2600);
      setTimeout(() => node.remove(), 3200);
    },
  });

  // Keys: this file runs before the game starts, so this listener is first in line.
  for (const type of ['keydown', 'keyup']) {
    window.addEventListener(
      type,
      (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        for (const fn of keyFns) {
          let keep = false;
          try {
            keep = fn(ev) === true;
          } catch (err) {
            console.error('[vgp] key handler failed', err);
          }
          if (keep) {
            // a text field still gets its own keys (Enter, digits ...): the game ignores keys typed into fields anyway
            const field = ev.target instanceof HTMLElement && ev.target.matches('input:not([type=range]):not([type=radio]):not([type=checkbox]), textarea, select');
            if (field && ev.code !== 'Escape') return;
            ev.stopImmediatePropagation();
            // Space and the arrows would also scroll or press things: only a focused control may use them
            const control = ev.target instanceof HTMLElement && ev.target.closest('button, input, select, textarea');
            if (!control || ev.code === 'Escape') ev.preventDefault();
            return;
          }
        }
      },
      true,
    );
  }

  // The scored jump. The game calls this from its scoring function, before it stores or shows the result.
  globalThis.__gs64jump = (result) => {
    if (result && typeof result.distance === 'number') vgp.emit('result', result);
  };

  function start(game) {
    vgp.game = game;

    // The game treats a mouse click anywhere as its action key. That is right on the hill (gate, inrun, flight,
    // outrun) but not on a menu, the scorecard or a button: there a click on the background must do nothing.
    const input = game.input;
    if (input && typeof input.registerPress === 'function') {
      const press = input.registerPress.bind(input);
      let blocked = false;
      window.addEventListener(
        'pointerdown',
        (ev) => {
          if (ev.pointerType !== 'mouse') return;
          const phase = vgp.ui()?.dataset.phase;
          const onHill = phase === 'gate' || phase === 'inrun' || phase === 'flight' || phase === 'outrun';
          const onControl = ev.target instanceof Element && ev.target.closest('button, a, input, select, label, .mb-modal, .mb-pause');
          blocked = !onHill || !!onControl;
          if (blocked) setTimeout(() => (blocked = false), 0);
        },
        true,
      );
      input.registerPress = () => {
        if (!blocked) return press();
        input.mouseHeld = false;
      };
    }

    // One call of renderer.render(scene, camera) to the canvas is the game's frame: run our frame hooks just before it.
    const renderer = game.renderer;
    const original = renderer.render.bind(renderer);
    let inside = false;
    let last = performance.now();
    renderer.render = (scene, camera) => {
      const main = !inside && scene === game.scene && camera === game.camera && renderer.getRenderTarget() === null;
      if (!main) return original(scene, camera);
      inside = true;
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const fn of frameFns) {
        try {
          fn(dt);
        } catch (err) {
          if (!fn.failed) console.error('[vgp] frame hook failed', err);
          fn.failed = true;
        }
      }
      try {
        return original(scene, camera);
      } finally {
        inside = false;
      }
    };

    let lang = vgp.lang();
    game.events?.on?.('settings', () => {
      vgp.emit('settings', game.settings);
      if (vgp.lang() !== lang) {
        lang = vgp.lang();
        vgp.emit('lang', lang);
      }
    });
    game.events?.on?.('phase', (p) => vgp.emit('phase', p));

    for (const fn of readyFns.splice(0)) {
      try {
        fn(game);
      } catch (err) {
        console.error('[vgp] a mod did not start', err);
      }
    }
  }

  // ---------- the start-up screen ----------
  // index.html shows a splash from the first paint. It stays while the game builds its hill, and until the main menu
  // has all its buttons (ours are added a moment after the game's own, and the achievement count after game.json has
  // come), so the menu appears in one piece. It never outstays its welcome: it goes when the menu is whole, a
  // second and a half after the game is up at the latest, and in any case when the game does not come up at all.
  const splash = () => document.getElementById('vgp-splash');
  function liftSplash() {
    const node = splash();
    if (!node || node.classList.contains('out')) return;
    node.classList.add('out');
    setTimeout(() => node.remove(), 450);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const label = splash()?.querySelector('small');
    if (!label) return;
    // the game is not up yet: its language is the one kept from last time, or else English, as the game's own is
    let nb = false;
    try {
      const kept = JSON.parse(localStorage.getItem('monsterbakken.settings.v1') || '{}').lang;
      if (kept) nb = kept === 'nb';
    } catch {
      /* English it is */
    }
    label.textContent = nb ? 'Preparerer bakken' : 'Preparing the hill';
  });
  function watchMenu() {
    const since = performance.now();
    const check = setInterval(() => {
      const whole =
        document.querySelector('.vgp-home .vgp-nav') &&
        (!vgp.achievements || vgp.achievements.total() > 0);
      if (whole || performance.now() - since > 1500) {
        clearInterval(check);
        vgp.startup = { gameUp: Math.round(since), menuWhole: Math.round(performance.now()), whole: !!whole }; // ms since the page began
        liftSplash();
      }
    }, 50);
  }

  let tries = 0;
  const wait = setInterval(() => {
    const game = window.__game;
    if (game?.scene?.getObjectByName?.('jumperRoot') && document.querySelector('.mb-ui')) {
      clearInterval(wait);
      start(game);
      watchMenu();
    } else if (++tries > 300) {
      clearInterval(wait);
      liftSplash();
    }
  }, 100);
  // a start-up error is written on the page by the game: do not cover it
  window.addEventListener('error', liftSplash);
})();
