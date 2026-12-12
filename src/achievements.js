// Achievements belong to a game. A game lists the ones it has in its game.json:
//
//   "achievements": [
//     { "id": "first-wish", "title": "First Wish", "text": "Catch your first star.", "tier": "bronze" },
//     { "id": "stargazer", "title": "Stargazer", "text": "Catch 1,000 stars in all.", "tier": "gold", "goal": 1000 },
//     { "id": "last-second", "title": "Last Second", "text": "...", "tier": "bronze", "secret": true }
//   ]
//
// `tier` (bronze, silver or gold) sets the colour and the points, `secret` hides the name and text
// until it is earned, and `goal` makes it count up over many plays. While it is played, a game
// awards one by posting a message to the page that embeds it:
//
//   parent.postMessage({ type: 'gs64:achievement', id: 'first-wish' }, '*');
//   parent.postMessage({ type: 'gs64:progress', id: 'stargazer', add: 12 }, '*');   // or value: 742
//
// (A game may also send `title` and `description` along, for an achievement that is not listed.)
// What a player has earned is kept in this browser. See the README ("Achievements").

import config from './config.js';

const KEY = 'gs64:achievements';

export const TIERS = {
  bronze: { name: 'Bronze', points: 10 },
  silver: { name: 'Silver', points: 25 },
  gold: { name: 'Gold', points: 50 },
};
/** The share of a goal at which the shelf shows a progress note. */
const MILESTONES = [0.25, 0.5, 0.75];

let data = { reported: {}, progress: {} };
const listeners = { unlock: new Set(), progress: new Set(), complete: new Set() };

try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (raw && typeof raw.reported === 'object' && raw.reported) data.reported = raw.reported;
  if (raw && typeof raw.progress === 'object' && raw.progress) data.progress = raw.progress;
} catch {
  /* private mode or bad data: start fresh, kept in memory */
}
if (moveRenamed()) save();

/** A game's folder was renamed (config.renamedGames): file what it earned under its new slug. */
function moveRenamed() {
  let moved = false;
  for (const [from, to] of Object.entries(config.renamedGames || {})) {
    for (const which of ['reported', 'progress']) {
      for (const key of Object.keys(data[which])) {
        if (!key.startsWith(`${from}:`)) continue;
        const next = `${to}:${key.slice(from.length + 1)}`;
        const value = data[which][key];
        if (which === 'reported') data[which][next] ??= { ...value, slug: to };
        else data[which][next] = Math.max(data[which][next] || 0, value);
        delete data[which][key];
        moved = true;
      }
    }
  }
  return moved;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

const tierOf = (t) => (TIERS[t] ? t : 'bronze');
const keyOf = (game, id) => `${game.slug}:${id}`;
const listedIn = (game, id) => (game.achievements || []).find((a) => a.id === id);

function on(kind, fn) {
  listeners[kind].add(fn);
  return () => listeners[kind].delete(fn);
}
function emit(kind, payload) {
  for (const fn of listeners[kind]) fn(payload);
}

/** Run `fn(entry)` whenever a game awards an achievement. Returns a function that stops it. */
export const onUnlock = (fn) => on('unlock', fn);
/** Run `fn({ game, slug, id, title, tier, have, goal })` when a goal passes 25, 50 or 75%. */
export const onProgress = (fn) => on('progress', fn);
/** Run `fn({ game, slug, total, points })` when the last listed achievement of a game is earned. */
export const onComplete = (fn) => on('complete', fn);

/** A game awarded an achievement. Keyed by game, so two games can use the same id. */
export function unlockFromGame(game, msg) {
  const id = String(msg?.id ?? '').slice(0, 60);
  if (!id) return false;
  const key = keyOf(game, id);
  if (data.reported[key]) return false;
  const listed = listedIn(game, id);
  const tier = tierOf(listed?.tier || msg.tier);
  const entry = {
    slug: game.slug,
    game: game.title,
    id,
    title: String(listed?.title || msg.title || id).slice(0, 60),
    text: String(listed?.text || msg.description || msg.text || '').slice(0, 160),
    tier,
    secret: !!listed?.secret,
    points: TIERS[tier].points,
    at: Date.now(),
  };
  data.reported[key] = entry;
  if (listed?.goal) data.progress[key] = Math.max(data.progress[key] || 0, listed.goal);
  save();
  emit('unlock', entry);
  const snap = forGame(game);
  if (snap.total && snap.done === snap.total && listedIn(game, id)) {
    emit('complete', { game: game.title, slug: game.slug, total: snap.total, points: snap.points });
  }
  return true;
}

/**
 * A game counted towards a goal: `add` adds to the count, `value` sets it (it never goes down).
 * Reaching the goal awards the achievement.
 */
export function progressFromGame(game, msg) {
  const id = String(msg?.id ?? '').slice(0, 60);
  const listed = listedIn(game, id);
  if (!listed?.goal) return false;
  const key = keyOf(game, id);
  if (data.reported[key]) return false;
  const before = data.progress[key] || 0;
  let after = before;
  if (Number.isFinite(msg.value)) after = Math.max(before, msg.value);
  else if (Number.isFinite(msg.add) && msg.add > 0) after = before + msg.add;
  after = Math.min(Math.round(after), listed.goal);
  if (after === before) return false;
  data.progress[key] = after;
  save();
  if (after >= listed.goal) return unlockFromGame(game, { id });
  const passed = MILESTONES.filter((m) => before < m * listed.goal && after >= m * listed.goal);
  if (passed.length) {
    emit('progress', { game: game.title, slug: game.slug, id, title: listed.title, tier: tierOf(listed.tier), have: after, goal: listed.goal });
  }
  return true;
}

/**
 * One game's achievements, for the list: the ones it lists (earned or not), then any extra earned.
 * Each item: { id, title, text, tier, secret, goal, have, at, points }.
 */
export function forGame(game) {
  const earned = (id) => data.reported[keyOf(game, id)];
  const listed = (game.achievements || []).map((a) => {
    const tier = tierOf(a.tier);
    const goal = a.goal > 0 ? a.goal : 0;
    return {
      id: a.id,
      title: a.title,
      text: a.text,
      tier,
      secret: !!a.secret,
      goal,
      have: goal ? Math.min(goal, data.progress[keyOf(game, a.id)] || 0) : 0,
      at: earned(a.id)?.at || 0,
      points: TIERS[tier].points,
    };
  });
  const listedIds = new Set(listed.map((a) => a.id));
  const extra = Object.values(data.reported)
    .filter((a) => a.slug === game.slug && !listedIds.has(a.id))
    .map((a) => {
      const tier = tierOf(a.tier);
      return { id: a.id, title: a.title, text: a.text, tier, secret: false, goal: 0, have: 0, at: a.at, points: TIERS[tier].points };
    });
  const items = [...listed, ...extra];
  const done = items.filter((a) => a.at);
  const tiers = {};
  for (const t of Object.keys(TIERS)) {
    const all = items.filter((a) => a.tier === t);
    tiers[t] = { done: all.filter((a) => a.at).length, total: all.length };
  }
  return {
    items,
    done: done.length,
    total: items.length,
    points: done.reduce((s, a) => s + a.points, 0),
    maxPoints: items.reduce((s, a) => s + a.points, 0),
    tiers,
    complete: listed.length > 0 && listed.every((a) => a.at),
  };
}
