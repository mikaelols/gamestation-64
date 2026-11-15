// Gamestation kit: audio. Synth sound effects and small music loops, with no files needed.
//
//   import { audio } from './kit/audio.js';
//
//   audio.sfx('pickup')                    play an effect by id
//   audio.sfx('hit', { volume: 0.6, rate: 1.2 })
//   audio.music('calm')                    start a loop ('calm', 'drive', 'tense' or your own); audio.stopMusic()
//   audio.define('laser', { wave: 'sawtooth', freq: 880, to: 220, dur: 0.14, vol: 0.25 })
//       wave: sine | square | triangle | sawtooth | noise.  freq -> to: a slide in hertz.  dur in seconds.
//       steps: [1, 1.25, 1.5] plays the tone as a quick arpeggio.  A list of presets plays them in a row.
//
// The default pack: select confirm start pause pickup coin powerup jump land shoot hit hurt explode
// bounce step tick lose win levelup error.
//
// Sound starts on the first key, click or tap (browsers require it), follows the console's Sound
// switch (gs64:muted), and stops while the game is paused.
import { qa } from './qa.js';

const MUTE_KEY = 'gs64:muted';

const PACK = {
  select: { wave: 'square', freq: 520, dur: 0.05, vol: 0.18 },
  confirm: { wave: 'square', freq: 520, steps: [1, 1.5], dur: 0.12, vol: 0.2 },
  start: { wave: 'square', freq: 392, steps: [1, 1.25, 1.5, 2], dur: 0.32, vol: 0.22 },
  pause: { wave: 'triangle', freq: 440, steps: [1, 0.75], dur: 0.16, vol: 0.25 },
  pickup: { wave: 'square', freq: 880, to: 1320, dur: 0.09, vol: 0.2 },
  coin: { wave: 'square', freq: 988, steps: [1, 1.335], dur: 0.16, vol: 0.2 },
  powerup: { wave: 'triangle', freq: 330, to: 990, steps: [1, 1.25, 1.5, 2], dur: 0.4, vol: 0.28 },
  jump: { wave: 'square', freq: 260, to: 620, dur: 0.14, vol: 0.2 },
  land: { wave: 'noise', freq: 400, to: 120, dur: 0.07, vol: 0.2 },
  shoot: { wave: 'sawtooth', freq: 760, to: 180, dur: 0.11, vol: 0.18 },
  hit: { wave: 'noise', freq: 1400, to: 300, dur: 0.09, vol: 0.3 },
  hurt: { wave: 'sawtooth', freq: 300, to: 90, dur: 0.24, vol: 0.28 },
  explode: { wave: 'noise', freq: 900, to: 60, dur: 0.45, vol: 0.4 },
  bounce: { wave: 'triangle', freq: 300, to: 480, dur: 0.07, vol: 0.25 },
  step: { wave: 'noise', freq: 600, to: 300, dur: 0.03, vol: 0.08 },
  tick: { wave: 'square', freq: 1200, dur: 0.02, vol: 0.12 },
  lose: { wave: 'triangle', freq: 392, steps: [1, 0.84, 0.707, 0.5], dur: 0.7, vol: 0.3 },
  win: { wave: 'square', freq: 523, steps: [1, 1.26, 1.5, 2, 1.5, 2], dur: 0.7, vol: 0.22 },
  levelup: { wave: 'triangle', freq: 440, steps: [1, 1.5, 2], dur: 0.3, vol: 0.28 },
  error: { wave: 'sawtooth', freq: 140, dur: 0.16, vol: 0.22 },
};

// Tiny loops: semitone offsets from `root`, one per step; null is a rest.
const LOOPS = {
  calm: { bpm: 96, wave: 'triangle', root: 220, vol: 0.1, notes: [0, null, 7, null, 12, null, 7, null, 3, null, 10, null, 15, null, 10, null] },
  drive: { bpm: 132, wave: 'square', root: 165, vol: 0.07, notes: [0, 0, 12, 0, 7, 0, 12, 7, 3, 3, 15, 3, 10, 3, 15, 10] },
  tense: { bpm: 112, wave: 'sawtooth', root: 110, vol: 0.06, notes: [0, null, 1, null, 0, null, 6, 5, 0, null, 1, null, 0, 8, 6, 5] },
};

const presets = { ...PACK };
const buffers = new Map(); // id -> AudioBuffer, for effects that come as files
let ctx = null;
let master = null;
let noise = null;
let muted = false;
let volume = 0.8;
let unlocked = false;
let music = null; // { id, timer, step, next }

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function ensure() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(ctx.destination);
  const len = Math.floor(ctx.sampleRate * 0.6);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647; // its own generator: sound must not disturb the game's random numbers
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return ctx;
}

