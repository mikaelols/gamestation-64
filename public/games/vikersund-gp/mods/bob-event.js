// Vikersund GP mods: the four-man bobsleigh of Chamonix 1924 as an Olympic event. See vikersund-gp/BOBSLEIGH.md,
// section 8.
//
// olympics.js starts an event of kind 'bob' here (vgp.bobEvent.start(state)) and gets it back through its own
// finish() with a total time. In between: the opening (in a run of the Games, and once when played alone), the real
// field of 2 and 3 February 1924 with its real run times, the player as sled number 10 starting fifth in the first
// heat, four heats (or one or two: a choice on the event's card, remembered), the chalk board between heats, and the
// heats themselves (bob.js). A sled out in a heat is out of the event; on easy the player may start that heat again
// once, with 5 s added.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // the field (8.1), from Olympedia and the English Wikipedia (2026-12-16): the sled's number, its name, the nation,
  // the pilot and crew, and its four runs in seconds (null: did not start that run). `crash`: out in the first run.
  const FIELD = [
    { no: 1, sled: { en: 'Switzerland I, “Acrobate”', nb: 'Sveits I, «Acrobate»' }, nation: 'SUI', pilot: 'Eduard Scherrer', crew: 'Alfred Neveu, Alfred Schläppi, Heinrich Schläppi', runs: [87.39, 86.6, 85.02, 86.53] },
    { no: 2, sled: { en: 'France I', nb: 'Frankrike I' }, nation: 'FRA', pilot: 'Émile Legrand', crew: 'Gabriel Izard, Jacques Jany, Fernand Legrand', runs: [269.01, null, null, null], crash: true },
    { no: 3, sled: { en: 'Great Britain I', nb: 'Storbritannia I' }, nation: 'GBR', pilot: 'William Horton', crew: 'Archibald Crabbe, Gerard Fairlie, George Pim', runs: [102.33, 101.28, 98.58, 98.52] },
    { no: 4, sled: { en: 'Great Britain II', nb: 'Storbritannia II' }, nation: 'GBR', pilot: 'Ralph Broome', crew: 'Thomas Arnold, Alexander Richardson, Rodney Soher', runs: [88.73, 88.67, 85.76, 85.67] },
    { no: 5, sled: { en: 'France II', nb: 'Frankrike II' }, nation: 'FRA', pilot: 'Antony Berg', crew: "Henri Aldebert, Georges André, Jean de Suarez d'Aulan", runs: [99.35, 94.99, 96.68, 91.93] },
    { no: 6, sled: { en: 'Belgium I', nb: 'Belgia I' }, nation: 'BEL', pilot: 'Charles Mulder', crew: 'René Mortiaux, Paul Van den Broeck, Victor Verschueren, Henri Willems', runs: [89.89, 94.22, 89.98, 88.2] },
    { no: 7, sled: { en: 'Italy I', nb: 'Italia I' }, nation: 'ITA', pilot: 'Lodovico Obexer', crew: 'Massimo Fink, Paolo Herbert, Giuseppe Steiner, Aloise Trenker', runs: [113.0, 109.69, 108.73, 103.99] },
    { no: 8, sled: { en: 'Italy II', nb: 'Italia II' }, nation: 'ITA', pilot: 'Luigi Tornielli di Borgolavezzaro', crew: 'Adolfo Bocchi, Leonardo Bonzi, Alfredo Spasciani, Alberto Visconti', runs: [248.44, null, null, null], crash: true },
    { no: 9, sled: { en: 'Switzerland II, “Kismet”', nb: 'Sveits II, «Kismet»' }, nation: 'SUI', pilot: 'Charley Stoffel', crew: 'Alois Faigle, Anton Guldener, Edmond La Roche', runs: [338.0, null, null, null], crash: true },
  ];
  // the badge on the sweater, in the nation's first colour (as olympic-1924.js's WOOL)
  const BADGE = { NOR: '#ba0c2f', SWE: '#1d5c94', FIN: '#24427a', USA: '#2a3160', SUI: '#b81d1d', FRA: '#24407a', ITA: '#2f6b3a', CZE: '#24427a', SVK: '#24427a', POL: '#a8243a', AUT: '#b0202e', GER: '#2a2a2a', JPN: '#a8243a', CAN: '#b0202e', SLO: '#24427a', EST: '#24427a', UKR: '#24508f', KAZ: '#1f7f95', BUL: '#2f6b3a', CHN: '#a8243a', GBR: '#1f2f6b', BEL: '#2a2a2a' };
  const DIFF = { easy: 1.03, normal: 1, hard: 0.985 };
  const TX = {
    heat: { en: (n) => `Heat ${n}`, nb: (n) => `Omgang ${n}` },
    heats: { en: 'Heats', nb: 'Omganger' },
    total: { en: 'Total', nb: 'Sum' },
    toStart: { en: 'To the start', nb: 'Til start' },
    you: { en: 'You', nb: 'Du' },
    yourSled: { en: 'Your sled', nb: 'Din bob' },
    first: { en: 'You are sled No 10, a guest starter, and go fifth in the first heat.', nb: 'Du er bob nr. 10, gjest i feltet, og starter som nummer fem i første omgang.' },
    order: { en: (n, of) => `You start ${n} of ${of}.`, nb: (n, of) => `Du starter som nummer ${n} av ${of}.` },
    ahead: { en: (who, d) => `${who} is ${d} s ahead of you.`, nb: (who, d) => `${who} er ${d} s foran deg.` },
    behind: { en: (who, d) => `${who} is ${d} s behind you.`, nb: (who, d) => `${who} er ${d} s bak deg.` },
    snow: {
      en: ['Saturday, the first heat: the snow is fresh and slow.', 'The track is cut up after the first heat: slower than the morning.', 'Sunday morning: the snow froze overnight and is at its fastest.', 'Sunday, the last heat: the rakes have cut it again.'],
      nb: ['Lørdag, første omgang: snøen er fersk og treg.', 'Banen er oppkjørt etter første omgang: tregere enn om morgenen.', 'Søndag morgen: snøen frøs i natt og er på sitt raskeste.', 'Søndag, siste omgang: rivene har skåret den opp igjen.'],
    },
    days: { en: ['Saturday 2 February', 'Saturday 2 February', 'Sunday 3 February', 'Sunday 3 February'], nb: ['Lørdag 2. februar', 'Lørdag 2. februar', 'Søndag 3. februar', 'Søndag 3. februar'] },
    chute: { en: 'chute', nb: 'velt' },
    out: { en: 'out', nb: 'ute' },
    youOut: { en: 'Your sled is out of the event.', nb: 'Bobben din er ute av øvelsen.' },
    restart: { en: 'Start this heat again (+5 s)', nb: 'Start omgangen på nytt (+5 s)' },
    giveUp: { en: 'Accept it', nb: 'Godta det' },
    restartWhy: { en: 'Easy: one restart of the heat, with 5 s added.', nb: 'Lett: én ny start av omgangen, med 5 s lagt til.' },
    choice: { en: 'Heats', nb: 'Omganger' },
    choice4: { en: 'four (as in 1924)', nb: 'fire (som i 1924)' },
    choice2: { en: 'two', nb: 'to' },
    choice1: { en: 'one', nb: 'én' },
    clean: { en: 'Not a wall touched.', nb: 'Ikke borti en vegg.' },
  };
  const t = (x, ...a) => {
    const v = vgp.t(x);
    return typeof v === 'function' ? v(...a) : v;
  };
  const fmt = (s) => (vgp.bob?.fmt ? vgp.bob.fmt(s) : s == null ? '–' : s.toFixed(2));
  const hund = (s) => Math.round(s * 100) / 100;
  const gauss = () => {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const STORE = 'vgp.bob.v1';
  const AUTO = new URLSearchParams(location.search).get('auto') === '1';

  vgp.ready((game) => {
    const K = () => vgp.olympics?.kit;
    const el = vgp.el;
    let E = null;

    const heatsWanted = (inRun) => vgp.store.get(STORE, {}).heats?.[inRun ? 'run' : 'alone'] ?? (inRun ? 2 : 4);
    const setHeats = (inRun, n) => {
      const all = vgp.store.get(STORE, {});
      all.heats = { ...(all.heats || {}), [inRun ? 'run' : 'alone']: n };
      vgp.store.set(STORE, all);
    };

    async function start(state) {
      const k = K();
      const diff = DIFF[game.settings?.difficulty] ?? 1;
      const field = FIELD.map((f) => ({
        ...f,
        name: f.pilot,
        times: f.runs.map((r) => (r == null ? null : hund(r * (f.crash ? 1 : (1 + 0.003 * gauss()) * diff)))),
      }));
      const me = { no: 10, me: true, nation: state.nation, name: k ? k.t(k.T.you) : t(TX.you), pilot: k ? k.t(k.T.you) : t(TX.you), sled: TX.yourSled, times: [], out: false, restartUsed: false, walls: 0 };
      E = { state, field, me, all: [...field, me], heat: 0, heats: heatsWanted(state.inRun), teach: { calls: 0 } }; // teach: the bob calls that carried the sentence (6.2), over the event's heats
      state.field = E.all;
      k?.close();
      vgp.ui()?.classList.add('vgp-oly-1924');
      const store = vgp.store.get(STORE, {});
      const mine = E;
      if (state.inRun || !store.openingSeen) {
        vgp.ui()?.classList.add('vgp-ceremony');
        try {
          await vgp.bob.opening({ runs: E.heats });
        } finally {
          vgp.ui()?.classList.remove('vgp-ceremony');
        }
        vgp.store.set(STORE, { ...vgp.store.get(STORE, {}), openingSeen: true });
      } else await vgp.bobWorld?.enter();
      if (E !== mine) return;
      before();
    }

    // a sled's total over the heats run so far, and whether it is still in
    const totalOf = (a, n = E.heat) => {
      let s = 0;
      for (let h = 0; h < n; h++) {
        const x = a.times[h];
        if (x == null) return null;
        s += x;
      }
      return s;
    };
    const outOf = (a) => (a.me ? a.out : !!a.crash);
    function ranked(n = E.heat) {
      const list = E.all.map((a) => ({ a, tot: outOf(a) ? null : totalOf(a, n) }));
      list.sort((x, y) => (x.tot == null) - (y.tot == null) || (x.tot ?? 0) - (y.tot ?? 0) || x.a.no - y.a.no);
      let place = 0;
      return list.map((r, i) => ({ ...r, place: r.tot == null ? '–' : (place = i + 1) }));
    }
    /** the chalk board: No, the flag, the pilot, each heat's time, the total */
    function board(n = E.heat) {
      const k = K();
      const heads = [...Array.from({ length: E.heats }, (_, h) => `${h + 1}`), t(TX.total)];
      const rows = ranked(n).map(({ a, tot, place }) => ({
        place,
        nation: a.nation,
        name: `No ${a.no} · ${a.pilot}`,
        me: !!a.me,
        faded: outOf(a) && !a.me,
        cells: [
          ...Array.from({ length: E.heats }, (_, h) => (h >= n ? '' : a.times[h] == null ? (h === 0 && (a.crash || a.out) ? `${t(TX.chute)}${a.times[0] != null ? ' ' + fmt(a.times[0]) : ''}` : '') : (a.crash && h === 0 ? `${t(TX.chute)} ${fmt(a.times[h])}` : fmt(a.times[h])))),
          tot == null ? (outOf(a) ? t(TX.out) : '') : fmt(tot),
        ],
      }));
      return el('div', 'vgp-bob-board', k.table(heads, rows, 1924));
    }
    /** the order of a heat: by number in the first, then slowest first; sleds that are out do not start */
    function order(h) {
      const live = E.all.filter((a) => !outOf(a) || (h === 0 && a.crash));
      if (h === 0) {
        const list = FIELD.map((f) => E.all.find((a) => a.no === f.no));
        list.splice(4, 0, E.me);
        return list;
      }
      return live.filter((a) => !outOf(a)).sort((x, y) => (totalOf(y, h) ?? 0) - (totalOf(x, h) ?? 0));
    }

    function heatChoice() {
      if (E.heat > 0) return null;
      const opt = (n, label) => el('button', `mb-btn small ${E.heats === n ? 'primary' : 'ghost'}`, t(label), {
        type: 'button',
        'aria-pressed': String(E.heats === n),
        onclick: () => {
          E.heats = n;
          setHeats(E.state.inRun, n);
          before();
        },
      });
      return el('div', 'vgp-drv-town vgp-bob-choice', [el('span', '', `${t(TX.choice)}:`), opt(4, TX.choice4), opt(2, TX.choice2), opt(1, TX.choice1)]);
    }

    function before() {
      const k = K();
      const h = E.heat;
      const ord = order(h);
      const pos = ord.indexOf(E.me) + 1;
      const body = [k.note(t(TX.snow)[h], 'strong')];
      if (h === 0) body.push(k.note(t(TX.first)));
      else {
        body.push(k.note(t(TX.order, pos, ord.length)));
        const r = ranked(h);
        const i = r.findIndex((x) => x.a.me);
        if (i > 0 && r[i - 1].tot != null && r[i].tot != null) body.push(k.note(t(TX.ahead, r[i - 1].a.pilot, (r[i].tot - r[i - 1].tot).toFixed(2))));
        if (i >= 0 && r[i + 1]?.tot != null && r[i].tot != null) body.push(k.note(t(TX.behind, r[i + 1].a.pilot, (r[i + 1].tot - r[i].tot).toFixed(2))));
        body.push(board(h));
      }
      const ch = heatChoice();
      if (ch) body.push(ch);
      // the board's shot: the start, the crew waiting
      const sp = vgp.bobWorld?.startPlace;
      if (sp) vgp.bobWorld.view({ from: [sp.p[0] + sp.f[0] * 6 + sp.L[0] * 6, sp.p[1] + 3, sp.p[2] + sp.f[2] * 6 + sp.L[2] * 6], look: [sp.p[0] - sp.f[0] * 4, sp.p[1] + 0.5, sp.p[2] - sp.f[2] * 4], fov: 55 });
      k.panel({
        title: `${t(TX.heat, h + 1)} · ${vgp.bob.MANCHE[h + 1]}`,
        sub: `Chamonix 1924 · ${t(E.state.ev.name)} · ${t(TX.days)[h]}`,
        className: 'vgp-p24',
        body,
        buttons: [
          { label: t(TX.toStart), fn: () => run() },
          { label: k.t(k.T.quit), kind: 'ghost', fn: () => k.askQuit(before) },
        ],
        onEsc: () => k.askQuit(before),
      });
    }

    /** the leader's splits for this heat: the driver's, scaled to the leader's real time */
    function leaderSplits(h) {
      const BP = window.BobPhysics, BT = window.BobTrack;
      const tr = vgp.bobWorld?.trackOf?.();
      if (!BP || !BT || !tr) return null;
      const ref = BP.reference(tr, 'bob1924', h + 1, BT);
      const best = E.field.filter((a) => !a.crash && a.times[h] != null).sort((x, y) => x.times[h] - y.times[h])[0];
      if (!best || !ref?.time) return null;
      const k = best.times[h] / ref.time;
      return { name: best.pilot, time: best.times[h], splits: ref.splits.map((s) => s * k) };
    }

    async function run(extra = 0) {
      const k = K();
      const mine = E;
      k.close();
      const h = E.heat;
      const res = await vgp.bob.run({
        heat: h + 1,
        help: game.settings?.difficulty || 'normal',
        number: 10,
        nation: E.me.nation,
        paint: BADGE[E.me.nation] || '#3d4a5c',
        title: t(E.state.ev.name),
        leader: leaderSplits(h),
        auto: AUTO, // ?auto=1: the driver runs the heats (for testing)
        teach: E.teach,
      });
      if (E !== mine) return;
      if (res.quit) {
        E = null;
        vgp.bob.leave();
        k.abandon(true);
        return;
      }
      if (res.out) {
        // easy: one restart of the heat, with 5 s added
        if (game.settings?.difficulty === 'easy' && !E.me.restartUsed) {
          E.me.restartUsed = true;
          const again = await new Promise((resolve) => {
            k.panel({
              title: t(vgp.bob.TX[res.out === 'over' ? 'over' : 'overturn']),
              sub: `${t(TX.heat, h + 1)} · ${vgp.bob.MANCHE[h + 1]}`,
              className: 'vgp-p24',
              body: [k.note(t(TX.restartWhy))],
              buttons: [
                { label: t(TX.restart), fn: () => resolve(true) },
                { label: t(TX.giveUp), kind: 'ghost', fn: () => resolve(false) },
              ],
            });
          });
          if (E !== mine) return;
          if (again) return run(extra + 5);
        }
        E.me.out = true;
        E.heat = E.heats;
        return after();
      }
      E.me.times[h] = hund(res.time + extra);
      E.me.walls += res.wallHits || 0;
      E.heat++;
      if (E.heat >= E.heats) return after();
      before();
    }

    function after() {
      const k = K();
      const r = ranked(E.heats);
      const me = r.find((x) => x.a.me);
      const place = me.tot == null ? 0 : me.place;
      const podium = r.filter((x) => typeof x.place === 'number' && x.place <= 3).map((x) => ({ name: x.a.me ? x.a.name : `${x.a.pilot}`, nation: x.a.nation, player: !!x.a.me, place: x.place }));
      const notes = [];
      if (E.me.out) notes.push(k.note(t(TX.youOut), 'bad'));
      else if (E.me.walls === 0) {
        notes.push(k.note(t(TX.clean), 'good'));
        // "Not a scratch": every heat of an event without touching a wall
        vgp.achievements?.award('bob-clean');
      }
      const b = el('div', 'vgp-bob-final', [...notes, board(E.heats)]);
      if (place === 1) vgp.achievements?.award('bob-gold-1924');
      const best = vgp.store.get(STORE, {});
      const tot = me.tot;
      if (tot != null && E.heats === 4 && (!best.bestTotal || tot < best.bestTotal)) vgp.store.set(STORE, { ...best, bestTotal: tot });
      E = null;
      vgp.bob.leave();
      // the final board in the 1924 dress; olympics.js's restoreGame() takes it off through vgp.bob.leave()
      vgp.ui()?.classList.add('vgp-oly-1924');
      vgp.bob.dressed = true;
      k.finish({ place, points: tot ?? 0, time: tot ?? undefined, podium, board: b });
    }

    vgp.bobEvent = { start, FIELD, BADGE, get current() { return E; } };
  });
})();
