// Achievements belong to a game. A game lists the ones it has in its game.json:
//
//   "achievements": [{ "id": "long-jump", "title": "Long jump", "description": "Fly 200 m." }]
//
// and awards one while it is played by posting a message to the page that embeds it:
//
//   parent.postMessage({ type: 'gs64:achievement', id: 'long-jump' }, '*');
//
// (A game may also send `title` and `description` along, for an achievement that is not listed.)
// What a player has earned is kept in this browser. See the README ("Achievements").

const KEY = 'gs64:achievements';

let data = { reported: {} };
const listeners = new Set();

try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (raw && typeof raw.reported === 'object' && raw.reported) data.reported = raw.reported;
} catch {
  /* private mode or bad data: start fresh, kept in memory */
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

/** Run `fn(entry)` whenever a game awards an achievement. Returns a function that stops it. */
export function onUnlock(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A game awarded an achievement. Keyed by game, so two games can use the same id. */
export function unlockFromGame(game, msg) {
  const id = String(msg?.id ?? '').slice(0, 60);
  if (!id) return false;
  const key = `${game.slug}:${id}`;
  if (data.reported[key]) return false;
  const listed = (game.achievements || []).find((a) => a.id === id);
  const entry = {
    slug: game.slug,
    game: game.title,
    id,
    title: String(listed?.title || msg.title || id).slice(0, 60),
    text: String(listed?.text || msg.description || msg.text || '').slice(0, 160),
    at: Date.now(),
  };
  data.reported[key] = entry;
  save();
  for (const fn of listeners) fn(entry);
  return true;
}

/** One game's achievements, for the panel: the ones it lists (earned or not), then any extra earned. */
export function forGame(game) {
  const earned = (id) => data.reported[`${game.slug}:${id}`];
  const listed = (game.achievements || []).map((a) => ({ id: a.id, title: a.title, text: a.text, at: earned(a.id)?.at || 0 }));
  const listedIds = new Set(listed.map((a) => a.id));
  const extra = Object.values(data.reported)
    .filter((a) => a.slug === game.slug && !listedIds.has(a.id))
    .map((a) => ({ id: a.id, title: a.title, text: a.text, at: a.at }));
  const items = [...listed, ...extra];
  return { items, done: items.filter((a) => a.at).length, total: items.length };
}
