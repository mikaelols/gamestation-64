// Gamestation kit: input. One action map over keyboard, gamepad and touch.
//
//   import { input } from './kit/input.js';
//
//   boot({ input: { moves: 8, actions: { jump: { keys: ['Space', 'KeyZ'], pad: 0, touch: 'A', label: 'Jump' } } } })
//       moves: 8 (default), 4 (one axis at a time, last pressed wins), 2 (left and right only) or 'free' (analog).
//       Every game also has: left, right, up, down, start (Enter, Space, a click or a tap) and pause (P).
//       Keys are KeyboardEvent.code names. Escape cannot be bound: it belongs to the console.
//       Two players on one keyboard: players: 2, and give each action keys: [[player 1], [player 2]].
//       Without `actions` a game gets a (Space, Z, J) and b (X, K, Shift).
//
//   In a scene's update():
//     const m = input.move();            // { x, y }, length 0 or 1 (shorter only in 'free'). Do not keep the object.
//     if (input.pressed('jump')) ...     // true for one frame when the action goes down
//     if (input.held('jump')) ...        // true while it is down
//     if (input.released('jump')) ...
//     input.move(1), input.pressed('fire', 1)   // player two
//   input.describe()   -> "Arrows or WASD to move. Space to jump. P pauses."  (for the how-to screen)
//   input.device       -> 'keyboard' | 'gamepad' | 'touch' (the last one used)
/* global Phaser */
import { qa } from './qa.js';

const DIRS = ['left', 'right', 'up', 'down'];
const ONE_PLAYER_MOVES = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'] };
const TWO_PLAYER_MOVES = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] },
];
const PAD_DIRS = { up: 12, down: 13, left: 14, right: 15 };
const DEAD_ZONE = 0.28;
const DIAGONAL = Math.SQRT1_2;
const KEY_NAMES = { Space: 'Space', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', Slash: '/', Period: '.', Comma: ',' };

const keyName = (code) => KEY_NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Arrow/, '');

const S = {
  game: null,
  players: 1,
  moves: 8,
  actions: {}, // name -> { keys: [[codes] per player], pad: [buttons], touch, label }
  moveKeys: [ONE_PLAYER_MOVES],
  down: new Set(), // key codes held right now
  tapKeys: new Set(), // key codes that went down since the last frame: a quick tap must not be missed
  tapTouch: new Set(), // the same for touch buttons
  state: [], // per player: { vec, held: {}, was: {}, dirAt: {} }
  injected: [], // per player: { actions: Map(name -> frames left), stick: {x, y} | null }
  tapped: false,
  tapLatched: false,
  touch: null,
  touchEnabled: true,
  device: 'keyboard',
  log: [], // recorded commands: [frame, player, key, value]
  last: [], // per player: last recorded values
  replaying: null,
  anyPressed: false,
};

function freshPlayer() {
  return { vec: { x: 0, y: 0 }, held: {}, was: {}, dirAt: { left: 0, right: 0, up: 0, down: 0 } };
}

function normaliseAction(name, spec) {
  const s = Array.isArray(spec) ? { keys: spec } : { ...(spec || {}) };
  let keys = s.keys || [];
  if (!keys.length || typeof keys[0] === 'string') keys = [keys];
  keys = keys.map((list) => (list || []).map(String));
  for (const list of keys) {
    for (const code of list) {
      if (/^Escape$/i.test(code)) throw new Error(`input: "${name}" cannot use Escape. Holding Escape ejects the cartridge. Use another key.`);
      if (code === 'KeyP' && name !== 'pause') throw new Error(`input: "${name}" cannot use P. P pauses every game.`);
    }
  }
  const pad = s.pad == null ? [] : Array.isArray(s.pad) ? s.pad : [s.pad];
  return { keys, pad, touch: s.touch || '', label: s.label || name[0].toUpperCase() + name.slice(1) };
}

function keyHeld(codes) {
  if (!codes) return false;
  for (let i = 0; i < codes.length; i++) if (S.down.has(codes[i]) || S.tapKeys.has(codes[i])) return true;
  return false;
}

