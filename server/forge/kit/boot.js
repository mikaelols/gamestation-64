// Gamestation kit: boot. Starts the engine with the settings every cartridge shares.
//
//   import { boot } from './kit/boot.js';
//
//   boot({
//     title: 'Spark Sweep',
//     width: 320, height: 180,      // the design size: every position in the game is in these pixels
//     art: 'pixel',                 // 'pixel': whole-number zoom, hard pixels, pixel font. 'smooth': scaled to fit, soft edges
//     background: '#141a33',
//     physics: 'arcade',            // or { gravity: 900 } for a platformer, or leave out for no physics
//     input: { moves: 8, actions: { dash: { keys: ['Space'], pad: 0, touch: 'A', label: 'Dash' } } },
//     scenes: [TitleScene, PlayScene, GameOverScene],   // Phaser scene classes; the first one starts
//   });
//
// boot() also: loads ./tuning.json and ./assets/manifest.json before the first scene runs, builds every
// texture and animation, pauses on P and when the window loses focus (Escape is never touched),
// reports errors to the forge, and sets up window.__gs64 for the test bots.
// Phaser is a global (the page loads kit/phaser.min.js): do not import it.
/* global Phaser */
import { qa } from './qa.js';
import { input } from './input.js';
import { assets } from './assets.js';
import { audio } from './audio.js';
import { loadTuning, save } from './tuning.js';

const state = { game: null, paused: false, overlay: null, config: null, pixel: true, width: 320, height: 180 };

/** The design size and art mode of the running game: view.width, view.height, view.pixel. */
export const view = {
  get width() {
    return state.width;
  },
  get height() {
    return state.height;
  },
  get pixel() {
    return state.pixel;
  },
  get game() {
    return state.game;
  },
};

class KitLoading extends Phaser.Scene {
  constructor() {
    super('gs64:loading');
  }
  preload() {
    this.load.on('loaderror', (file) => console.warn(`assets: ${file.key} did not load. A placeholder is used.`));
    assets.queue(this);
  }
  create() {
    assets.build(this);
    const scenes = this.scene.manager.scenes;
    const first = scenes[scenes.indexOf(this) + 1];
    if (!first) {
      console.error('boot: no scenes were given. Pass scenes: [YourScene] to boot().');
      return;
    }
    const key = first.sys.settings.key;
    qa.setFirstScene(key);
    first.events.once(Phaser.Scenes.Events.CREATE, () => qa.markReady());
    this.scene.start(key);
  }
}

function buildOverlay() {
  const el = document.createElement('div');
  el.id = 'gs64-paused';
  el.style.cssText = `position:fixed;inset:0;z-index:30;display:none;place-items:center;background:rgba(6,8,20,.62);color:#fff;text-align:center;letter-spacing:.08em;cursor:pointer;font:${state.pixel ? '16px Silkscreen, monospace' : '700 22px system-ui, sans-serif'};`;
  el.innerHTML = '<div><div style="font-size:2em">PAUSED</div><div style="margin-top:.8em;opacity:.8">P or tap to go on</div></div>';
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    setPaused(false);
  });
  document.body.append(el);
  if (matchMedia('(pointer: coarse)').matches) {
    const btn = document.createElement('button');
    btn.id = 'gs64-pause';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Pause');
    btn.textContent = 'II';
    btn.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));z-index:25;width:40px;height:40px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(0,0,0,.3);color:#fff;font:700 14px system-ui,sans-serif;';
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      setPaused(true);
    });
    document.body.append(btn);
  }
  return el;
}

/** Pause or resume the whole game. With no argument it toggles. Returns the new state. */
export function setPaused(on) {
  const game = state.game;
  if (!game || !qa.ready) return false;
  const next = on === undefined ? !state.paused : !!on;
  if (next === state.paused) return next;
  state.paused = next;
  if (next) game.pause();
  else game.resume();
  qa.setPaused(next);
  audio.setPaused(next);
  if (state.overlay) state.overlay.style.display = next ? 'grid' : 'none';
  qa.event(next ? 'pause' : 'resume');
  return next;
}

