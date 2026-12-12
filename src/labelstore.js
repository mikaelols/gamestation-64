// Your own label art, kept in this browser (IndexedDB, because images are too big for localStorage).
//
// Each game can have two pictures:
//  - a front label, which replaces the label printed on the cartridge, and
//  - a shine mask: white where the label should be shiny (foil), black where it should stay matte.
//
// A game folder can also carry them as files (label.png and label-mask.png, see the README). What
// you upload here wins over the files, and "Reset" goes back to them.

import config from './config.js';

const DB = 'gs64';
const STORE = 'labels';

let dbPromise = null;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('No IndexedDB here.'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('The database is blocked.'));
  });
  return dbPromise;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(result.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Everything saved, as { slug: { label: Blob | null, mask: Blob | null } }. Never throws. */
export async function loadAll() {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const out = {};
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return resolve(out);
        out[cursor.key] = cursor.value;
        cursor.continue();
      };
      req.onerror = () => resolve(out);
    });
  } catch {
    return {};
  }
}

/** Is saving possible at all? (Not in some private windows.) */
export async function canSave() {
  try {
    await open();
    return true;
  } catch {
    return false;
  }
}

/** Save one picture for a game. `which` is "label" or "mask"; pass null to remove it. */
export async function setPicture(slug, which, blob) {
  const current = (await run('readonly', (s) => s.get(slug))) || { label: null, mask: null };
  const next = { ...current, [which]: blob || null };
  if (!next.label && !next.mask) await run('readwrite', (s) => s.delete(slug));
  else await run('readwrite', (s) => s.put(next, slug));
  return next;
}

const urls = new Map(); // `${slug}:${which}` -> object URL, so the old one can be released

/** An address for a saved picture that an <img> can load (and revoke the previous one). */
export function urlFor(slug, which, blob) {
  const key = `${slug}:${which}`;
  const old = urls.get(key);
  if (old) URL.revokeObjectURL(old);
  if (!blob) {
    urls.delete(key);
    return '';
  }
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}

/**
 * Put what was saved onto the games, before the cartridges are drawn. The folder's own files are
 * kept as `defaultLabel` / `defaultMask`, so a reset can go back to them.
 */
export async function applyOverrides(games) {
  for (const g of games) {
    g.defaultLabel = g.label || '';
    g.defaultMask = g.labelMask || '';
  }
  const saved = await loadAll();
  // a game whose folder was renamed keeps the pictures it had under its old slug
  for (const [from, to] of Object.entries(config.renamedGames || {})) {
    if (!saved[from]) continue;
    if (!saved[to]) {
      saved[to] = saved[from];
      try {
        await run('readwrite', (s) => s.put(saved[to], to));
      } catch {
        /* kept for this visit only */
      }
    }
    delete saved[from];
    run('readwrite', (s) => s.delete(from)).catch(() => {});
  }
  for (const g of games) {
    const mine = saved[g.slug];
    if (!mine) continue;
    if (mine.label) g.label = urlFor(g.slug, 'label', mine.label);
    if (mine.mask) g.labelMask = urlFor(g.slug, 'mask', mine.mask);
  }
  return saved;
}