/** The physical key of an event. A few on-screen keyboards and remotes send no `code`: fall back to the character. */
function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key || '';
  if (k === ' ') return 'Space';
  if (/^[a-z]$/i.test(k)) return `Key${k.toUpperCase()}`;
  if (/^[0-9]$/.test(k)) return `Digit${k}`;
  if (k === 'Shift') return 'ShiftLeft';
  if (k === 'Control') return 'ControlLeft';
  return k; // Enter, ArrowLeft, Tab ... have the same name as their code
}

function gamepad(player) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let seen = 0;
  for (let i = 0; i < pads.length; i++) {
    if (!pads[i] || !pads[i].connected) continue;
    if (seen === player) return pads[i];
    seen += 1;
  }
  return null;
}

const padButton = (pad, index) => !!(pad && pad.buttons[index] && pad.buttons[index].pressed);

/** Turn raw directions and sticks into the vector the game sees. */
function resolveMove(p, player, dirs, stickX, stickY) {
  const vec = p.vec;
  const frame = qa.frame;
  for (const d of DIRS) {
    if (dirs[d] && !p.dirAt[d]) p.dirAt[d] = frame;
    else if (!dirs[d]) p.dirAt[d] = 0;
  }
  let x = (dirs.right ? 1 : 0) - (dirs.left ? 1 : 0);
  let y = (dirs.down ? 1 : 0) - (dirs.up ? 1 : 0);
  const mag = Math.hypot(stickX, stickY);
  const stickOn = mag > DEAD_ZONE;

  if (S.moves === 'free') {
    if (x || y) {
      const len = Math.hypot(x, y);
      vec.x = x / len;
      vec.y = y / len;
    } else if (stickOn) {
      const scaled = Math.min(1, (mag - DEAD_ZONE) / (1 - DEAD_ZONE));
      vec.x = (stickX / mag) * scaled;
      vec.y = (stickY / mag) * scaled;
    } else {
      vec.x = 0;
      vec.y = 0;
    }
    return;
  }

  if (!x && !y && stickOn) {
    // a stick is read as digital directions, in 8 sectors (or along the stronger axis for 4-way)
    const angle = Math.atan2(stickY, stickX);
    if (S.moves === 8) {
      const oct = Math.round(angle / (Math.PI / 4));
      x = Math.round(Math.cos((oct * Math.PI) / 4));
      y = Math.round(Math.sin((oct * Math.PI) / 4));
    } else if (Math.abs(stickX) >= Math.abs(stickY)) x = Math.sign(stickX);
    else y = Math.sign(stickY);
  }

  if (S.moves === 2) y = 0;
  else if (S.moves === 4 && x && y) {
    // one axis at a time: the direction pressed last wins
    const xAt = Math.max(p.dirAt.left, p.dirAt.right);
    const yAt = Math.max(p.dirAt.up, p.dirAt.down);
    if (xAt >= yAt) y = 0;
    else x = 0;
  }
  if (x && y) {
    vec.x = x * DIAGONAL;
    vec.y = y * DIAGONAL;
  } else {
    vec.x = x;
    vec.y = y;
  }
}

function record(player, key, value) {
  const last = S.last[player];
  if (last[key] === value) return;
  last[key] = value;
  if (S.log.length < 200000) S.log.push([qa.frame, player, key, value]);
}

