// Gamestation kit: tuning, save and difficulty. The numbers of a game live in tuning.json, not in code.
//
//   import { tuning, save, ramp } from './kit/tuning.js';
//
//   tuning.player.speed          every value of ./tuning.json, loaded by boot() before the first scene runs
//   save.get('best', 0)          storage under gs64:<game>: that can never throw (private mode, full disk)
//   save.set('best', score)
//   ramp(t, from, to, seconds)   a value that moves from `from` to `to` over `seconds` of play, then stays
import { qa } from './qa.js';

export const tuning = {};

/** Called by kit/boot.js. `source` is a path, an object or false. */
export async function loadTuning(source) {
  for (const k of Object.keys(tuning)) delete tuning[k];
  if (!source) return tuning;
  if (typeof source === 'object') return Object.assign(tuning, structuredClone(source));
  try {
    const res = await fetch(source, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    Object.assign(tuning, await res.json());
  } catch (err) {
    console.error(`tuning: could not load ${source}: ${err.message}`);
  }
  return tuning;
}

let prefix = 'gs64:game:';
const memory = new Map(); // used when localStorage is not available

export const save = {
  /** Called by kit/boot.js with the game's short name. */
  init(name) {
    prefix = `gs64:${String(name || 'game').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game'}:`;
  },
  get(key, fallback = null) {
    if (qa.manual) return memory.has(key) ? memory.get(key) : fallback; // test runs never read a player's save
    try {
      const raw = localStorage.getItem(prefix + key);
      return raw === null ? (memory.has(key) ? memory.get(key) : fallback) : JSON.parse(raw);
    } catch {
      return memory.has(key) ? memory.get(key) : fallback;
    }
  },
  set(key, value) {
    memory.set(key, value);
    if (qa.manual) return value; // ...and never write one
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    } catch {
      /* kept in memory for this visit */
    }
    return value;
  },
  remove(key) {
    memory.delete(key);
    try {
      localStorage.removeItem(prefix + key);
    } catch {
      /* nothing to remove */
    }
  },
};

/** A value that moves from `from` to `to` over `seconds` of play (t in seconds), then stays at `to`. */
export function ramp(t, from, to, seconds) {
  if (seconds <= 0) return to;
  const k = Math.max(0, Math.min(1, t / seconds));
  return from + (to - from) * k;
}
