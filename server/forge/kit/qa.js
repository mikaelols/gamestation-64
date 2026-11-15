// Gamestation kit: qa. The test hooks every kit game exposes as window.__gs64, and the one seeded
// source of randomness.
//
//   import { qa, rng } from './kit/qa.js';
//
//   rng.float()  rng.range(a, b)  rng.int(a, b)  rng.pick(list)  rng.chance(p)  rng.shuffle(list)
//       Use these, never Math.random(): a run can then be replayed from its seed.
//
//   qa.expose(scene, () => ({ screen: 'play', score, lives, player: hero }))
//       Call once in every scene's create(). The function is read on demand and must be cheap.
//       `screen` is one of: title, howto, play, paused, gameover, win.
//       `player` may be an actor (kit/actor.js), a sprite, or a plain { x, y } object.
//   qa.event('pickup', { score })
//       Notes that something happened. Bots wait for these; they also make failures readable.
//
// What a bot or the headless runner sees (window.__gs64):
//   ready, errors, warnings, meta, seed, frame, paused
//   state()                 one snapshot: screen, scenes, score, lives, player, counts, ...
//   press(action, frames)   hold(action)  release(action)  releaseAll()  stick(x, y, player)
//   manual(on)              take the clock: the game then only moves when advance() is called
//   advance(frames, render) run fixed 1/60 s steps at once ("all", "last" or "none" rendered)
//   restart(seed)           back to the first scene with a fresh seed, frame 0, empty log
//   events(from)            the event log since index `from`
//   recording()             the player's input as commands; replay(commands) plays them back
//   scan()                  objects with a broken position (NaN or infinite)
/* global Phaser */

export const KIT_VERSION = '1.0.0';
const STEP = 1000 / 60;
const MAX_EVENTS = 4000;

// ---------- seeded randomness (mulberry32) ----------

let seedValue = 1;
let rngState = 1;

function nextFloat() {
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rng = {
  /** Start the sequence again from a whole number. */
  seed(n) {
    seedValue = (Number(n) >>> 0) || 1;
    rngState = seedValue;
    try {
      Phaser.Math.RND.sow([String(seedValue)]);
    } catch {
      /* the engine is not there in a unit test */
    }
    return seedValue;
  },
  get seedValue() {
    return seedValue;
  },
  /** 0 <= n < 1 */
  float: nextFloat,
  /** a <= n < b */
  range(a, b) {
    return a + nextFloat() * (b - a);
  },
  /** A whole number, both ends included. */
  int(a, b) {
    return Math.floor(a + nextFloat() * (b - a + 1));
  },
  pick(list) {
    return list[Math.floor(nextFloat() * list.length)];
  },
  chance(p) {
    return nextFloat() < p;
  },
  sign() {
    return nextFloat() < 0.5 ? -1 : 1;
  },
  /** Shuffles the list in place and returns it. */
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(nextFloat() * (i + 1));
      const t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  },
};

// ---------- state ----------

const S = {
  game: null,
  ready: false,
  errors: [],
  warnings: [],
  meta: {},
  providers: new Map(), // scene -> function
  events: [],
  eventBase: 0, // index of events[0] in the whole run
  counts: {},
  frame: 0,
  manual: false,
  paused: false,
  loopTime: 0,
  input: null, // set by kit/input.js
  firstScene: '',
  onRestart: [],
  pauseHandler: null,
};

const real = { dateNow: Date.now, perfNow: performance.now.bind(performance), random: Math.random };
let virtualNow = 0; // ms the virtual clock has advanced
let virtualBase = 0;
let virtualPerfBase = 0;

const round = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 1000) / 1000 : n);

function pushError(list, text) {
  const line = String(text).slice(0, 400);
  if (list.length < 60 && list[list.length - 1] !== line) list.push(line);
}

function playerSnapshot(p) {
  if (!p) return null;
  if (typeof p.snapshot === 'function') return p.snapshot();
  const out = { x: round(p.x), y: round(p.y) };
  const body = p.body;
  if (body && body.velocity) {
    out.vx = round(body.velocity.x);
    out.vy = round(body.velocity.y);
  }
  const anim = p.anims && p.anims.currentAnim;
  if (anim) {
    out.anim = anim.key;
    out.animFrame = p.anims.currentFrame ? p.anims.currentFrame.index : 0;
  }
  if (p.facing) out.facing = p.facing;
  return out;
}

