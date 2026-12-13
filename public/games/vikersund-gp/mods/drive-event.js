// Vikersund GP mods: the drive to Bislett as an event of the Oslo Games. See vikersund-gp/DRIVE.md, section 8.
//
// olympics.js starts an event of kind 'drive' here (vgp.driveEvent.start(state)) and gets it back through its own
// finish(): no medal, no field, no ceremony. Before: a card with the errand and the clock. The run is drive.js's
// (vgp.drive.run); it ends at the rear door (the arrival, 8.2). After: on time, the card of the opening and on into the
// first event; too late, "the ceremony waited", Try again or Go on. Achievements: drive-on-time, drive-clean,
// drive-chauffeur (8.3).
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const TX = {
    title: { en: 'The drive to Bislett', nb: 'Kjøreturen til Bislett' },
    sub: { en: 'Oslo 1952 · the opening', nb: 'Oslo 1952 · åpningen' },
    errand: {
      en: 'Friday 15 February 1952, a little before one. Princess Ragnhild is to open the VI Olympic Winter Games at Bislett, and the court\'s car is waiting at the Palace steps. Drive her there before the ceremony starts.',
      nb: 'Fredag 15. februar 1952, litt før ett. Prinsesse Ragnhild skal åpne de VI olympiske vinterleker på Bislett, og hoffets bil venter ved Slottstrappen. Kjør henne dit før seremonien begynner.',
    },
    clock: { en: 'Time to the ceremony: %1', nb: 'Tid til seremonien: %1' },
    hints: {
      en: 'Snow and ice on the streets, trams that never give way, people who step out. The horn (H) warns them; each person hit costs %1 s.',
      nb: 'Snø og is i gatene, trikker som aldri viker, folk som går ut i gata. Hornet (H) varsler dem; hver person du kjører på koster %1 s.',
    },
    best: { en: 'Your best: %1', nb: 'Din beste: %1' },
    go: { en: 'Drive', nb: 'Kjør' },
    opened: {
      en: 'Bislett, 15 February 1952. Princess Ragnhild declares the VI Olympic Winter Games open.',
      nb: 'Bislett, 15. februar 1952. Prinsesse Ragnhild erklærer de VI olympiske vinterleker for åpnet.',
    },
    waited: { en: 'The ceremony waited. %1 seconds late.', nb: 'Seremonien ventet. %1 sekunder for sent.' },
    lateTitle: { en: 'Too late', nb: 'For sent' },
    again: { en: 'Try again', nb: 'Prøv igjen' },
    goOn: { en: 'Go on', nb: 'Gå videre' },
    left: { en: 'Time left', nb: 'Tid igjen' },
    over: { en: 'Late by', nb: 'For sent med' },
    people: { en: 'People hit', nb: 'Påkjørte' },
    knocks: { en: 'Knocks', nb: 'Smeller' },
    near: { en: 'Near misses', nb: 'Nære på' },
    parked: { en: 'Parked like a chauffeur', nb: 'Parkert som en sjåfør' },
  };
  const t = (o, ...a) => {
    let s = vgp.t(o);
    a.forEach((v, i) => (s = s.replace(`%${i + 1}`, v)));
    return s;
  };
  const el = (tag, cls, kids) => vgp.el(tag, cls, kids);

  vgp.ready((game) => {
    const kit = () => vgp.olympics.kit;
    const diff = () => game.settings?.difficulty || 'normal';
    let E = null; // the event under way

    /** olympics.js hands over here. */
    function start(state) {
      E = { state, tries: 0 };
      before();
    }

    function clockOf() {
      const D = globalThis.DriveTown?.DIFF?.[diff()] || { clock: 115, penalty: 5 };
      return D;
    }

    function before() {
      const k = kit();
      const D = clockOf();
      const best = vgp.store.get('drive.v1', {}).best?.[diff()];
      k.panel({
        title: t(TX.title),
        sub: t(TX.sub),
        body: [k.note(t(TX.errand)), k.note(t(TX.clock, vgp.drive.fmt(D.clock)), 'strong'), k.note(t(TX.hints, String(D.penalty))), best ? k.note(t(TX.best, vgp.drive.fmt(best))) : null].filter(Boolean),
        buttons: [
          { label: t(TX.go), fn: () => drive() },
          { label: k.t(k.T.quit), kind: 'ghost', fn: () => k.askQuit(before) },
        ],
        onEsc: () => k.askQuit(before),
      });
    }

    async function drive() {
      const k = kit();
      const mine = E;
      k.close();
      E.tries++;
      let res;
      try {
        res = await vgp.drive.run({ difficulty: diff(), opening: E.tries === 1 }); // the opening's shots once (7.2)
      } catch (err) {
        console.error('[vgp] the drive failed', err);
        res = { status: 'left' };
      }
      if (E !== mine) return;
      if (res.status === 'left') {
        E = null;
        vgp.drive.leave();
        return k.abandon(true);
      }
      award(res);
      if (res.status === 'ok') done(res);
      else late(res);
    }

    function award(res) {
      const a = vgp.achievements;
      if (res.status !== 'ok') return;
      a?.award('drive-on-time');
      if (res.hits === 0 && res.people === 0) a?.award('drive-clean');
      if (res.parked) a?.award('drive-chauffeur');
    }

    function rows(res) {
      const k = kit();
      const f = vgp.drive.fmt;
      const list = [
        res.left >= 0 ? [t(TX.left), f(res.left)] : [t(TX.over), f(-res.left)],
        [t(TX.people), String(res.people || 0)],
        [t(TX.knocks), String(res.hits || 0)],
        [t(TX.near), String(res.nearMiss || 0)],
      ];
      const best = vgp.store.get('drive.v1', {}).best?.[diff()];
      if (best) list.push([t(TX.best, '').replace(/[:\s]+$/, ''), f(best)]);
      return el('div', 'vgp-drv-rows', [...list.map(([a, b]) => el('div', '', [el('span', '', a), el('b', '', b)])), res.parked ? el('div', 'vgp-drv-parked', t(TX.parked)) : null].filter(Boolean));
    }

    /** too late: the ceremony waited; try again, or go on all the same */
    function late(res) {
      const k = kit();
      k.panel({
        title: t(TX.lateTitle),
        sub: t(TX.sub),
        body: [k.note(t(TX.waited, String(Math.ceil(-res.left))), 'strong'), rows(res)],
        buttons: [
          { label: t(TX.again), fn: () => drive() },
          { label: t(TX.goOn), kind: 'ghost', fn: () => done(res) },
        ],
        onEsc: () => done(res),
      });
    }

    /** the opening is declared (or the Games begin all the same): olympics.js's own finish, with no medal */
    function done(res) {
      const k = kit();
      E = null;
      const onTime = res.status === 'ok';
      k.finish({
        place: onTime ? 1 : 0,
        points: res.left,
        time: res.time,
        podium: [],
        board: rows(res),
        headline: onTime ? t(TX.opened) : t(TX.waited, String(Math.ceil(-res.left))),
      });
    }

    vgp.driveEvent = { start, get current() { return E; } };
  });
})();
