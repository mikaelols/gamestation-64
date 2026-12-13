// Vikersund GP mods: the Olympic alpine events, slalom and giant slalom. See vikersund-gp/SLALOM.md, sections 3.4 and 6.5.
//
// olympics.js starts an event of kind 'alp' here (vgp.alpineEvent.start(state)) and gets it back through its own
// finish() for the result, the medal and the ceremony. In between: the field (50 starters from the 20 nations, the
// player in his nation's last place), the start order, the opponents' times, two runs, and the boards before and
// after each run, drawn with olympics.js's own panel and table (vgp.olympics.kit), over the slope.
//
// An opponent's time for one run: the scripted driver's time on that course (alpine-course.js, REFERENCE) times k,
// times (1 + 0.09 (1 − skill) + 0.006 gauss), plus 1 to 3 s for a mistake now and then; and some do not finish.
// Names are invented: none is a real skier.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // alpine strengths (6.5): a start, to tune
  const STRENGTH = { AUT: 0.92, SUI: 0.9, ITA: 0.9, NOR: 0.9, FRA: 0.86, GER: 0.84, USA: 0.84, SLO: 0.82, SWE: 0.82, CAN: 0.76, JPN: 0.72, FIN: 0.7, CZE: 0.62, SVK: 0.62, POL: 0.6, BUL: 0.58, UKR: 0.52, EST: 0.5, KAZ: 0.5, CHN: 0.45 };
  const NAMES = {
    AUT: ['Lukas Hollerer', 'Florian Wiesbauer', 'Matthias Pirkner'],
    SUI: ['Reto Gisler', 'Beat Imhasly', 'Urs Tschannen'],
    ITA: ['Davide Brunetti', 'Matteo Zanolli', 'Luca Ferrandi'],
    NOR: ['Eirik Haugsand', 'Sindre Lømo', 'Torbjørn Nyhus'],
    FRA: ['Julien Marcellin', 'Thibaut Royer', 'Bastien Coudray'],
    GER: ['Tobias Kranzl', 'Markus Eggerl', 'Stefan Hölzl'],
    USA: ['Kyle Brandt', 'Ryan Hollis', 'Tyler McKee'],
    SLO: ['Rok Zupančič', 'Matej Kranjc', 'Blaž Hribar'],
    SWE: ['Johan Lindqvist', 'Erik Sandström', 'Mattias Öberg'],
    CAN: ['Liam Desrochers', 'Owen Parrish', 'Étienne Lavallée'],
    JPN: ['Kenta Ogura', 'Daiki Hayasaka', 'Shun Miyagawa'],
    FIN: ['Joonas Kivelä', 'Eero Hakkarainen', 'Teemu Lahdenperä'],
    CZE: ['Ondřej Hruška', 'Jakub Vlček', 'Petr Šindelář'],
    SVK: ['Martin Sloboda', 'Tomáš Hraško', 'Michal Kubiš'],
    POL: ['Paweł Zieliński', 'Kamil Wróbel', 'Jakub Mrozek'],
    BUL: ['Nikolay Dimov', 'Georgi Stanchev', 'Ivaylo Kirov'],
    UKR: ['Taras Hnatyuk', 'Andriy Levkiv', 'Bohdan Kostiv'],
    EST: ['Kristjan Saar', 'Mart Tamm', 'Rasmus Kõiv'],
    KAZ: ['Arman Seitkali', 'Daniyar Omarov', 'Yerlan Bekov'],
    CHN: ['Zhao Jingyu', 'Sun Haoran', 'Li Mingze'],
  };
  const STEP = [0.02, -0.05, -0.11]; // how far each of a nation's three is from the nation's strength
  // The field's pace against the scripted driver's time. The driver plans every tenth of a second with a free hand on
  // the edge; a person with keys and the edge assist skis the slalom 10 to 30 % slower than that and the giant slalom
  // 0 to 7 % (vikersund-gp/alpine/assist.mjs). The field is set inside those spans, so a clean run with good
  // timing is among the medals and an ordinary clean run is near the cut for the second run.
  const K = { sl: 1.2, gs: 1.04 };
  const K_DIFF = { easy: 0.06, normal: 0, hard: -0.04 };
  const SECOND = 30; // the best 30 of the first run start the second, in reverse order

  // The downhill of 1952 (vikersund-gp/DOWNHILL.md, section 7): the one event whose names are real. The 18 racers of 16
  // February 1952 with their bibs and real times (s); `out` is how the three who went out went, with an invented time
  // for when they finish (the only invented figures). Oreiller's bib is not known: a dash, and he starts between 24 and 25.
  const DH_FIELD = [
    { bib: 5, name: 'Zeno Colò', nation: 'ITA', time: 150.8 },
    { bib: 8, name: 'Othmar Schneider', nation: 'AUT', time: 152.0 },
    { bib: 12, name: 'Christian Pravda', nation: 'AUT', time: 152.4 },
    { bib: 6, name: 'Fred Rubi', nation: 'SUI', time: 152.5 },
    { bib: 41, name: 'Bill Beck', nation: 'USA', time: 153.3 },
    { bib: 16, name: 'Stein Eriksen', nation: 'NOR', time: 153.8 },
    { bib: 3, name: 'Gunnar Hjeltnes', nation: 'NOR', time: 155.9 },
    { bib: 1, name: 'Carlo Gartner', nation: 'ITA', time: 156.5 },
    { bib: 25, name: 'Georges Schneider', nation: 'SUI', time: 157.0 },
    { bib: 10, name: 'Gottlieb Perren', nation: 'SUI', time: 157.1 },
    { bib: 2, name: 'James Couttet', nation: 'FRA', time: 158.7 },
    { bib: 24, name: 'Jack Reddish', nation: 'USA', time: 161.5 },
    { bib: null, order: 24.5, name: 'Henri Oreiller', nation: 'FRA', time: 161.5 },
    { bib: 37, name: 'Johnny Lunde', nation: 'NOR', time: 163.6 },
    { bib: 23, name: 'Chiharu Igaya', nation: 'JPN', time: 165.0 },
    { bib: 14, name: 'Stig Sollander', nation: 'SWE', time: 159.5, out: 'dsq' },
    { bib: 4, name: 'Egon Schöpf', nation: 'AUT', time: 155.5, out: 'dnf' },
    { bib: 86, name: 'Antonios Miliordos', nation: 'GRE', time: 205.0, out: 'dsq' },
  ];
  const DH_BIB = 17; // the player: a 19th starter, with a bib free in this field
  const DH_DIFF = { easy: 1.035, normal: 1, hard: 0.985 };

  const TX = {
    run: [{ en: 'First run', nb: '1. omgang' }, { en: 'Second run', nb: '2. omgang' }],
    toStart: { en: 'To the start', nb: 'Til start' },
    startNo: { en: (n, of) => `You start as number ${n} of ${of}`, nb: (n, of) => `Du starter som nummer ${n} av ${of}` },
    toBeat: { en: (x) => `Time to beat: ${x}`, nb: (x) => `Tid å slå: ${x}` },
    nobody: { en: 'Nobody has finished yet.', nb: 'Ingen er i mål ennå.' },
    racer: { en: 'Racer', nb: 'Løper' },
    combined: { en: 'Combined', nb: 'Sammenlagt' },
    r1: { en: '1st run', nb: '1. omg.' },
    r2: { en: '2nd run', nb: '2. omg.' },
    time: { en: 'Time', nb: 'Tid' },
    dnf: { en: 'Did not finish', nb: 'Kjørte ut' },
    dsq: { en: 'Disqualified', nb: 'Disket' },
    missed: { en: 'Missed a gate: disqualified', nb: 'Portfeil: disket' },
    straddle: { en: 'Straddled the gate: disqualified', nb: 'Hektet porten: disket' },
    fall: { en: 'Fell: did not finish', nb: 'Fall: kjørte ut' },
    stopped: { en: 'Did not finish', nb: 'Kjørte ut' },
    afterRun: { en: (r) => `${r}: results`, nb: (r) => `${r}: resultater` },
    yourPlace: { en: (p) => `You are in place ${p}.`, nb: (p) => `Du ligger på ${p}. plass.` },
    cut: { en: `The best ${SECOND} start the second run`, nb: `De ${SECOND} beste starter i 2. omgang` },
    skied: { en: 'Just skied', nb: 'Kjørte nå' },
    outOfSecond: { en: `You are not among the best ${SECOND}: no second run.`, nb: `Du er ikke blant de ${SECOND} beste: ingen 2. omgang.` },
    secondRun: { en: 'Second run', nb: '2. omgang' },
    toFinal: { en: 'Final result', nb: 'Sluttresultat' },
    quitAsk: { en: 'Leave the event? Your runs are lost.', nb: 'Avbryte øvelsen? Omgangene dine går tapt.' },
    keepOn: { en: 'Keep skiing', nb: 'Fortsett' },
    quitYes: { en: 'Yes, leave', nb: 'Ja, avbryt' },
    left: { en: 'You left the event.', nb: 'Du avbrøt øvelsen.' },
    oneRun: { en: 'One run', nb: 'Én omgang' },
    youFor: { en: (n) => `You ski for ${n}`, nb: (n) => `Du kjører for ${n}` },
    drop: { en: (m, g) => `${m} m vertical drop · ${g} gates`, nb: (m, g) => `${m} m fall · ${g} porter` },
  };

  vgp.ready((game) => {
    const kit = () => vgp.olympics?.kit;
    const t = (x, ...a) => {
      const v = vgp.t(x);
      return typeof v === 'function' ? v(...a) : v;
    };
    const el = vgp.el;
    // timing to the hundredth as the clock shows it; in 1952 by hand, to the tenth
    const tenths = () => E?.era === 1952;
    const fmt = (s) => vgp.alpine.fmt(s, tenths());
    const hund = (s) => (tenths() ? Math.floor(s * 10 + 1e-6) / 10 : Math.floor(s * 100 + 1e-6) / 100);
    const venueName = () => t(globalThis.AlpineCourse?.VENUES[E.ev.venue]?.name || { en: E.ev.venue, nb: E.ev.venue });
    const oneRun = () => (E.ev.runs || 2) === 1; // the giant slalom of 1952
    const gauss = () => {
      let u = 0, v = 0;
      while (!u) u = Math.random();
      while (!v) v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    let E = null; // the event under way

    /** olympics.js hands over here. */
    async function start(state) {
      const ev = state.ev;
      const era = state.era;
      if (ev.disc === 'dh') return startDH(state);
      const strong = new Set(Object.entries(STRENGTH).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c]) => c));
      const field = [];
      for (const n of vgp.nations.list) {
        if (n.barred || STRENGTH[n.code] == null) continue;
        const count = strong.has(n.code) ? 3 : 2;
        for (let i = 0; i < count; i++) field.push({ name: NAMES[n.code]?.[i] || n.code, nation: n.code, skill: Math.max(0.2, Math.min(1, STRENGTH[n.code] + STEP[i] + (Math.random() - 0.5) * 0.04)), res: [null, null] });
      }
      // the player takes the place of his nation's last starter
      const mine = field.filter((a) => a.nation === state.nation);
      const me = mine.length ? mine[mine.length - 1] : (field.push({ nation: state.nation, res: [null, null] }), field[field.length - 1]);
      Object.assign(me, { name: t(kit().T.you), me: true, skill: 0.85 });
      E = { state, ev, era, field, me, run: 0 };
      const mineE = E;

      // the first run's order: the fifteen best in a drawn order, then the rest; the player's bib drawn from 8 to 22
      const others = field.filter((a) => !a.me).sort((a, b) => b.skill - a.skill);
      const top = shuffle(others.slice(0, 15));
      const rest = others.slice(15).sort((a, b) => b.skill + Math.random() * 0.12 - (a.skill + Math.random() * 0.12));
      const order = [...top, ...rest];
      order.splice(7 + Math.floor(Math.random() * 15), 0, me);
      order.forEach((a, i) => (a.bib = i + 1));
      E.order = order;

      await vgp.alpine.show({ venue: ev.venue, disc: ev.disc, run: 1, era, title: `${t(ev.name)} · ${t(oneRun() ? TX.oneRun : TX.run[0])}` });
      if (E !== mineE) return;
      if (state.inRun) await opening();
      if (E !== mineE) return;
      before();
    }

    /** The downhill: the real field, started by bib, the player as bib 17 (DOWNHILL.md 7.1 and 7.2). */
    async function startDH(state) {
      const ev = state.ev, era = state.era;
      const k = DH_DIFF[game.settings?.difficulty] || 1;
      const field = DH_FIELD.map((r) => ({ ...r, real: true, res: [null, null] }));
      // two or three go out every time: the three who did, each with probability 0.7; if fewer than two, others drawn,
      // the slower more likely, until two have; never more than three
      for (const a of field) a.goes = !!a.out && Math.random() < 0.7;
      let outs = field.filter((a) => a.goes).length;
      while (outs < 2) {
        const pool = field.filter((a) => !a.goes);
        const w = pool.map((a) => Math.max(0.2, a.time - 148));
        let x = Math.random() * w.reduce((s2, v) => s2 + v, 0), pick = pool[pool.length - 1];
        for (let i = 0; i < pool.length; i++) if ((x -= w[i]) <= 0) (pick = pool[i]), (i = pool.length);
        pick.goes = true;
        pick.out = pick.out || (Math.random() < 0.6 ? 'dnf' : 'dsq');
        outs++;
      }
      for (const a of field) a.pre = a.goes ? { out: a.out } : { t: hund(a.time * (1 + 0.004 * gauss()) * k) };
      const me = { name: t(kit().T.you), nation: state.nation, me: true, bib: DH_BIB, res: [null, null] };
      field.push(me);
      for (const a of field) a.bibText = a.bib == null ? '–' : String(a.bib);
      const order = [...field].sort((a, b) => (a.bib ?? a.order) - (b.bib ?? b.order));
      E = { state, ev, era, field, me, run: 0, order, dh: true };
      const mineE = E;
      await vgp.alpine.show({ venue: ev.venue, disc: ev.disc, run: 1, era, title: t(ev.name) });
      if (E !== mineE) return;
      if (state.inRun) await opening();
      if (E !== mineE) return;
      before();
    }

    function shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }

    /** An opponent's time on run `r` (0 or 1), or null: he did not finish. */
    function simulate(a, r) {
      const ev = E.ev;
      if (E.dh) return a.pre;
      const ref = vgp.alpine.reference({ venue: ev.venue, disc: ev.disc, run: r + 1, kit: ev.kit });
      const k = (K[ev.disc] || 1.1) + (K_DIFF[game.settings?.difficulty] || 0);
      const outP = (ev.disc === 'sl' ? 0.14 : 0.08) * Math.max(0.2, 1.4 - a.skill);
      if (Math.random() < outP) return { out: Math.random() < 0.55 ? 'dnf' : 'dsq' };
      let time = ref * k * (1 + 0.09 * (1 - a.skill) + 0.006 * gauss());
      if (Math.random() < 0.06) time += 1 + Math.random() * 2;
      return { t: hund(time) };
    }

    const total = (a) => (oneRun() ? a.res[0]?.t ?? null : a.res[0]?.t != null && a.res[1]?.t != null ? hund(a.res[0].t + a.res[1].t) : null);
    /** rank by a value: equal values share the place */
    function places(list, value) {
      const sorted = [...list].sort((a, b) => value(a) - value(b));
      let last = null, place = 0;
      sorted.forEach((a, i) => {
        const v = value(a);
        if (v !== last) place = i + 1;
        a.place = place;
        last = v;
      });
      return sorted;
    }

    // ---------- the boards ----------
    const cell = (res) => (!res ? '' : res.t != null ? fmt(res.t) : t(res.out === 'dsq' ? TX.dsq : TX.dnf));
    function board(list, { cutAfter, cutText, faded = () => false } = {}) {
      const k = kit();
      const rows = list.map((a) => ({ place: a.place ?? '–', nation: a.nation, name: nameOf(a), me: !!a.me, faded: faded(a), cells: oneRun() || (E.run === 0 && !a.res[1] && E.stage !== 'final') ? [cell(a.res[0])] : [cell(a.res[0]), cell(a.res[1]), total(a) != null ? fmt(total(a)) : ''] }));
      const heads = rows[0]?.cells.length === 1 ? [t(TX.time)] : [t(TX.r1), t(TX.r2), t(TX.combined)];
      return k.table(heads, rows, E.era, cutAfter, cutText);
    }
    /** the board's name: in the downhill the bib before it (7.2) */
    const nameOf = (a) => (E?.dh ? `${a.bibText}  ${a.name}` : a.name);
    const title = () => (E.dh ? t(E.ev.name) : `${t(E.ev.name)} · ${t(oneRun() ? TX.oneRun : TX.run[E.run])}`);
    const sub = () => `${E.state.games.city} ${E.era} · ${venueName()}`;

    /** The board before the player's run: who has skied, and the time to beat. */
    function before() {
      const k = kit();
      const r = E.run;
      const order = r === 0 ? E.order : E.order2;
      const at = order.indexOf(E.me);
      // everyone before him has skied
      for (const a of order.slice(0, at)) if (!a.res[r]) a.res[r] = simulate(a, r);
      const done = order.slice(0, at);
      const value = r === 0 ? (a) => a.res[0]?.t ?? Infinity : (a) => total(a) ?? Infinity;
      const ranked = places(done.filter((a) => value(a) < Infinity), value);
      const outs = done.filter((a) => value(a) === Infinity);
      for (const a of outs) a.place = null;
      let beat;
      if (!ranked.length) beat = t(TX.nobody);
      else if (r === 0) beat = t(TX.toBeat, fmt(ranked[0].res[0].t));
      else beat = t(TX.toBeat, fmt(Math.max(0, total(ranked[0]) - E.me.res[0].t)));
      E.beat = ranked.length ? beat : null; // on the picture during the run as well
      E.stage = 'before';
      k.panel({
        title: title(),
        sub: sub(),
        body: [k.note(t(TX.startNo, at + 1, order.length), 'strong'), k.note(beat), board([...ranked, ...outs])],
        buttons: [
          { label: t(TX.toStart), fn: () => ski() },
          { label: k.t(k.T.quit), kind: 'ghost', fn: () => ask(before) },
        ],
        onEsc: () => ask(before),
      });
    }

    function ask(reopen) {
      const k = kit();
      k.panel({
        title: k.t(k.T.quit),
        body: [k.note(t(TX.quitAsk))],
        buttons: [
          { label: t(TX.keepOn), fn: reopen },
          { label: t(TX.quitYes), kind: 'ghost', fn: () => leave() },
        ],
        onEsc: reopen,
      });
    }
    function leave() {
      E = null;
      kit().abandon(true);
    }

    /** The player's run. */
    async function ski() {
      const k = kit();
      const mine = E;
      const r = E.run;
      k.close();
      const res = await vgp.alpine.run({
        venue: E.ev.venue,
        disc: E.ev.disc,
        run: r + 1,
        kit: E.ev.kit,
        era: E.era,
        bib: E.me.bib,
        nation: E.state.nation,
        name: E.me.name,
        paint: game.settings?.suitColor || '#c8102e',
        title: E.dh ? t(E.ev.name) : `${t(E.ev.name)} · ${t(oneRun() ? TX.oneRun : TX.run[r])}`,
        note: E.beat || '',
      });
      if (E !== mine) return;
      if (res.why === 'left') return leave();
      E.me.res[r] = res.status === 'ok' ? { t: hund(res.time) } : { out: res.status, why: res.why };
      E.lastWhy = res.status === 'ok' ? null : res.why === 'fall' && res.detail === 'stopped' ? 'stopped' : res.why;
      // a moment for the finish shot, then the board
      setTimeout(() => E === mine && rest(), res.status === 'ok' ? 1400 : 600);
    }

    /** The rest of the field skis, one at a time, on a live board (olympics.js draws it); then the standings. */
    function rest() {
      const k = kit();
      const mine = E;
      const r = E.run;
      const order = r === 0 ? E.order : E.order2;
      const pending = order.filter((a) => !a.res[r]);
      if (!k.live || !pending.length) return after();
      const medals = oneRun() || r === 1;
      const limit = medals ? 3 : SECOND;
      const value = r === 0 ? (a) => a.res[0]?.t ?? Infinity : (a) => total(a) ?? Infinity;
      const me = E.me;
      const standing = () => {
        const done = order.filter((a) => a.res[r]);
        const fin = places(done.filter((a) => value(a) < Infinity), value);
        const outs = done.filter((a) => value(a) === Infinity);
        for (const a of outs) a.place = null;
        return [...fin, ...outs];
      };
      const cells = (a) => (r === 0 ? [cell(a.res[0])] : [cell(a.res[0]), cell(a.res[1]), total(a) != null ? fmt(total(a)) : '']);
      E.stage = 'live';
      k.live({
        title: title(),
        sub: sub(),
        count: pending.length,
        heads: r === 0 ? [t(TX.time)] : [t(TX.r1), t(TX.r2), t(TX.combined)],
        era: E.era,
        cut: medals ? 0 : SECOND,
        rule: medals ? k.t(k.T.ruleMedals) : t(TX.cut),
        nowLabel: t(TX.skied),
        next(i) {
          if (E !== mine) return null;
          const a = pending[i];
          a.res[r] = simulate(a, r);
          const v = value(a);
          return { ref: a, nation: a.nation, name: nameOf(a), result: v < Infinity ? fmt(v) : t(a.res[r].out === 'dsq' ? TX.dsq : TX.dnf) };
        },
        rows: () => standing().map((a) => ({ ref: a, place: a.place ?? '–', nation: a.nation, name: nameOf(a), me: !!a.me, faded: value(a) === Infinity, cells: cells(a) })),
        status(left) {
          standing();
          if (value(me) === Infinity) return { text: t(TX[E.lastWhy] || TX.dnf), cls: 'bad' };
          return k.chairText(me.place, left, limit);
        },
        done: () => E === mine && after(),
      });
    }

    /** After the player's run: the rest of the field skis, the standings. */
    function after() {
      const k = kit();
      const r = E.run;
      const order = r === 0 ? E.order : E.order2;
      for (const a of order) if (!a.res[r]) a.res[r] = simulate(a, r);
      const meOut = E.me.res[r].t == null;
      if (r === 0 && !oneRun()) {
        const fin = places(E.field.filter((a) => a.res[0].t != null), (a) => a.res[0].t);
        const outs = E.field.filter((a) => a.res[0].t == null);
        for (const a of outs) a.place = null;
        const through = fin.filter((a) => a.place <= SECOND);
        const meThrough = !meOut && E.me.place <= SECOND;
        const lines = [];
        if (meOut) lines.push(k.note(t(TX[E.lastWhy] || TX.dnf), 'bad'));
        else lines.push(k.note(t(TX.yourPlace, E.me.place), meThrough ? 'strong' : 'bad'));
        if (!meOut && !meThrough) lines.push(k.note(t(TX.outOfSecond)));
        E.stage = 'after';
        // the second run's order: the best 30 in reverse, then the rest in the order of their first-run times
        const best = [...through].sort((a, b) => a.res[0].t - b.res[0].t).slice(0, SECOND);
        E.order2 = [...best].reverse();
        k.panel({
          title: t(TX.afterRun, t(TX.run[0])),
          sub: sub(),
          body: [...lines, board([...fin, ...outs], { cutAfter: Math.min(SECOND, fin.length), cutText: t(TX.cut), faded: (a) => a.res[0].t == null })],
          buttons: meThrough
            ? [
                { label: t(TX.secondRun), fn: () => second() },
                { label: k.t(k.T.quit), kind: 'ghost', fn: () => ask(after) },
              ]
            : [{ label: t(TX.toFinal), fn: () => final() }],
          onEsc: meThrough ? () => ask(after) : undefined,
        });
        return;
      }
      final();
    }

    async function second() {
      const mine = E;
      E.run = 1;
      E.stage = 'before';
      await vgp.alpine.show({ venue: E.ev.venue, disc: E.ev.disc, run: 2, era: E.era, title: `${t(E.ev.name)} · ${t(TX.run[1])}` });
      if (E !== mine) return;
      before();
    }

    /** Everything that is left is skied; the final board goes to olympics.js. */
    function final() {
      const k = kit();
      E.stage = 'final';
      // whoever is in the second run and has not skied it yet skis it now
      for (const a of E.order2 || []) if (!a.res[1]) a.res[1] = simulate(a, 1);
      const both = places(E.field.filter((a) => total(a) != null), total);
      const second = new Set(E.order2 || []);
      const firstOnly = E.field.filter((a) => total(a) == null && a.res[0]?.t != null && !second.has(a)).sort((a, b) => a.res[0].t - b.res[0].t);
      firstOnly.forEach((a, i) => (a.place = both.length + i + 1));
      const outs = E.field.filter((a) => !both.includes(a) && !firstOnly.includes(a));
      for (const a of outs) a.place = null;
      const me = E.me;
      const meOut = me.place == null;
      const podium = both.filter((a) => a.place <= 3).slice(0, 3).map((a) => ({ name: a.name, nation: a.nation, player: !!a.me }));
      const myTotal = total(me);
      const ev = E.ev;
      const wasDH = E.dh;
      const headline = meOut ? `${t(TX[E.lastWhy] || TX.dnf)} · ${k.t(k.T.unplaced)}` : null;
      const b = board([...both, ...firstOnly, ...outs], { cutAfter: both.length, cutText: '', faded: (a) => total(a) == null });
      E = null;
      k.finish({ place: meOut ? 0 : me.place, points: myTotal, time: myTotal, podium, board: b, headline });
      // the alpine prizes
      const a = vgp.achievements;
      if (!meOut && me.place === 1) {
        // (the double is Lillehammer's: its achievement says so)
        // (alpine-gold says the slalom or the giant slalom; the downhill has a prize of its own)
        a?.award(wasDH ? 'downhill-gold' : 'alpine-gold');
        const medals = vgp.store.get('olympics.v1', { medals: {} }).medals || {};
        const games = vgp.olympics.games.find((g) => g.events.includes(ev));
        const alp = (games?.events || []).filter((e) => e.sport === 'alpine');
        if (games?.id === 'lh94' && alp.length > 1 && alp.every((e) => medals[e.id]?.medal === 0)) a?.award('alpine-double');
      }
    }

    // ---------- the opening shots, in a run of the Games ----------
    async function opening() {
      const d = vgp.director;
      const ui = vgp.ui();
      if (!d || !ui) return;
      const course = globalThis.AlpineCourse.course(E.ev.venue, E.ev.disc, 1);
      const h = course.hill;
      const fx = course.finishX;
      const y = (x, z = 0) => h.h(x, z);
      const big = el('b', '', `${t(E.ev.name)}`);
      const small = el('small', '', `${E.state.games.city} ${E.era}`);
      const line = el('span', '', `${venueName()} · ${t(TX.drop, Math.round(h.drop), course.gates.length)}`);
      const emblem = document.createElement('canvas');
      emblem.width = 300;
      emblem.height = 140;
      vgp.venue?.paintRings?.(emblem.getContext('2d'), 150, 56, 26);
      const titleEl = el('div', 'vgp-cine-title', [emblem, small, big, line]);
      const lineFlag = el('span', 'fl');
      const lineText = el('span');
      const bottom = el('div', 'vgp-cine-line mb-plate mb-hidden', [lineFlag, lineText]);
      const skip = el('button', 'mb-btn ghost vgp-cer-skip', [el('span', '', t({ en: 'Skip', nb: 'Hopp over' })), el('kbd', 'kb-only', 'Esc')], { type: 'button' });
      const layer = el('div', 'vgp-cer-ui', [titleEl, bottom, skip]);
      d.dress(layer);
      ui.classList.add('vgp-ceremony');
      ui.append(layer);
      layer.style.pointerEvents = 'auto';
      const unlock = vgp.lockInput();
      let over = false, next = null;
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && !ev.repeat) {
          if (ev.code === 'Escape') over = true;
          if (['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(ev.code)) next?.();
        }
        return true;
      });
      skip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        over = true;
        next?.();
      });
      layer.addEventListener('pointerdown', (ev) => ev.target === layer && next?.());
      const wait = (s) =>
        over
          ? Promise.resolve()
          : new Promise((resolve) => {
              const timer = setTimeout(done, s * 1000);
              function done() {
                clearTimeout(timer);
                next = null;
                resolve();
              }
              next = done;
            });
      const audio = d.sting();
      // The shots are written in the course's own frame (x down the fall line, z across it). A course that bends is
      // laid along its centre line in the world: every point goes through that bend, and the camera keeps above the
      // snow where it stands.
      const W = vgp.alpineWorld;
      const P = (x, up, z = 0) => {
        const w = W?.bend ? W.bend(h, x, z) : [x, z];
        return [w[0], y(x, z) + up, w[1]];
      };
      const cut = (s) => d.cut({ ...s, ground: null, clear: 0 });
      if (E.dh) {
        // the downhill (DOWNHILL.md 5.2): the start on the summit with the lake below, the plunge into the forest from the
        // bank, the finish from the lake side
        const cr = h.crests?.[2] || { x: fx * 0.47, to: fx * 0.47 };
        const hw = (x) => h.widthAt(x) / 2;
        cut({ from: P(-14, 4.5, 9), to: P(-6, 3.6, 6), look: P(420, -40), lookTo: P(520, -60), fov: 48, fovTo: 42, seconds: 5.5 });
        await wait(5);
        if (!over) {
          titleEl.classList.add('mb-hidden');
          bottom.classList.remove('mb-hidden');
          lineText.textContent = `${venueName()} · ${t(TX.drop, Math.round(h.drop), course.gates.length)}`;
          cut({ from: P(cr.to + 32, 4, hw(cr.to + 32) + 8), to: P(cr.to + 26, 3.4, hw(cr.to + 26) + 7), look: P(cr.x - 30, 1), lookTo: P(cr.x - 10, 1), fov: 46, seconds: 4.5 });
          await wait(4);
        }
        if (!over) {
          lineFlag.replaceChildren(vgp.nations.flag(E.state.nation, E.era, 64));
          lineText.textContent = `${t(E.ev.name)} · ${t(TX.youFor, vgp.nations.name(E.state.nation, E.era))}`;
          cut({ from: P(fx + 80, 6, -22), to: P(fx + 70, 5, -18), look: P(fx - 150, 4), fov: 44, fovTo: 40, seconds: 4.5 });
          await wait(4);
        }
      }
      // 1. the whole piste, from beyond the finish
      if (!E.dh) cut({ from: P(fx + 60, 30, -30), to: P(fx + 30, 14, -12), look: P(fx * 0.5, 6), lookTo: P(fx * 0.6, 4), fov: 50, fovTo: 44, seconds: 5.5 });
      if (!E.dh) await wait(5);
      // 2. the start house, from below
      if (!over && !E.dh) {
        titleEl.classList.add('mb-hidden');
        bottom.classList.remove('mb-hidden');
        lineText.textContent = `${venueName()} · ${t(TX.drop, Math.round(h.drop), course.gates.length)}`;
        cut({ from: P(30, 2.6, 8), to: P(20, 2.8, 6), look: P(0, 1.6), fov: 48, seconds: 4.5 });
        await wait(4);
      }
      // 3. the first gates, from the start
      if (!over && !E.dh) {
        const g = course.gates[2] || course.gates[0];
        lineFlag.replaceChildren(vgp.nations.flag(E.state.nation, E.era, 64));
        lineText.textContent = `${t(E.ev.name)} · ${t(TX.youFor, vgp.nations.name(E.state.nation, E.era))}`;
        cut({ from: P(4, 3.2, 0.5), to: P(9, 2.4, 0), look: P(g.x, 0.5, g.z), fov: 56, fovTo: 50, seconds: 4.5 });
        await wait(4);
      }
      offKey();
      unlock();
      layer.remove();
      ui.classList.remove('vgp-ceremony');
      window.setTimeout(() => audio?.close?.().catch(() => {}), 300);
      d.release();
    }

    vgp.alpineEvent = { start, get current() { return E; } };
  });
})();