function clean(value, depth = 0) {
  if (value == null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return round(value);
  if (depth > 4 || typeof value === 'function') return undefined;
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => clean(v, depth + 1));
  if (typeof value === 'object') {
    if (typeof value.snapshot === 'function') return value.snapshot();
    if (value.scene && value.type) return playerSnapshot(value); // a game object: never walk into the engine
    const out = {};
    for (const k of Object.keys(value)) {
      const v = clean(value[k], depth + 1);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return undefined;
}

function countObjects() {
  const c = { objects: 0, updating: 0, tweens: 0, timers: 0, bodies: 0 };
  if (!S.game) return c;
  for (const scene of S.game.scene.getScenes(true)) {
    const sys = scene.sys;
    try {
      c.objects += sys.displayList ? sys.displayList.length : 0;
      c.updating += sys.updateList ? sys.updateList.length : 0;
      c.tweens += scene.tweens ? scene.tweens.getTweens().length : 0;
      c.timers += scene.time && scene.time._active ? scene.time._active.length : 0;
      if (scene.physics && scene.physics.world && scene.physics.world.bodies) {
        const b = scene.physics.world.bodies;
        c.bodies += b.size != null ? b.size : b.length || 0;
      }
    } catch {
      /* a scene that is shutting down */
    }
  }
  return c;
}

function snapshot() {
  const out = { frame: S.frame, time: round(S.frame * STEP), seed: seedValue, paused: S.paused, scenes: [], screen: '' };
  if (!S.game) return out;
  for (const scene of S.game.scene.getScenes(true)) {
    out.scenes.push(scene.sys.settings.key);
    const fn = S.providers.get(scene);
    if (!fn) continue;
    try {
      const data = fn();
      for (const k of Object.keys(data || {})) {
        out[k] = k === 'player' ? playerSnapshot(data[k]) : clean(data[k]);
      }
    } catch (err) {
      pushError(S.errors, `qa.expose function threw: ${err && err.message}`);
    }
  }
  if (S.paused) out.screen = 'paused';
  out.counts = countObjects();
  return out;
}

function scan() {
  const bad = [];
  if (!S.game) return bad;
  for (const scene of S.game.scene.getScenes(true)) {
    const list = scene.sys.displayList ? scene.sys.displayList.list : [];
    for (const o of list) {
      if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) {
        bad.push(`${scene.sys.settings.key}: ${o.type || 'object'}${o.texture && o.texture.key ? ` "${o.texture.key}"` : ''} at (${o.x}, ${o.y})`);
        if (bad.length >= 10) return bad;
      }
    }
  }
  return bad;
}

// ---------- the clock ----------

function setManual(on = true) {
  if (!S.game) return false;
  if (on && !S.manual) {
    S.game.loop.sleep();
    S.loopTime = S.game.loop.now || real.perfNow();
    virtualNow = 0;
    virtualBase = real.dateNow();
    virtualPerfBase = real.perfNow();
    Date.now = () => virtualBase + Math.floor(virtualNow);
    performance.now = () => virtualPerfBase + virtualNow;
    S.manual = true;
  } else if (!on && S.manual) {
    Date.now = real.dateNow;
    performance.now = real.perfNow;
    S.manual = false;
    S.game.loop.wake();
  }
  return S.manual;
}

function advance(frames = 1, render = 'last') {
  if (!S.game) return null;
  if (!S.manual) setManual(true);
  const n = Math.max(1, Math.min(100000, Math.floor(frames)));
  for (let i = 0; i < n; i++) {
    virtualNow += STEP;
    S.loopTime += STEP;
    if (render === 'all' || (render === 'last' && i === n - 1)) S.game.step(S.loopTime, STEP);
    else S.game.headlessStep(S.loopTime, STEP);
  }
  return snapshot();
}

function restart(seed) {
  if (!S.game) return null;
  if (S.paused && S.pauseHandler) S.pauseHandler(false);
  const mgr = S.game.scene;
  for (const scene of mgr.getScenes(false)) {
    const key = scene.sys.settings.key;
    if (key !== S.firstScene && (mgr.isActive(key) || mgr.isPaused(key) || mgr.isSleeping(key))) mgr.stop(key);
  }
  rng.seed(seed == null ? seedValue : seed);
  S.frame = 0;
  S.events = [];
  S.eventBase = 0;
  S.counts = {};
  if (S.input) S.input.reset();
  for (const fn of S.onRestart) fn();
  mgr.start(S.firstScene);
  return seedValue;
}

// ---------- the module the game imports ----------

export const qa = {
  /** Called by kit/boot.js. */
  init({ seed, meta } = {}) {
    const fromUrl = new URLSearchParams(location.search).get('seed');
    const chosen = seed != null ? seed : fromUrl != null ? Number(fromUrl) : (real.dateNow() ^ Math.floor(real.random() * 0x7fffffff)) >>> 0;
    rng.seed(chosen);
    Math.random = nextFloat; // one source of randomness, also for the engine's helpers
    S.meta = { kit: KIT_VERSION, ...meta };
    addEventListener('error', (e) => {
      const t = e.target;
      if (t && t !== window && (t.src || t.href)) pushError(S.errors, `Failed to load ${t.src || t.href}`);
      else pushError(S.errors, `${e.message || 'Script error'} (${String(e.filename || '').split('/').pop()}:${e.lineno || '?'})`);
    }, true);
    addEventListener('unhandledrejection', (e) => pushError(S.errors, `Unhandled promise rejection: ${(e.reason && e.reason.message) || e.reason}`));
    const ce = console.error;
    console.error = (...args) => {
      pushError(S.errors, args.map(String).join(' '));
      return ce.apply(console, args);
    };
    const cw = console.warn;
    console.warn = (...args) => {
      pushError(S.warnings, args.map(String).join(' '));
      return cw.apply(console, args);
    };
    return chosen;
  },

  /** Called by kit/boot.js once the engine exists. */
  attach(game, { pauseHandler } = {}) {
    S.game = game;
    S.pauseHandler = pauseHandler || null;
    S.meta.engine = `phaser ${Phaser.VERSION}`;
    game.events.on(Phaser.Core.Events.PRE_STEP, () => {
      S.frame += 1;
    });
  },

  setFirstScene(key) {
    S.firstScene = key;
  },
  get seedValue() {
    return seedValue;
  },
  setMeta(more) {
    Object.assign(S.meta, more);
  },
  setInput(api) {
    S.input = api;
  },
  setPaused(value) {
    S.paused = !!value;
  },
  markReady() {
    if (S.ready) return;
    S.ready = true;
    qa.event('ready', { seed: seedValue });
  },
  /** Run `fn` whenever a bot restarts the game (module-level state to reset). */
  onRestart(fn) {
    S.onRestart.push(fn);
  },

  /** Tell the bots what this scene is showing. See the top of this file. */
  expose(scene, fn) {
    S.providers.set(scene, fn);
    scene.events.once('shutdown', () => S.providers.delete(scene));
    scene.events.once('destroy', () => S.providers.delete(scene));
  },

  /** Note that something happened: qa.event('pickup', { score }). */
  event(type, data) {
    S.counts[type] = (S.counts[type] || 0) + 1;
    S.events.push(data === undefined ? { f: S.frame, type } : { f: S.frame, type, data: clean(data) });
    if (S.events.length > MAX_EVENTS) {
      S.events.splice(0, 1000);
      S.eventBase += 1000;
    }
  },

  get frame() {
    return S.frame;
  },
  get ready() {
    return S.ready;
  },
  get manual() {
    return S.manual;
  },
  snapshot,
};

// ---------- window.__gs64 ----------

const input = (name) => (...args) => (S.input ? S.input[name](...args) : undefined);

globalThis.__gs64 = {
  version: 1,
  get ready() {
    return S.ready;
  },
  get errors() {
    return S.errors.slice();
  },
  get warnings() {
    return S.warnings.slice();
  },
  get meta() {
    return { ...S.meta };
  },
  get seed() {
    return seedValue;
  },
  get frame() {
    return S.frame;
  },
  get paused() {
    return S.paused;
  },
  get isManual() {
    return S.manual;
  },
  state: snapshot,
  scan,
  press: input('press'),
  hold: input('hold'),
  release: input('release'),
  releaseAll: input('releaseAll'),
  stick: input('stick'),
  recording: () => (S.input ? S.input.recording() : []),
  replay: (commands) => (S.input ? S.input.replay(commands) : false),
  pause: (on) => (S.pauseHandler ? S.pauseHandler(on) : false),
  manual: setManual,
  advance,
  restart,
  events: (from = 0) => S.events.slice(Math.max(0, from - S.eventBase)),
  get eventCount() {
    return S.eventBase + S.events.length;
  },
  get eventCounts() {
    return { ...S.counts };
  },
};
