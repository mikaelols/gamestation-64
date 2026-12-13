// Vikersund GP mods: the men's speed skating of Oslo 1952 as Olympic events. See vikersund-gp/SKATING.md, step S4.
//
// olympics.js starts an event of kind 'skate' here (vgp.skateEvent.start(state)) and gets it back through its own
// finish(). In between: the Bislett intro, the real 1952 field drawn into pairs with the player in one of them, the
// banner with the WR and the OR, the race against the other skater of the pair, the results to the tenth (equal
// tenths share a place), and the record check.
(() => {
  'use strict';
  const vgp = window.__vgp;
  const P = window.SkatePhysics;
  if (!vgp || !P) return;

  // The records going into the Games, as the request gives them (the 10,000 m WR as the owner decided: 16:32.6)
  const RECORDS = {
    500: { or: 43.1, orBy: 'Finn Helgesen, 1948', wr: 41.8, wrBy: 'Hans Engnestangen, 1938' },
    1500: { or: 137.6, orBy: 'Sverre Farstad, 1948', wr: 133.8, wrBy: 'Hans Engnestangen, 1939' },
    5000: { or: 499.6, orBy: 'Ivar Ballangrud, 1936', wr: 487.3, wrBy: 'Hjalmar Andersen, 1951' },
    10000: { or: 1044.3, orBy: 'Ivar Ballangrud, 1936', wr: 992.6, wrBy: 'Hjalmar Andersen, 1952' },
  };
  // The 1952 fields, from the English Wikipedia results tables (checked 2026-12-12, vikersund-gp/SKATING.md section 5):
  // the top finishers and a spread further down, each name, nation and time as the page has it. Skaters of nations
  // without a flag here (GBR, HUN, AUS, BEL) are left out, and so is Finn Helgesen (500 m, 44.0 but placed 5th
  // behind his pair-mate Johansen), whom the tie rule would give a bronze he did not get.
  const FIELD = {
    500: [['Ken Henry', 'USA', 43.2], ['Don McDermott', 'USA', 43.9], ['Gordon Audley', 'CAN', 44.0], ['Arne Johansen', 'NOR', 44.0], ['Hroar Elvenes', 'NOR', 44.1], ['Kiyotaka Takabayashi', 'JPN', 44.1], ['Toivo Salonen', 'FIN', 44.2], ['Johnny Werket', 'USA', 44.5], ['Frank Stack', 'CAN', 44.8], ['Wim van der Voort', 'NED', 45.3], ['Theo Meding', 'GER', 46.8], ['Guido Citterio', 'ITA', 48.2]],
    1500: [['Hjalmar Andersen', 'NOR', 140.4], ['Wim van der Voort', 'NED', 140.6], ['Roald Aas', 'NOR', 141.6], ['Carl-Erik Asplund', 'SWE', 142.6], ['Kees Broekman', 'NED', 142.8], ['Lassi Parkkinen', 'FIN', 143.0], ['Sigvard Ericsson', 'SWE', 143.4], ['Ivar Martinsen', 'NOR', 143.4], ['Ken Henry', 'USA', 145.0], ['Toivo Salonen', 'FIN', 147.4], ['Enrico Musolino', 'ITA', 150.7], ['Konrad Pecher', 'AUT', 154.8]],
    5000: [['Hjalmar Andersen', 'NOR', 490.6], ['Kees Broekman', 'NED', 501.6], ['Sverre Haugli', 'NOR', 502.4], ['Anton Huiskes', 'NED', 508.5], ['Wim van der Voort', 'NED', 510.6], ['Carl-Erik Asplund', 'SWE', 510.7], ['Pentti Lammio', 'FIN', 511.9], ['Arthur Mannsbarth', 'AUT', 516.3], ['Yoshiyasu Gomi', 'JPN', 518.6], ['Ken Henry', 'USA', 539.9]],
    10000: [['Hjalmar Andersen', 'NOR', 1005.8], ['Kees Broekman', 'NED', 1030.6], ['Carl-Erik Asplund', 'SWE', 1036.6], ['Pentti Lammio', 'FIN', 1040.5], ['Anton Huiskes', 'NED', 1045.5], ['Sverre Haugli', 'NOR', 1050.2], ['Kazuhiko Sugawara', 'JPN', 1054.0], ['Lassi Parkkinen', 'FIN', 1056.8], ['Arthur Mannsbarth', 'AUT', 1064.2], ['Guido Caroli', 'ITA', 1153.6]],
  };
  const NAME = { 500: { en: '500 m', nb: '500 m' }, 1500: { en: '1500 m', nb: '1500 m' }, 5000: { en: '5000 m', nb: '5000 m' }, 10000: { en: '10,000 m', nb: '10 000 m' } };
  const TX = {
    banner: { en: 'Bislett stadion · records before the Games', nb: 'Bislett stadion · rekorder før lekene' },
    wr: { en: (x, by) => `World record ${x} (${by})`, nb: (x, by) => `Verdensrekord ${x} (${by})` },
    or: { en: (x, by) => `Olympic record ${x} (${by})`, nb: (x, by) => `Olympisk rekord ${x} (${by})` },
    pair: { en: (n, of, who, lane) => `Pair ${n} of ${of}: you against ${who}, you start in the ${lane}`, nb: (n, of, who, lane) => `Par ${n} av ${of}: du mot ${who}, du starter i ${lane}` },
    soft: { en: (pct) => `+1 °C: the ice is softening. Your pair skates on ice ${pct} % slower than the first pair's.`, nb: (pct) => `+1 °C: isen blir bløt. Paret ditt går på is som er ${pct} % tregere enn det første parets.` },
    toStart: { en: 'To the start', nb: 'Til start' },
    time: { en: 'Time', nb: 'Tid' },
    skater: { en: 'Skater', nb: 'Løper' },
    newWR: { en: 'A new world record!', nb: 'Ny verdensrekord!' },
    newOR: { en: 'A new Olympic record!', nb: 'Ny olympisk rekord!' },
    tieOR: { en: 'Equals the Olympic record', nb: 'Tangerer olympisk rekord' },
    you: { en: 'You', nb: 'Du' },
  };
  const t = (x, ...a) => {
    const v = vgp.t(x);
    return typeof v === 'function' ? v(...a) : v;
  };
  const tenth = (s) => Math.floor(s * 10 + 1e-6) / 10;
  const fmt = (s) => (vgp.alpine?.fmt ? vgp.alpine.fmt(s, true) : s.toFixed(1));
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  /** places to the tenth: equal tenths share a place (the 44.0 bronze of the 500 m) */
  function places(list) {
    const sorted = [...list].sort((a, b) => a.time - b.time);
    let last = null, place = 0;
    sorted.forEach((a, i) => {
      if (a.time !== last) place = i + 1;
      a.place = place;
      last = a.time;
    });
    return sorted;
  }

  vgp.ready(() => {
    const kit = () => vgp.olympics?.kit;
    const SW = vgp.skateWorld;
    let E = null;

    async function start(state) {
      const D = state.ev.D;
      const k = kit();
      const field = FIELD[D].map(([name, nation, time]) => ({ name, nation, time }));
      const me = { name: k ? k.t(k.T.you) : t(TX.you), nation: state.nation, me: true, time: null };
      // the draw: pairs in a random order, the player's place in it drawn too
      const order = shuffle([...field]);
      order.splice((Math.random() * (order.length + 1)) | 0, 0, me);
      if (order.length % 2) order.push(null);
      const pairs = [];
      for (let i = 0; i < order.length; i += 2) pairs.push([order[i], order[i + 1]]);
      const pi = pairs.findIndex((p) => p.includes(me));
      const pair = pairs[pi];
      const inner = pair[0] === me;
      // a skater alone in a pair (an odd field) races a pacer at the gold schedule's pace of a middling time
      const opp = pair.find((x) => x !== me) || { name: 'Pacer', nation: 'NOR', time: FIELD[D][Math.floor(FIELD[D].length / 2)][2], pacer: true };
      const frac = pairs.length > 1 ? pi / (pairs.length - 1) : 0;
      E = { state, D, field, me, pairs, pi, opp, inner, frac };
      const mine = E;
      k?.close(); // the nation picker (olympics.js) would cover the intro
      await SW.intro({ D, event: t(NAME[D]) });
      if (E !== mine) return;
      before();
    }

    const rec = (D) => RECORDS[D];
    function recordLines(D) {
      const k = kit();
      const r = rec(D);
      return [k.note(t(TX.wr, fmt(r.wr), r.wrBy), 'strong'), k.note(t(TX.or, fmt(r.or), r.orBy), 'strong')];
    }
    function board(list) {
      const k = kit();
      const r = rec(E.D);
      const rows = list.map((a) => ({ place: a.place ?? '–', nation: a.nation, name: a.name, me: !!a.me, cells: [a.time == null ? '' : `${fmt(a.time)}${a.time < r.wr ? ' WR' : a.time < r.or ? ' OR' : ''}`] }));
      return k.table([t(TX.time)], rows, 1952);
    }
    const title = () => `${t(E.state.ev.name)} · Bislett`;

    /** The banner before the race: the records, the pair, the board of those who have skated. */
    function before() {
      const k = kit();
      // (clear of the ribs on the roofed stand's roof)
      SW.shot({ from: [-58, 24, -41], look: [10, 0, 0], fov: 50 });
      const done = E.pairs.slice(0, E.pi).flat().filter((a) => a && !a.me);
      const ranked = places(done);
      const lane = vgp.t(vgp.skate.TX[E.inner ? 'inner' : 'outer']);
      const body = [
        k.note(t(TX.banner)),
        ...recordLines(E.D),
        k.note(t(TX.pair, E.pi + 1, E.pairs.length, `${E.opp.name} (${vgp.nations.name(E.opp.nation, 1952)})`, lane), 'strong'),
      ];
      if (E.D === 10000) body.push(k.note(t(TX.soft, Math.round((P.iceTime(10000, E.frac) - 1) * 1000) / 10)));
      if (ranked.length) body.push(board(ranked));
      k.panel({
        title: title(),
        sub: `Oslo 1952 · ${vgp.t(SW.DAYS[E.D].date)} · ${SW.DAYS[E.D].temp}`,
        body,
        buttons: [
          { label: t(TX.toStart), fn: () => race() },
          { label: k.t(k.T.quit), kind: 'ghost', fn: () => k.askQuit(before) },
        ],
        onEsc: () => k.askQuit(before),
      });
    }

    async function race() {
      const k = kit();
      const mine = E;
      k.close();
      const r = rec(E.D);
      const res = await vgp.skate.race({
        D: E.D,
        lane: E.inner ? 'inner' : 'outer',
        me: { name: E.me.name, nation: E.me.nation },
        opp: { name: E.opp.name, nation: E.opp.nation, time: E.opp.time },
        frac: E.frac,
        title: t(E.state.ev.name),
        pair: E.pi + 1,
        records: r,
      });
      if (E !== mine) return;
      if (res.quit) {
        E = null;
        k.abandon(true);
        return;
      }
      E.me.time = tenth(res.time);
      after();
    }

    function after() {
      const k = kit();
      const all = places([...E.field, E.me]);
      const me = E.me;
      const r = rec(E.D);
      const notes = [];
      if (me.time < r.wr) notes.push(k.note(t(TX.newWR), 'good'));
      else if (me.time < r.or) notes.push(k.note(t(TX.newOR), 'good'));
      else if (me.time === r.or) notes.push(k.note(t(TX.tieOR), 'good'));
      const podium = all.filter((a) => a.place <= 3).map((a) => ({ name: a.name, nation: a.nation, player: !!a.me, place: a.place }));
      const b = el2([...recordLines(E.D), ...notes, board(all)]);
      E = null;
      k.finish({ place: me.place, points: me.time, time: me.time, podium, board: b });
    }
    const el2 = (nodes) => vgp.el('div', 'vgp-skt-board', nodes);

    vgp.skateEvent = { start, RECORDS, FIELD, places, get current() { return E; } };
  });
})();