function update() {
  const frame = qa.frame;
  S.anyPressed = false;
  const replay = S.replaying;
  if (replay) {
    while (replay.i < replay.commands.length && replay.commands[replay.i][0] <= frame) {
      const [, player, key, value] = replay.commands[replay.i++];
      if (replay.values[player]) replay.values[player][key] = value;
    }
  }
  const tapped = S.tapLatched;
  S.tapLatched = false;

  for (let player = 0; player < S.players; player++) {
    const p = S.state[player];
    const inj = S.injected[player];
    const names = Object.keys(S.actions);
    const prev = p.was;
    p.was = p.held;
    p.held = prev;
    const held = p.held;

    if (replay) {
      const v = replay.values[player];
      p.vec.x = v.mx || 0;
      p.vec.y = v.my || 0;
      for (const d of DIRS) held[d] = !!v[d];
      for (const name of names) held[name] = !!v[name];
    } else {
      const pad = gamepad(player);
      const touch = player === 0 ? S.touch : null;
      const dirs = held; // left/right/up/down live in the same table as the actions
      const mk = S.moveKeys[player] || S.moveKeys[0];
      for (const d of DIRS) dirs[d] = keyHeld(mk[d]) || padButton(pad, PAD_DIRS[d]) || inj.actions.has(d);
      let sx = pad ? pad.axes[0] || 0 : 0;
      let sy = pad ? pad.axes[1] || 0 : 0;
      if (touch && touch.stick.on) {
        sx = touch.stick.x;
        sy = touch.stick.y;
      }
      if (inj.stick) {
        sx = inj.stick.x;
        sy = inj.stick.y;
      }
      if (pad && (Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > DEAD_ZONE || pad.buttons.some((b) => b.pressed))) S.device = 'gamepad';
      resolveMove(p, player, dirs, sx, sy);
      for (const name of names) {
        const a = S.actions[name];
        let on = keyHeld(a.keys[player] || (S.players === 1 ? a.keys[0] : null)) || inj.actions.has(name);
        if (!on && pad) for (let i = 0; i < a.pad.length; i++) on = on || padButton(pad, a.pad[i]);
        if (!on && touch && a.touch) on = !!touch.buttons[a.touch] || S.tapTouch.has(a.touch);
        if (!on && name === 'start' && player === 0) on = tapped;
        held[name] = on;
      }
    }

    record(player, 'mx', p.vec.x);
    record(player, 'my', p.vec.y);
    for (const d of DIRS) record(player, d, held[d] ? 1 : 0);
    for (const name of names) {
      record(player, name, held[name] ? 1 : 0);
      if (held[name] && !p.was[name]) S.anyPressed = true;
    }
    for (const d of DIRS) if (held[d] && !p.was[d]) S.anyPressed = true;

    // injected presses run down
    for (const [name, left] of inj.actions) {
      if (left === Infinity) continue;
      if (left <= 1) inj.actions.delete(name);
      else inj.actions.set(name, left - 1);
    }
  }
  S.tapKeys.clear();
  S.tapTouch.clear();
}

// ---------- touch: a stick on the left, buttons on the right ----------

function buildTouch() {
  if (S.touch || !S.touchEnabled) return;
  const root = document.createElement('div');
  root.id = 'gs64-touch';
  root.style.cssText = 'position:fixed;inset:0;z-index:20;pointer-events:none;user-select:none;-webkit-user-select:none;touch-action:none;font:700 18px system-ui,sans-serif;';
  const ring = document.createElement('div');
  ring.style.cssText = 'position:absolute;left:8vmin;bottom:10vmin;width:26vmin;height:26vmin;border-radius:50%;border:3px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);';
  const knob = document.createElement('div');
  knob.style.cssText = 'position:absolute;left:50%;top:50%;width:11vmin;height:11vmin;margin:-5.5vmin 0 0 -5.5vmin;border-radius:50%;background:rgba(255,255,255,.45);';
  ring.append(knob);
  root.append(ring);
  const touch = { root, ring, knob, stick: { on: false, x: 0, y: 0, id: null, ox: 0, oy: 0 }, buttons: {}, els: {} };
  const labels = [...new Set(Object.values(S.actions).map((a) => a.touch).filter(Boolean))];
  labels.forEach((label, i) => {
    const b = document.createElement('div');
    b.textContent = label;
    b.style.cssText = `position:absolute;right:${8 + (i % 2) * 20}vmin;bottom:${10 + (i % 2 ? 14 : 0) + Math.floor(i / 2) * 22}vmin;width:17vmin;height:17vmin;border-radius:50%;display:grid;place-items:center;color:#fff;border:3px solid rgba(255,255,255,.4);background:rgba(255,255,255,.14);pointer-events:auto;`;
    const set = (on) => (e) => {
      e.preventDefault();
      touch.buttons[label] = on;
      if (on) S.tapTouch.add(label);
      b.style.background = on ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.14)';
      if (on) S.device = 'touch';
    };
    b.addEventListener('pointerdown', set(true));
    b.addEventListener('pointerup', set(false));
    b.addEventListener('pointercancel', set(false));
    b.addEventListener('pointerleave', set(false));
    touch.els[label] = b;
    root.append(b);
  });
  document.body.append(root);
  S.touch = touch;

  const radius = () => Math.max(30, ring.getBoundingClientRect().width / 2);
  const moveStick = (t) => {
    const r = radius();
    let dx = (t.clientX - touch.stick.ox) / r;
    let dy = (t.clientY - touch.stick.oy) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    touch.stick.x = dx;
    touch.stick.y = dy;
    knob.style.transform = `translate(${dx * r * 0.6}px, ${dy * r * 0.6}px)`;
  };
  addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (touch.stick.id !== null || t.clientX > innerWidth * 0.5 || (t.target && t.target.parentNode === root && t.target !== ring)) continue;
      const box = ring.getBoundingClientRect();
      touch.stick.id = t.identifier;
      touch.stick.on = true;
      touch.stick.ox = box.left + box.width / 2;
      touch.stick.oy = box.top + box.height / 2;
      S.device = 'touch';
      moveStick(t);
    }
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) if (t.identifier === touch.stick.id) moveStick(t);
  }, { passive: true });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== touch.stick.id) continue;
      touch.stick.id = null;
      touch.stick.on = false;
      touch.stick.x = 0;
      touch.stick.y = 0;
      knob.style.transform = '';
    }
  };
  addEventListener('touchend', end, { passive: true });
  addEventListener('touchcancel', end, { passive: true });
}

