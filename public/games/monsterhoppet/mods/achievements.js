// Achievements for Vikersund GP: which ones a jump earns, and what the player has so far.
//
// The list (id, title, text, tier, goal, secret) is the game's game.json, the same list the Gamestation shelf shows.
// What is earned is kept here in the browser, so the game knows it too (for the menu button and the locker's unlocks),
// and each new one is also reported to the shelf when the game runs inside it.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const POINTS = { bronze: 10, silver: 25, gold: 50 };
  // the game's folder name: the shelf files what it knows under "<folder>:<id>"
  const SLUG = (location.pathname.match(/\/games\/([^/]+)\//) || [])[1] || 'monsterhoppet';
  const KEY = 'achievements.v1';

  let list = [];
  const state = vgp.store.get(KEY, { earned: {}, progress: {} });

  // What the shelf already has on record (same site, so it can be read): nothing earned earlier is lost.
  try {
    const shelf = JSON.parse(localStorage.getItem('gs64:achievements') || 'null');
    for (const [key, entry] of Object.entries(shelf?.reported || {})) {
      if (key.startsWith(`${SLUG}:`) && !state.earned[entry.id]) state.earned[entry.id] = entry.at || Date.now();
    }
    for (const [key, n] of Object.entries(shelf?.progress || {})) {
      if (key.startsWith(`${SLUG}:`)) {
        const id = key.slice(SLUG.length + 1);
        state.progress[id] = Math.max(state.progress[id] || 0, n);
      }
    }
  } catch {
    /* no shelf record here */
  }

  const save = () => vgp.store.set(KEY, state);
  const toShelf = (msg) => parent !== window && parent.postMessage(msg, '*');
  const def = (id) => list.find((a) => a.id === id);

  const api = (vgp.achievements = {
    /** Every achievement of the game: { id, title, text, tier, goal, secret, points, at, have }. */
    all() {
      return list.map((a) => ({
        ...a,
        points: POINTS[a.tier] || POINTS.bronze,
        at: state.earned[a.id] || 0,
        have: a.goal ? Math.min(a.goal, state.progress[a.id] || 0) : 0,
      }));
    },
    has: (id) => !!state.earned[id],
    count: () => list.filter((a) => state.earned[a.id]).length,
    total: () => list.length,
    points: () => list.reduce((sum, a) => sum + (state.earned[a.id] ? POINTS[a.tier] || POINTS.bronze : 0), 0),
    maxPoints: () => list.reduce((sum, a) => sum + (POINTS[a.tier] || POINTS.bronze), 0),

    award(id) {
      if (state.earned[id]) return false;
      state.earned[id] = Date.now();
      save();
      toShelf({ type: 'gs64:achievement', id });
      const a = def(id);
      // inside the shelf, the shelf announces it; on its own, the game does
      if (a && parent === window) vgp.toast(`★ ${a.title}`);
      vgp.emit('achievement', a || { id });
      return true;
    },

    /** Count towards an achievement with a goal (metres flown, ...). Reaching the goal awards it. */
    progress(id, add) {
      const a = def(id);
      if (!(add > 0) || state.earned[id]) return;
      state.progress[id] = (state.progress[id] || 0) + add;
      save();
      toShelf({ type: 'gs64:progress', id, add });
      if (a?.goal && state.progress[id] >= a.goal) api.award(id);
      else vgp.emit('achievement', null);
    },
  });

  fetch('./game.json')
    .then((r) => r.json())
    .then((json) => {
      list = (json.achievements || []).filter((a) => a && a.id).map((a) => ({ ...a, text: a.text || a.description || '' }));
      vgp.emit('achievement', null); // the menu button can show its count now
    })
    .catch(() => {});

  // ---------- the locker: changing what the jumper wears ----------
  vgp.ready(() => {
    const locker = vgp.locker;
    if (!locker) return;
    const { pick, setBib } = locker;
    locker.pick = (kind, id) => {
      const before = locker.current()[kind];
      const ok = pick(kind, id);
      if (ok && before !== id) api.award('fashion-passion');
      return ok;
    };
    locker.setBib = (n) => {
      const before = locker.current().bib;
      setBib(n);
      if (locker.current().bib !== before) api.award('fashion-passion');
    };
  });

  // ---------- the rules: what a scored jump earns ----------

  let fallsInARow = 0;
  let lastLanded = null; // distance of the previous jump, when it was landed

  vgp.on('result', (r) => {
    const marks = vgp.game?.hill?.marks || {};
    const K = marks.K || 200;
    const HS = marks.HS || 240;
    const fell = r.touchdown?.kind === 'fall';
    const bonus = r.bonus || {};
    const judges = Array.isArray(r.judges) ? r.judges : [];
    const { award } = api;

    fallsInARow = fell ? fallsInARow + 1 : 0;
    if (fallsInARow >= 3) award('snow-angel');
    if (r.distance > 0) api.progress('hill-collector', Math.round(r.distance));
    if (bonus.bells > 0) award('golden-bell');
    if (bonus.hits >= 1) award('bird-strike');
    if (bonus.hits >= 3) award('pinball');
    if (bonus.nearMisses >= 3) award('daredevil');
    if (r.takeoff?.grade === 'missed') award('forgot-to-jump');
    if (Number.isFinite(r.total) && r.total < 20) award('participation');
    if (fell) {
      if (r.distance >= K) award('so-close');
      lastLanded = null;
      return;
    }
    award('first-flight');
    if (r.touchdown?.kind === 'telemark') award('telemark');
    if (r.touchdown?.kind === 'telemark' && r.distance < 100) award('show-off');
    if (r.distance < 100) award('bunny-hop');
    if (r.distance >= K) award('k-point');
    if (r.distance >= HS) award('hill-size');
    if (r.beatsHillRecord) award('hill-record');
    if (judges.some((j) => j >= 20)) award('perfect-20');
    if (r.distance >= K && judges.length && judges.every((j) => j <= 14)) award('ugly-but-long');
    if (r.distance >= K && r.windAvg < -0.5) award('tailwind');
    if (lastLanded != null && Math.abs(r.distance - lastLanded) <= 0.5) award('deja-vu');
    lastLanded = r.distance;
  });
})();