function tone(p, at, opts) {
  const dur = Math.max(0.01, p.dur || 0.1);
  const vol = (p.vol == null ? 0.2 : p.vol) * (opts.volume == null ? 1 : opts.volume);
  const rate = opts.rate || 1;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(vol, at + Math.min(0.01, dur * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  gain.connect(master);
  const freq = (p.freq || 440) * rate;
  if (p.wave === 'noise') {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, at);
    if (p.to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, p.to * rate), at + dur);
    src.connect(filter);
    filter.connect(gain);
    src.start(at, 0, dur + 0.02);
    return;
  }
  const osc = ctx.createOscillator();
  osc.type = p.wave || 'square';
  const steps = p.steps && p.steps.length ? p.steps : null;
  if (steps) {
    const each = dur / steps.length;
    steps.forEach((m, i) => osc.frequency.setValueAtTime(freq * m, at + i * each));
  } else {
    osc.frequency.setValueAtTime(freq, at);
    if (p.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, p.to * rate), at + dur);
  }
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function scheduleMusic() {
  if (!music || !ctx || ctx.state !== 'running') return;
  const loop = music.loop;
  const stepDur = 60 / loop.bpm / 2;
  while (music.next < ctx.currentTime + 0.25) {
    const n = loop.notes[music.step % loop.notes.length];
    if (n !== null && n !== undefined) {
      tone({ wave: loop.wave, freq: loop.root * 2 ** (n / 12), dur: stepDur * 0.9, vol: loop.vol }, Math.max(music.next, ctx.currentTime), {});
    }
    music.step += 1;
    music.next += stepDur;
  }
}

export const audio = {
  /** Called by kit/boot.js. */
  init() {
    muted = readMuted();
    addEventListener('storage', (e) => {
      if (e.key === MUTE_KEY) audio.setMuted(e.newValue === '1', false);
    });
    const wake = () => audio.unlock();
    for (const type of ['keydown', 'pointerdown', 'touchstart']) addEventListener(type, wake, { capture: true, passive: true });
  },

  /** Browsers only allow sound after a key, click or tap. boot() calls this for you. */
  unlock() {
    if (unlocked && ctx && ctx.state === 'running') return;
    if (!ensure()) return;
    unlocked = true;
    if (ctx.state === 'suspended' && !audio.paused) ctx.resume().catch(() => {});
  },

  /** Add or replace an effect: audio.define('laser', { wave, freq, to, dur, vol, steps }). */
  define(id, preset) {
    presets[id] = preset;
  },

  /** Decoded sound data for an id (the asset pipeline delivers effects as files). */
  setBuffer(id, buffer) {
    buffers.set(id, buffer);
  },

  /** Play an effect. Unknown ids play the 'select' blip and are noted in the test log. */
  sfx(id, opts = {}) {
    qa.event('sfx', { id });
    if (!ctx || ctx.state !== 'running' || muted) return;
    const at = ctx.currentTime + (opts.delay || 0);
    const buffer = buffers.get(id);
    if (buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = opts.rate || 1;
      const gain = ctx.createGain();
      gain.gain.value = opts.volume == null ? 1 : opts.volume;
      src.connect(gain);
      gain.connect(master);
      src.start(at);
      return;
    }
    let preset = presets[id];
    if (!preset) {
      console.warn(`audio: no sound called "${id}". Define it with audio.define() or use one of the default pack.`);
      preset = presets.select;
    }
    let t = at;
    for (const p of Array.isArray(preset) ? preset : [preset]) {
      tone(p, t + (p.delay || 0), opts);
      t += (p.dur || 0.1) + (p.delay || 0);
    }
  },

  /** Start a music loop by id, or pass { bpm, wave, root, vol, notes }. */
  music(idOrLoop) {
    const loop = typeof idOrLoop === 'string' ? LOOPS[idOrLoop] : idOrLoop;
    qa.event('music', { id: typeof idOrLoop === 'string' ? idOrLoop : 'custom' });
    if (!loop || !loop.notes || !loop.notes.length) return;
    audio.stopMusic();
    music = { loop, step: 0, next: ctx ? ctx.currentTime + 0.05 : 0, timer: setInterval(scheduleMusic, 100) };
    if (ctx && music.next < ctx.currentTime) music.next = ctx.currentTime + 0.05;
  },
  stopMusic() {
    if (music) clearInterval(music.timer);
    music = null;
  },

  /** Called by boot() when the game pauses and resumes. */
  setPaused(value) {
    audio.paused = !!value;
    if (!ctx) return;
    if (audio.paused && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (!audio.paused && unlocked && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (music) music.next = ctx.currentTime + 0.05;
      }).catch(() => {});
    }
  },
  paused: false,

  setMuted(value, remember = true) {
    muted = !!value;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
    if (!remember) return;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* the switch still works for this visit */
    }
  },
  get muted() {
    return muted;
  },
  setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx && !muted) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
  },
  /** The ids that can be played right now. */
  get ids() {
    return Object.keys(presets);
  },
};
