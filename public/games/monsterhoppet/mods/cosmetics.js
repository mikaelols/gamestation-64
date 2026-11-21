// The locker: what the jumper can wear, what unlocks it, and what is picked.
//
// Three shelves (skis, suit, helmet) and a bib number. Some things are free from the start; the rest unlock with
// achievement points (bronze 10, silver 25, gold 50) or with one particular achievement. The pick is kept in the
// browser. jumper-kit.js paints whatever is picked; menu.js has the screen.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // `unlock`: { points: n } = that many achievement points, { achievement: id } = that achievement, none = free.
  const CATALOGUE = {
    ski: [
      { id: 'vikersund', name: { en: 'Vikersund yellow', nb: 'Vikersund gul' }, note: { en: 'The house skis.', nb: 'Husets ski.' } },
      { id: 'retro90', name: { en: '90s retro', nb: '90-talls retro' }, note: { en: 'Neon, zigzags and attitude.', nb: 'Neon, sikksakk og holdning.' }, unlock: { points: 30 } },
      { id: 'wood1952', name: { en: '1952 wooden', nb: 'Treski fra 1952' }, note: { en: 'Hickory, tar and leather straps.', nb: 'Hickory, tjære og lærreimer.' }, unlock: { achievement: 'telemark' } },
      { id: 'carbon', name: { en: 'Modern carbon', nb: 'Moderne karbon' }, note: { en: 'Woven carbon, as light as the rules allow.', nb: 'Vevd karbon, så lett som reglene tillater.' }, unlock: { points: 150 } },
    ],
    suit: [
      { id: 'classic', name: { en: 'Classic', nb: 'Klassisk' }, note: { en: 'In your colour from Settings.', nb: 'I fargen din fra Innstillinger.' } },
      { id: 'norway', name: { en: 'National team', nb: 'Landslaget' }, note: { en: 'Red, white and blue.', nb: 'Rødt, hvitt og blått.' }, unlock: { points: 50 } },
      { id: 'knit1952', name: { en: '1952 knitwear', nb: 'Strikk fra 1952' }, note: { en: 'A wool sweater and plus-fours.', nb: 'Ullgenser og nikkers.' }, unlock: { points: 75 } },
      { id: 'stealth', name: { en: 'Stealth', nb: 'Stealth' }, note: { en: 'Black carbon with a neon trim.', nb: 'Svart karbon med neonkant.' }, unlock: { points: 120 } },
      { id: 'gold', name: { en: 'Record holder', nb: 'Rekordholder' }, note: { en: 'Gold. You earned it.', nb: 'Gull. Du har fortjent det.' }, unlock: { achievement: 'hill-record' } },
    ],
    helmet: [
      { id: 'classic', name: { en: 'Classic', nb: 'Klassisk' }, note: { en: 'White, with the flag over the top.', nb: 'Hvit, med flagget over toppen.' } },
      { id: 'leather1952', name: { en: '1952 leather cap', nb: 'Skinnlue fra 1952' }, note: { en: 'Before helmets were a thing.', nb: 'Fra før hjelmen ble påbudt.' }, unlock: { points: 25 } },
      { id: 'chrome', name: { en: 'Chrome', nb: 'Krom' }, note: { en: 'Mirror finish.', nb: 'Speilblank.' }, unlock: { points: 100 } },
      { id: 'gold', name: { en: 'Hill size gold', nb: 'Bakkestørrelse gull' }, note: { en: 'For flying past the hill size.', nb: 'For å fly forbi bakkestørrelsen.' }, unlock: { achievement: 'hill-size' } },
    ],
  };
  const DEFAULTS = { bib: 64, ski: 'vikersund', suit: 'classic', helmet: 'classic' };
  const KEY = 'locker.v1';

  const state = vgp.store.get(KEY, DEFAULTS);
  const clampBib = (n) => Math.min(99, Math.max(1, Math.round(Number(n)) || DEFAULTS.bib));

  const api = (vgp.locker = {
    catalogue: CATALOGUE,
    kinds: ['ski', 'suit', 'helmet'],

    isUnlocked(item) {
      const a = vgp.achievements;
      if (!item.unlock) return true;
      if (item.unlock.achievement) return !!a?.has(item.unlock.achievement);
      return (a?.points() || 0) >= item.unlock.points;
    },
    /** In words: what it takes to open a locked item. */
    requirement(item) {
      if (!item.unlock) return '';
      if (item.unlock.achievement) {
        const def = vgp.achievements?.all().find((x) => x.id === item.unlock.achievement);
        return vgp.t({ en: `Earn "${def?.title || item.unlock.achievement}"`, nb: `Oppnå «${def?.title || item.unlock.achievement}»` });
      }
      return vgp.t({ en: `${item.unlock.points} achievement points`, nb: `${item.unlock.points} prestasjonspoeng` });
    },

    /** What is worn right now. A pick that is (no longer) unlocked falls back to the free one. */
    current() {
      const out = { bib: clampBib(state.bib) };
      for (const kind of api.kinds) {
        const item = CATALOGUE[kind].find((i) => i.id === state[kind]);
        out[kind] = item && api.isUnlocked(item) ? item.id : DEFAULTS[kind];
      }
      return out;
    },

    pick(kind, id) {
      const item = CATALOGUE[kind]?.find((i) => i.id === id);
      if (!item || !api.isUnlocked(item)) return false;
      state[kind] = id;
      vgp.store.set(KEY, state);
      vgp.emit('locker', api.current());
      return true;
    },
    setBib(n) {
      state.bib = clampBib(n);
      vgp.store.set(KEY, state);
      vgp.emit('locker', api.current());
    },
  });

  // a new achievement can open something that is already picked: let the painter look again
  vgp.on('achievement', () => vgp.emit('locker', api.current()));
})();
