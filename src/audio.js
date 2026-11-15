// All sound effects are synthesised with the Web Audio API, so there are no
// audio files to ship. The context is created on the first user gesture.

const KEY = 'gs64:muted';
let ctx = null;
let master = null;
let muted = false;
let noiseBuf = null;

try {
  const saved = localStorage.getItem(KEY);
  if (saved !== null) muted = saved === '1';
} catch {
  /* storage unavailable */
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  const len = ctx.sampleRate * 0.5;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function ready() {
  if (muted) return null;
  const c = ensure();
  if (!c) return null;
  if (c.state === 'suspended') c.resume().catch(() => {});
  return c;
}

function tone({ type = 'sine', from, to = from, at = 0, dur = 0.1, gain = 0.2, attack = 0.004 }) {
  const c = ready();
  if (!c) return;
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ at = 0, dur = 0.05, gain = 0.2, type = 'bandpass', from = 2000, to = from, q = 1 }) {
  const c = ready();
  if (!c) return;
  const t0 = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t0);
  if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export const sfx = {
  /** Call from any user gesture so later sounds can play. */
  unlock() {
    ready();
  },

  get muted() {
    return muted;
  },

  setMuted(value) {
    muted = !!value;
    try {
      localStorage.setItem(KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
    if (!muted) this.tick();
  },

  /** Plastic clack as the roll moves one cartridge. */
  step() {
    noise({ dur: 0.035, gain: 0.26, from: 2600, q: 1.6 });
    tone({ type: 'triangle', from: 210, to: 120, dur: 0.07, gain: 0.2 });
  },

  tick() {
    tone({ type: 'triangle', from: 1500, to: 900, dur: 0.04, gain: 0.1 });
  },

  flip() {
    noise({ dur: 0.24, gain: 0.16, from: 500, to: 2600, q: 0.8 });
    noise({ at: 0.2, dur: 0.05, gain: 0.2, from: 2200, q: 2 });
  },

  /** Cartridge seating into the slot. */
  insert() {
    tone({ from: 120, to: 44, dur: 0.2, gain: 0.55 });
    noise({ dur: 0.05, gain: 0.34, type: 'lowpass', from: 1500 });
    noise({ at: 0.11, dur: 0.03, gain: 0.2, from: 3200, q: 2 });
  },

  /** Power-on chime. */
  power() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      tone({ type: 'triangle', from: f, at: i * 0.07, dur: 0.34, gain: 0.16 });
      tone({ type: 'sine', from: f * 2, at: i * 0.07, dur: 0.2, gain: 0.05 });
    });
    tone({ from: 55, to: 110, at: 0, dur: 0.5, gain: 0.22, attack: 0.2 });
  },

  eject() {
    noise({ dur: 0.04, gain: 0.28, from: 2400, q: 1.5 });
    tone({ from: 70, to: 170, dur: 0.14, gain: 0.4 });
    tone({ type: 'triangle', from: 783.99, to: 392, at: 0.05, dur: 0.22, gain: 0.1 });
  },

  deny() {
    tone({ type: 'square', from: 150, dur: 0.09, gain: 0.12 });
    tone({ type: 'square', from: 112, at: 0.11, dur: 0.14, gain: 0.12 });
  },

  cheat() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => tone({ type: 'square', from: f, at: i * 0.06, dur: 0.12, gain: 0.09 }));
  },

  /** An achievement: a longer jingle the higher the tier ('bronze', 'silver', 'gold', 'secret'). */
  achieve(tier = 'bronze') {
    const notes = {
      bronze: [659.25, 880],
      silver: [659.25, 880, 1108.7],
      gold: [659.25, 880, 1108.7, 1318.5],
      secret: [440, 554.4, 740, 880],
    }[tier] || [659.25, 880];
    const type = tier === 'secret' ? 'triangle' : 'square';
    notes.forEach((f, i) => tone({ type, from: f, at: i * 0.08, dur: 0.22, gain: 0.08 }));
    if (tier === 'gold') noise({ at: 0.3, dur: 0.3, gain: 0.06, from: 6000, q: 0.7 });
  },

  /** A goal passed a quarter mark. */
  progress() {
    tone({ type: 'square', from: 880, dur: 0.07, gain: 0.06 });
    tone({ type: 'square', from: 1174.7, at: 0.07, dur: 0.1, gain: 0.06 });
  },

  /** Every achievement of a game. */
  complete() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    notes.forEach((f, i) => tone({ type: 'square', from: f, at: i * 0.09, dur: 0.24, gain: 0.08 }));
    tone({ type: 'triangle', from: 1046.5, at: 0.6, dur: 0.8, gain: 0.1 });
  },

  /** Slot machine: the lever. */
  spinStart() {
    noise({ dur: 0.4, gain: 0.14, from: 400, to: 2200, q: 0.7 });
    tone({ type: 'square', from: 160, to: 280, dur: 0.14, gain: 0.07 });
  },

  /** Slot machine: a reel clunking into place. */
  reelStop() {
    noise({ dur: 0.03, gain: 0.22, from: 1800, q: 2 });
    tone({ type: 'triangle', from: 280, to: 130, dur: 0.09, gain: 0.22 });
  },

  /** A coin. */
  coin() {
    tone({ type: 'square', from: 988, dur: 0.06, gain: 0.07 });
    tone({ type: 'square', from: 1318.5, at: 0.06, dur: 0.22, gain: 0.07 });
  },

  /** Slot machine win: 1 = a win, 2 = a big win, 3 = the jackpot. */
  win(level = 1) {
    const runs = {
      1: [659.25, 783.99, 987.77],
      2: [523.25, 659.25, 783.99, 1046.5, 1318.5],
      3: [392, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093, 1568, 2093, 2637, 3136],
    };
    runs[level].forEach((f, i) => {
      tone({ type: 'square', from: f, at: i * (level === 3 ? 0.07 : 0.09), dur: 0.16, gain: 0.08 });
      tone({ type: 'triangle', from: f / 2, at: i * (level === 3 ? 0.07 : 0.09), dur: 0.2, gain: 0.1 });
    });
  },
};