// ---------- what the game imports ----------

export const input = {
  /** Called by kit/boot.js. */
  configure(game, config = {}) {
    S.game = game;
    S.players = config.players === 2 ? 2 : 1;
    S.moves = [2, 4, 8, 'free'].includes(config.moves) ? config.moves : 8;
    S.moveKeys = S.players === 2 ? TWO_PLAYER_MOVES : [ONE_PLAYER_MOVES];
    S.touchEnabled = config.touch !== false;
    const wanted = config.actions || (S.players === 2
      ? { a: { keys: [['KeyF', 'Space'], ['KeyK', 'Slash']], pad: 0, touch: 'A', label: 'Action' }, b: { keys: [['KeyG'], ['KeyL']], pad: 2, touch: 'B', label: 'Second action' } }
      : { a: { keys: ['Space', 'KeyZ', 'KeyJ'], pad: 0, touch: 'A', label: 'Action' }, b: { keys: ['KeyX', 'KeyK', 'ShiftLeft'], pad: 2, touch: 'B', label: 'Second action' } });
    S.actions = {};
    for (const [name, spec] of Object.entries(wanted)) {
      if (DIRS.includes(name) || name === 'pause') throw new Error(`input: "${name}" is built in and cannot be an action name.`);
      S.actions[name] = normaliseAction(name, spec);
    }
    if (!S.actions.start) S.actions.start = normaliseAction('start', { keys: S.players === 2 ? [['Enter', 'Space'], ['Enter', 'Space']] : ['Enter', 'Space'], pad: [9, 0], label: 'Start' });
    input.reset();

    const bound = new Set(['KeyP']);
    for (const mk of S.moveKeys) for (const d of DIRS) mk[d].forEach((c) => bound.add(c));
    for (const a of Object.values(S.actions)) a.keys.forEach((list) => list.forEach((c) => bound.add(c)));
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = codeOf(e);
      if (bound.has(code)) e.preventDefault();
      if (e.repeat) return;
      S.down.add(code);
      S.tapKeys.add(code);
      S.device = 'keyboard';
    });
    addEventListener('keyup', (e) => S.down.delete(codeOf(e)));
    addEventListener('blur', () => S.down.clear());
    addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('#gs64-touch')) return;
      S.tapLatched = true;
      if (e.pointerType === 'touch') S.device = 'touch';
    });
    addEventListener('click', () => {
      S.tapLatched = true; // a click with no pointer event before it (synthetic, or an old browser)
    });
    if (S.touchEnabled) {
      if (matchMedia('(pointer: coarse)').matches) buildTouch();
      else addEventListener('touchstart', buildTouch, { once: true, passive: true });
    }
    game.events.on(Phaser.Core.Events.PRE_STEP, update);

    qa.setInput({
      press: (action, frames = 3, player = 0) => input.inject(action, Math.max(1, frames), player),
      hold: (action, player = 0) => input.inject(action, Infinity, player),
      release: (action, player = 0) => S.injected[player] && S.injected[player].actions.delete(action),
      releaseAll: () => S.injected.forEach((inj) => { inj.actions.clear(); inj.stick = null; }),
      stick: (x, y, player = 0) => {
        if (S.injected[player]) S.injected[player].stick = x || y ? { x, y } : null;
      },
      recording: () => S.log.map((c) => c.slice()),
      replay: (commands) => {
        const list = (commands || []).map((c) => c.slice());
        // the last recorded input stays held until the next restart, exactly as it was when recorded
        S.replaying = list.length ? { commands: list, i: 0, values: Array.from({ length: S.players }, () => ({})) } : null;
        return true;
      },
      reset: () => input.reset(),
    });
    qa.setMeta({
      moves: S.moves,
      players: S.players,
      touch: S.touchEnabled,
      moveKeys: S.moveKeys[0],
      actions: Object.fromEntries(Object.entries(S.actions).map(([name, a]) => [name, { keys: a.keys[0], label: a.label, touch: a.touch }])),
      controls: input.describe(),
    });
  },

  /** Hold an action or a direction from code (bots, tutorials). `frames` may be Infinity. */
  inject(action, frames = 3, player = 0) {
    if (action === 'pause') return globalThis.__gs64.pause();
    if (!DIRS.includes(action) && !S.actions[action]) throw new Error(`input: unknown action "${action}". Known: ${[...DIRS, ...Object.keys(S.actions), 'pause'].join(', ')}`);
    if (S.injected[player]) S.injected[player].actions.set(action, frames);
    return true;
  },

  reset() {
    S.state = Array.from({ length: S.players }, freshPlayer);
    S.injected = Array.from({ length: S.players }, () => ({ actions: new Map(), stick: null }));
    S.last = Array.from({ length: S.players }, () => ({}));
    S.log = [];
    S.replaying = null;
    S.tapLatched = false;
    S.tapKeys.clear();
    S.tapTouch.clear();
  },

  /** The movement vector of a player. The same object is reused every frame. */
  move(player = 0) {
    return (S.state[player] || S.state[0]).vec;
  },
  held(action, player = 0) {
    const p = S.state[player];
    return !!(p && p.held[action]);
  },
  pressed(action, player = 0) {
    const p = S.state[player];
    return !!(p && p.held[action] && !p.was[action]);
  },
  released(action, player = 0) {
    const p = S.state[player];
    return !!(p && !p.held[action] && p.was[action]);
  },
  /** True on a frame where any action or direction went down: "press any key". */
  any() {
    return S.anyPressed;
  },
  get device() {
    return S.device;
  },
  get moves() {
    return S.moves;
  },
  get players() {
    return S.players;
  },
  /** The name of the key (or pad button, or touch button) for an action, for prompts on screen. */
  label(action, player = 0) {
    const a = S.actions[action];
    if (!a) return '';
    if (S.device === 'touch' && a.touch) return a.touch;
    if (S.device === 'gamepad' && a.pad.length) return ['A', 'B', 'X', 'Y'][a.pad[0]] || 'Start';
    const codes = a.keys[player] || a.keys[0] || [];
    return codes.length ? keyName(codes[0]) : '';
  },
  /** One line for the how-to screen and the cartridge: "Arrows or WASD to move. Space to jump. P pauses." */
  describe() {
    const parts = [];
    const moveWord = S.moves === 2 ? 'to move left and right' : 'to move';
    if (S.players === 2) parts.push(`Player 1: WASD ${moveWord}. Player 2: arrows ${moveWord}.`);
    else parts.push(`Arrows or WASD ${moveWord}.`);
    for (const [name, a] of Object.entries(S.actions)) {
      if (name === 'start') continue;
      const keys = a.keys.map((list) => (list.length ? keyName(list[0]) : '')).filter(Boolean);
      if (keys.length) parts.push(`${keys.join(' / ')} to ${a.label.toLowerCase()}.`);
    }
    parts.push('P pauses.');
    return parts.join(' ');
  },
};