function fit() {
  const game = state.game;
  if (!game || !state.pixel) return;
  const z = Math.min(innerWidth / state.width, innerHeight / state.height);
  const zoom = z >= 1 ? Math.floor(z) : Math.max(0.1, z); // whole numbers keep pixels square; smaller windows shrink to fit
  if (zoom !== game.scale.zoom) game.scale.setZoom(zoom);
  else game.scale.refresh();
}

async function loadFonts() {
  if (!globalThis.FontFace || !document.fonts) return;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const one = async (weight, file) => {
    const face = new FontFace('Silkscreen', `url(${new URL(`./fonts/${file}`, import.meta.url).href}) format("woff2")`, { weight: String(weight) });
    document.fonts.add(await face.load());
  };
  try {
    await Promise.race([Promise.all([one(400, 'silkscreen-400.woff2'), one(700, 'silkscreen-700.woff2')]), wait(1500)]);
  } catch {
    console.warn('boot: the pixel font did not load. Text falls back to monospace.');
  }
}

export async function boot(config = {}) {
  if (state.game) throw new Error('boot() was called twice.');
  state.config = config;
  state.pixel = config.art !== 'smooth';
  state.width = config.width || (state.pixel ? 320 : 960);
  state.height = config.height || (state.pixel ? 180 : 540);
  const background = config.background || '#101426';
  const params = new URLSearchParams(location.search);

  qa.init({ meta: { title: config.title || document.title, width: state.width, height: state.height, art: state.pixel ? 'pixel' : 'smooth' } });
  save.init(config.saveName || config.title || document.title);
  audio.init();
  document.body.style.background = background;

  await Promise.all([
    state.pixel ? loadFonts() : null,
    loadTuning(config.tuning === undefined ? './tuning.json' : config.tuning),
    assets.init(config.manifest === undefined ? './assets/manifest.json' : config.manifest, { pixel: state.pixel }),
  ]);

  let physics;
  if (config.physics) {
    const extra = typeof config.physics === 'object' ? config.physics : {};
    const gravity = typeof extra.gravity === 'number' ? { x: 0, y: extra.gravity } : extra.gravity || { x: 0, y: 0 };
    physics = { default: 'arcade', arcade: { fps: 60, fixedStep: true, ...extra, gravity } };
  }

  // The forge's own test play reads the canvas back from outside, which WebGL only allows with this on.
  const probed = (parent !== window && location.pathname.startsWith('/__forge/')) || params.has('probe');
  const canvas = document.getElementById('game');
  // With our own canvas the engine wants the renderer named: WebGL when the browser has it.
  let webgl = false;
  try {
    const probe = document.createElement('canvas');
    webgl = !!(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    webgl = false;
  }
  const game = new Phaser.Game({
    type: webgl ? Phaser.WEBGL : Phaser.CANVAS,
    canvas: canvas instanceof HTMLCanvasElement ? canvas : undefined,
    title: config.title || '',
    banner: false,
    backgroundColor: background,
    pixelArt: state.pixel,
    antialias: !state.pixel,
    roundPixels: state.pixel,
    disableContextMenu: true,
    seed: [String(qa.seedValue)],
    scale: {
      mode: state.pixel ? Phaser.Scale.NONE : Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: state.width,
      height: state.height,
    },
    render: { preserveDrawingBuffer: probed },
    audio: { noAudio: true }, // kit/audio.js makes the sound
    input: { gamepad: false, activePointers: 3 },
    physics,
    scene: [KitLoading, ...(config.scenes || [])],
    callbacks: {
      postBoot: () => {
        fit();
        if (params.has('qa')) globalThis.__gs64.manual(true); // the test runner owns the clock from frame 0
      },
    },
  });
  state.game = game;
  qa.attach(game, { pauseHandler: setPaused });
  input.configure(game, config.input || {});
  state.overlay = buildOverlay();

  addEventListener('resize', fit);
  addEventListener('orientationchange', fit);
  addEventListener('keydown', (e) => {
    const isP = e.code ? e.code === 'KeyP' : /^p$/i.test(e.key || '');
    if (isP && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setPaused();
  });
  addEventListener('blur', () => {
    if (!qa.manual) setPaused(true);
  });
  if (canvas) canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));
  return game;
}
