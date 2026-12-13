// Chamonix 1924: the ski jumping at Le Tremplin Olympique du Mont, Monday 4 February 1924. See
// vikersund-gp/CHAMONIX.md, sections 5 and 6.
//
// olympics.js hands an event with `rules: 1924` over here (vgp.cham24.start(state)) once the hill (olympic-hills.js,
// `mont`) and its dress (olympic-venue.js) are up, and gets it back through its own finish() for the medals, the
// ceremony and the run. In between:
//
//   the field     the 27 real jumpers with their real totals, and the player as the 28th starter. The lengths of the
//                 first five are the brief's; every other length is invented from the total (6.1)
//   the order     drawn by lot, the same in both rounds; never the player among the first or last four
//   the rounds    two jumps for everyone, no cut; the final mark is the mean of the two
//   the marks     a jump's mark is its length / 5 plus a style of 0 to 10 from three judges (the take-off 0 to 3, the
//                 flight 0 to 4 from the windmill's beats, the landing 0 to 3), at most 20, to three decimals (5.1)
//   the record    the longest standing jump so far is kept; 50.0 m or more by the player, and the longest, is the
//                 Olympic record: a card over the outrun (6.4)
//   the picture   intertitle cards before the event, period boards between the jumps (the class vgp-oly-1924 on the
//                 game's UI), the 1924 HUD in the jump and the scorecard as a card (7.2), the film look
//                 (olympic-film.js), the sounds (olympic-sound24.js), the windmill (olympic-windmill.js)
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  // ---------- the field of 4 February 1924 ----------
  // name, nation (the game's code), the real total; `len` the brief's lengths for the first five; `falls`: how this
  // jumper's falls go (one: one of his two jumps with probability 0.7, `stand` his mark when standing; two: both with
  // probability 0.7; dnf: falls in his first with probability 0.8 and does not jump again)
  const FIELD = [
    { name: 'Jacob Tullin Thams', nation: 'NOR', total: 18.96, len: [49, 49] },
    { name: 'Narve Bonna', nation: 'NOR', total: 18.688, len: [47.5, 49] },
    { name: 'Anders Haugen', nation: 'USA', total: 17.916, len: [49, 50] },
    { name: 'Thorleif Haug', nation: 'NOR', total: 17.819, len: [44, 44.5] },
    { name: 'Einar Landvik', nation: 'NOR', total: 17.521, len: [42, 44.5] },
    { name: 'Axel-Herman Nilsson', nation: 'SWE', total: 17.146 },
    { name: 'Menotti Jakobsson', nation: 'SWE', total: 17.083 },
    { name: 'Alexandre Girard-Bille', nation: 'SUI', total: 16.793 },
    { name: 'Nils Lindh', nation: 'SWE', total: 16.737 },
    { name: 'Franz Wende', nation: 'CZE', total: 16.48 },
    { name: 'Sulo Jääskeläinen', nation: 'FIN', total: 16.418 },
    { name: 'Nils Sundh', nation: 'SWE', total: 16.397 },
    { name: 'Tuure Nieminen', nation: 'FIN', total: 16.262 },
    { name: 'LeMoine Batson', nation: 'USA', total: 16.2 },
    { name: 'Kléber Balmat', nation: 'FRA', total: 15.5 },
    { name: 'Harry Lien', nation: 'USA', total: 14.917 },
    { name: 'Luigi Faure', nation: 'ITA', total: 14.01 },
    { name: 'Peter Schmid', nation: 'SUI', total: 13.437 },
    { name: 'Mario Cavalla', nation: 'ITA', total: 12.605 },
    { name: 'Karel Koldovský', nation: 'CZE', total: 12.501 },
    { name: 'Andrzej Krzeptowski', nation: 'POL', total: 12.458 },
    { name: 'Gilbert Ravanel', nation: 'FRA', total: 12.397 },
    { name: 'Hans Eidenbenz', nation: 'SUI', total: 10.313, falls: 'one', stand: 17.5, plain: 14 },
    { name: 'Xaver Affentranger', nation: 'SUI', total: 7.813, falls: 'one', stand: 13, plain: 14 },
    { name: 'Martial Payot', nation: 'FRA', total: 7.355, falls: 'one', stand: 12.5, plain: 14 },
    { name: 'Josef Bím', nation: 'CZE', total: 2.333, falls: 'two', plain: 11 },
    { name: 'Louis Albert', nation: 'FRA', total: 0, falls: 'dnf', plain: 13 },
  ];
  const DIFF = { easy: -0.45, normal: 0, hard: 0.12 }; // on every jump's mark (6.1)
  const RECORD = 50; // m: the Olympic record's threshold (there was none before the first Games)
  const WORLD = { m: 65, who: 'Nels Nelsen', year: 1921 };

  const TX = {
    wait: { en: 'Wait for the horn', nb: 'Vent på hornet' },
    clear: { en: 'Piste libre !', nb: 'Piste libre !' },
    round: [{ en: 'First jump', nb: '1. omgang' }, { en: 'Second jump', nb: '2. omgang' }],
    toGate: { en: 'To the top', nb: 'Til toppen' },
    startNo: { en: (n, of) => `You jump as number ${n} of ${of}`, nb: (n, of) => `Du hopper som nummer ${n} av ${of}` },
    first: { en: 'Nobody has jumped yet.', nb: 'Ingen har hoppet ennå.' },
    toLead: { en: (m, d) => `To lead: a mark of ${m} (about ${d} m with a style of 9)`, nb: (m, d) => `For å lede: en karakter på ${m} (rundt ${d} m med stilkarakter 9)` },
    longest: { en: (d, who) => `Longest jump: ${d} m · ${who}`, nb: (d, who) => `Lengste hopp: ${d} m · ${who}` },
    noLongest: { en: 'Longest jump: none yet', nb: 'Lengste hopp: ingen ennå' },
    ruleR1: { en: 'All 28 jump again', nb: 'Alle 28 hopper igjen' },
    jumper: { en: 'Jumper', nb: 'Hopper' },
    mark: { en: 'Mark', nb: 'Karakter' },
    total: { en: 'Mark', nb: 'Karakter' },
    first2: { en: '1st', nb: '1.' },
    second2: { en: '2nd', nb: '2.' },
    dnf: { en: 'did not finish', nb: 'fullførte ikke' },
    fell: { en: 'fell', nb: 'falt' },
    record: { en: 'Olympic record', nb: 'Olympisk rekord' },
    you: { en: 'You', nb: 'Du' },
    jumped: { en: 'Jumped', nb: 'Hoppet' },
    // the cards
    title: { en: 'Ski jumping', nb: 'Skihopp' },
    place: 'Le Tremplin Olympique du Mont · Les Bossons',
    day: { en: 'Monday 4 February 1924', nb: 'Mandag 4. februar 1924' },
    weather: { en: 'Clear · −4 °C · still air', nb: 'Klart · −4 °C · vindstille' },
    recNone: { en: 'Olympic record: none (the first Games)', nb: 'Olympisk rekord: ingen (de første lekene)' },
    recWorld: { en: `World record: ${WORLD.m.toFixed(1)} m · ${WORLD.who}, ${WORLD.year}`, nb: `Verdensrekord: ${WORLD.m.toFixed(1).replace('.', ',')} m · ${WORLD.who}, ${WORLD.year}` },
    starters: { en: '28 starters, two jumps each', nb: '28 startende, to hopp hver' },
    youFor: { en: (n) => `You jump for ${n}`, nb: (n) => `Du hopper for ${n}` },
    // the scorecard
    length: { en: 'Length', nb: 'Lengde' },
    style: { en: 'Style', nb: 'Stil' },
    jumpMark: { en: 'The jump', nb: 'Hoppet' },
    parts: { en: (a, b, c) => `take-off ${a} · flight ${b} · landing ${c}`, nb: (a, b, c) => `sats ${a} · svev ${b} · nedslag ${c}` },
    fallLine: { en: 'A fall: the length counts half', nb: 'Fall: lengden teller halvt' },
    standings: { en: 'Standings', nb: 'Resultatliste' },
    place2: { en: (p) => `Place for now: ${p}`, nb: (p) => `Foreløpig plass: ${p}` },
    recordCard: { en: (d) => `${d} m — the longest jump of the Games`, nb: (d) => `${d} m — det lengste hoppet i lekene` },
    target: { en: 'To lead', nb: 'Til ledelse' },
    // Coubertin's words (8.2: invented)
    gold: {
      en: ['« Mes félicitations, monsieur. »', 'You flew as the eagle on our poster, and landed as a gentleman.', 'Chamonix will remember this day.'],
      nb: ['« Mes félicitations, monsieur. »', 'Du fløy som ørnen på plakaten vår, og landet som en gentleman.', 'Chamonix vil huske denne dagen.'],
    },
    other: {
      en: ['« Mes félicitations, monsieur. »', 'The important thing in these Games is not to win, but to have taken part.'],
      nb: ['« Mes félicitations, monsieur. »', 'Det viktigste i disse lekene er ikke å vinne, men å ha deltatt.'],
    },
  };

  vgp.ready((game) => {
    const t = (x, ...a) => {
      const v = vgp.t(x);
      return typeof v === 'function' ? v(...a) : v;
    };
    const K = () => vgp.olympics?.kit;
    const ui = () => vgp.ui();
    const nb = () => vgp.lang() === 'nb';
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const half = (v) => Math.round(v * 2) / 2;
    const quarter = (v) => Math.round(v * 4) / 4;
    const gauss = () => {
      let u = 0, w = 0;
      while (!u) u = Math.random();
      while (!w) w = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w);
    };
    // marks to three decimals, metres to one, with the language's decimal sign on the cards
    const m3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '–');
    const m1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '–');
    const dec = (s) => (nb() ? s.replace('.', ',') : s);

    let E = null; // the event under way
    let restoreWind = null;

    // ---------- a jump by a computer jumper ----------
    function profile(x) {
      // the style he jumps around and the length (6.1)
      if (x.len) {
        const d = (x.len[0] + x.len[1]) / 2;
        return { d, s: x.total - d / 5 };
      }
      const total = x.falls ? x.plain : x.total;
      const s = total / 2 + 0.2;
      return { d: 5 * (total - s), s };
    }
    function fallMark(len, s) {
      // a fall: the length counts half, the style is half a mark at most
      return len / 10 + clamp(0.25 + 0.15 * gauss(), 0, 0.5) * Math.min(1, s / 8);
    }
    function computerJump(j, round) {
      const p = j.p;
      const shift = DIFF[game.settings?.difficulty] || 0;
      let falls = Math.random() < 0.02;
      let target = null;
      if (j.x.falls === 'one') {
        if (j.fallRound >= 0) {
          falls = round === j.fallRound;
          if (!falls) target = j.x.stand;
        }
      } else if (j.x.falls === 'two') falls = j.fallsBoth;
      else if (j.x.falls === 'dnf') falls = round === 0 && j.dnf;
      let d = p.d;
      let s = p.s;
      if (target != null) {
        s = target / 2 + 0.2;
        d = 5 * (target - s);
      }
      if (falls && j.x.falls === 'two') d *= 0.72;
      const len = half(clamp(d + 1.2 * gauss(), 15, 54));
      if (falls) return { d: len, pts: Math.max(0, fallMark(len, s) + shift), fell: true };
      const style = clamp(s + 0.15 * gauss(), 0, 10);
      return { d: len, pts: clamp(len / 5 + style + shift, 0, 20), fell: false };
    }

    // ---------- the standings ----------
    const totalOf = (j) => (j.res[0] || j.res[1] ? ((j.res[0]?.pts || 0) + (j.res[1]?.pts || 0)) / 2 : -1);
    const out = (j) => j.withdrawn;
    function ranked(round) {
      const list = E.field.filter((j) => j.res[round] || (round === 1 && j.withdrawn));
      return list.sort((a, b) => (out(a) ? 1 : 0) - (out(b) ? 1 : 0) || (round === 0 ? (b.res[0]?.pts ?? -1) - (a.res[0]?.pts ?? -1) : totalOf(b) - totalOf(a)));
    }
    const heads = (round) => (round === 0 ? ['m', t(TX.mark)] : [t(TX.first2), t(TX.second2), t(TX.total)]);
    const fellTag = (r) => (r?.fell ? '*' : '');
    function cells(j, round) {
      if (round === 0) return [`${m1(j.res[0]?.d)}${fellTag(j.res[0])}`, j.res[0] ? m3(j.res[0].pts) : '–'];
      if (j.withdrawn) return [`${m1(j.res[0]?.d)}${fellTag(j.res[0])}`, '–', t(TX.dnf)];
      return [`${m1(j.res[0]?.d)}${fellTag(j.res[0])}`, `${m1(j.res[1]?.d)}${fellTag(j.res[1])}`, j.res[1] ? m3(totalOf(j)) : '–'];
    }
    function rows(round, list = ranked(round)) {
      return list.map((j, i) => ({ ref: j, place: j.withdrawn ? '–' : i + 1, nation: j.nation, name: j.name + (j.recordAt != null ? ` · ${t(TX.record)}` : ''), me: j.me, cells: cells(j, round) }));
    }
    function longestNow() {
      return E.longest ? t(TX.longest, dec(m1(E.longest.d)), E.longest.who) : t(TX.noLongest);
    }
    /** Keep the longest standing jump; a computer jumper's 50 m standing is marked on the board. */
    function note(j, res) {
      if (res.fell) return false;
      const longest = !E.longest || res.d > E.longest.d;
      if (longest) E.longest = { d: res.d, who: j.me ? t(TX.you) : j.name };
      if (res.d >= RECORD && longest) {
        if (!j.me) j.recordAt = res.d;
        return true;
      }
      return false;
    }

    // ---------- starting the event ----------
    async function start(state) {
      const k = K();
      const me = { name: t(TX.you), nation: state.nation, me: true, res: [] };
      const field = FIELD.map((x) => ({ x, name: x.name, nation: x.nation, p: profile(x), res: [], fallRound: x.falls === 'one' && Math.random() < 0.7 ? (Math.random() < 0.5 ? 0 : 1) : -1, fallsBoth: x.falls === 'two' && Math.random() < 0.7, dnf: x.falls === 'dnf' && Math.random() < 0.8 }));
      // the order by lot; the player never among the first or last four
      for (let i = field.length - 1; i > 0; i--) {
        const r = Math.floor(Math.random() * (i + 1));
        [field[i], field[r]] = [field[r], field[i]];
      }
      const at = 4 + Math.floor(Math.random() * (field.length + 1 - 8));
      field.splice(at, 0, me);
      E = { state, field, order: field, round: 0, longest: null, recordShown: [false, false] };
      state.field = field;
      state.order = field;
      state.calm = true;
      ui()?.classList.add('vgp-oly-1924');
      // still air on the day: no steady wind (the game's own gusts stay, small)
      if (game.params) {
        const was = game.params.wind;
        game.params.wind = 0;
        restoreWind = () => (game.params.wind = was);
      }
      vgp.windmill?.enter();
      vgp.film?.enter();
      vgp.sound24?.enter();
      kit1924(true);
      // the cards and the shots have the screen to themselves (the menu stands aside, as for the other openings)
      ui()?.classList.add('vgp-ceremony');
      try {
        await opening(state);
      } finally {
        ui()?.classList.remove('vgp-ceremony');
      }
      if (E && E.state === state && k.state === state) before();
    }

    function leave() {
      if (!E) return;
      E = null;
      hideHud();
      ui()?.classList.remove('vgp-oly-1924');
      vgp.windmill?.leave();
      vgp.film?.leave();
      vgp.sound24?.leave();
      vgp.director?.release();
      restoreWind?.();
      restoreWind = null;
      kit1924(false);
    }

    // ---------- the opening: cards and the establishing shot (6.3) ----------
    async function opening(state) {
      const film = vgp.film;
      if (!film) return;
      const mine = () => E && E.state === state;
      const ev = state.ev;
      const card = async (lines, hold) => (mine() ? film.card({ lines, hold }) : 'skip');
      if (state.inRun) {
        if ((await card(["LES JEUX OLYMPIQUES D'HIVER — CHAMONIX 1924", t(TX.title)], 6)) === 'skip') return;
        if ((await shots(state)) === 'skip' || !mine()) return;
      }
      if ((await card([TX.place, t(TX.day), t(TX.weather)], 6)) === 'skip') return;
      if ((await card([t(TX.recNone), t(TX.recWorld)], 6)) === 'skip') return;
      if (state.inRun) {
        const flag = vgp.nations.flag(state.nation, 1924, 120);
        flag.classList.add('fl24');
        await card([vgp.nations.name(state.nation, 1924), flag, t(TX.youFor, vgp.nations.name(state.nation, 1924)), t(TX.starters)], 6);
      }
      void ev;
    }
    /** The establishing shot: the jump from across the valley, the in-run from below, the judges and the ropes, the
     * view from the top. No bars and no sting: hard cuts, and an iris-in on the first. */
    async function shots(state) {
      const dir = vgp.director;
      if (!dir) return 'next';
      const hill = game.hill;
      const cfg = game.config.hill;
      const X = (d) => hill.xAtHillDistance(d);
      const G = (d) => hill.groundY(X(d));
      const v = game.jumper.pos.clone();
      const inrun = (s) => (hill.inrunPoint(s, v), [v.x, v.y, 0]);
      const top = inrun(hill.gateS);
      const lip = inrun(0);
      const orn = vgp.film.ornament();
      const iris = el('div', 'vgp-iris24');
      const layer = el('div', 'vgp-shot24', [iris, orn]);
      ui()?.append(layer);
      const release = vgp.lockInput();
      let skip = false;
      let next = null;
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && !ev.repeat) {
          if (ev.code === 'Escape') skip = true;
          if (['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(ev.code)) next?.();
        }
        return true;
      });
      layer.addEventListener('pointerdown', () => next?.());
      const wait = (s) => (skip ? Promise.resolve() : new Promise((res) => {
        const tm = setTimeout(done, s * 1000);
        function done() {
          clearTimeout(tm);
          next = null;
          res();
        }
        next = done;
      }));
      const S = vgp.mont?.shots?.() || {};
      // 1. from across the valley
      dir.cut({ from: S.far || [X(cfg.U) + 260, G(cfg.U) + 120, 230], to: S.farTo || [X(cfg.U) + 200, G(cfg.U) + 95, 180], look: S.farLook || [X(cfg.K * 0.4), G(cfg.K * 0.4) + 15, 0], fov: 44, seconds: 6 });
      iris.classList.add('open');
      await wait(5.2);
      // 2. the in-run from below
      if (!skip) {
        const at = (dx, z, up) => [lip[0] + dx, (game.world?.heightAt?.(lip[0] + dx, z) ?? G(0)) + up, z];
        dir.cut({ from: at(30, 26, 4), to: at(22, 20, 3), look: inrun(hill.gateS * 0.5), lookTo: [top[0], top[1] - 4, 0], fov: 50, seconds: 4.5 });
        await wait(4);
      }
      // 3. the judges' tower and the ropes
      if (!skip) {
        const xj = X(cfg.K * 0.63);
        const zj = -(hill.halfWidthAt(xj) + 9);
        dir.cut({ from: [xj + 34, G(cfg.K * 0.63) + 6, zj + 26], to: [xj + 26, G(cfg.K * 0.63) + 7, zj + 20], look: [xj, G(cfg.K * 0.63) + 4, zj * 0.6], fov: 46, seconds: 4.5 });
        await wait(4);
      }
      // 4. the view from the top
      if (!skip) {
        dir.cut({ from: [top[0] + 3, top[1] + 9, 5], to: [top[0] + 6, top[1] + 4, 1.5], look: [lip[0], lip[1] - 4, 0], lookTo: [X(cfg.K * 0.5), G(cfg.K * 0.5), 0], fov: 56, seconds: 4.5 });
        await wait(4.2);
      }
      offKey();
      release();
      layer.remove();
      dir.release();
      return skip ? 'skip' : 'next';
    }

    // ---------- before a jump ----------
    function before() {
      if (!E) return;
      const k = K();
      const round = E.round;
      const at = E.order.findIndex((j) => j.me);
      // those before the player jump now
      for (let i = 0; i < at; i++) {
        const j = E.order[i];
        if (j.res[round] || j.withdrawn) continue;
        if (round === 1 && j.dnf && j.res[0]?.fell) {
          j.withdrawn = true;
          continue;
        }
        j.res[round] = computerJump(j, round);
        note(j, j.res[round]);
      }
      show();
    }
    function show() {
      const k = K();
      const round = E.round;
      const at = E.order.findIndex((j) => j.me);
      const me = E.order[at];
      const list = ranked(round).filter((j) => !j.me);
      const body = [k.note(t(TX.startNo, at + 1, E.order.length), 'strong')];
      if (list.length) {
        const lead = round === 0 ? list[0].res[0].pts : totalOf(list[0]) * 2 - me.res[0].pts;
        E.need = lead + 0.001;
        body.push(k.note(t(TX.toLead, dec(m3(E.need)), dec(m1(half(5 * (E.need - 9)))))));
      } else {
        E.need = null;
        body.push(k.note(t(TX.first)));
      }
      body.push(k.note(longestNow(), 'long24'));
      if (list.length) body.push(k.table(heads(round), rows(round, list), 1924));
      k.panel({
        title: t(TX.round[round]),
        sub: `Chamonix 1924 · ${t(E.state.ev.name)}`,
        className: 'vgp-p24',
        body,
        buttons: [
          { label: t(TX.toGate), fn: go },
          { label: t(k.T.quit), kind: 'ghost', fn: () => k.askQuit(show) },
        ],
        onEsc: () => k.askQuit(show),
      });
    }
    function go() {
      E.recordNow = false;
      E.scored = null;
      K().jump();
      showHud();
    }

    // ---------- the player's jump: its marks (5.1) ----------
    function score(r) {
      if (!E) return;
      const len = half(r.distance);
      const tk = r.takeoff || {};
      const q = tk.grade === 'missed' ? 0 : clamp(tk.quality ?? 0, 0, 1);
      const take = q <= 0.4 ? 0 : q < 0.6 ? ((q - 0.4) / 0.2) * 1.2 : 1.2 + ((q - 0.6) / 0.4) * 1.8;
      const fl = vgp.windmill?.flight;
      const flight = fl ? fl.mark() : 2;
      const td = r.touchdown || {};
      const L = game.config.physics.landing;
      const fell = td.kind === 'fall';
      let land = 0;
      // (the upright flight lands harder than the modern one: a telemark is "hard" only past the soft range)
      const hard = vgp.windmill?.BODY?.hardTelemark ?? 6.6;
      if (td.kind === 'telemark') land = (td.impactMs || 0) > hard ? 2.4 : 3;
      else if (td.kind === 'twoFoot') land = (td.impactMs || 0) > L.telemarkSoftMaxImpact ? 0.6 : 1.5;
      const sum = fell ? flight * 0.125 : take + flight + land;
      const judges = [0, 1, 2].map(() => clamp(quarter(sum + 0.12 * gauss()), 0, fell ? 0.5 : 10));
      const style = judges.reduce((a, b) => a + b, 0) / 3;
      const lengthMark = fell ? len / 10 : len / 5;
      const pts = Math.min(20, lengthMark + style);
      r.distance = len;
      if (r.touchdown) r.touchdown.hillDistance = len;
      r.distancePoints = lengthMark;
      r.stylePoints = style;
      r.windPoints = 0;
      r.bonusPoints = 0;
      delete r.gate;
      r.total = pts;
      const me = E.order.find((j) => j.me);
      const res = { d: len, pts, fell, style, judges, parts: [take, flight, land], lengthMark };
      E.scored = res;
      E.state.last = { d: len, pts, fell };
      if (!fell && len >= RECORD) vgp.achievements?.award('record-olympique');
      E.recordNow = note(me, res);
      void me;
    }

    // after the touchdown: the record's card, the crowd
    game.events?.on?.('touchdown', (td) => {
      if (!E || !E.state.jumping) return;
      const fell = td.kind === 'fall';
      vgp.sound24?.landing(td.kind);
      const d = half(td.hillDistance);
      landCard(fell ? null : d);
      if (!fell) setTimeout(() => vgp.sound24?.crowd(clamp((d - 35) / 15, 0.2, 1)), 250);
      const longest = !E.longest || d > E.longest.d;
      if (!fell && d >= RECORD && longest && !E.recordShown[E.round]) {
        E.recordShown[E.round] = true;
        setTimeout(() => {
          if (!E) return;
          vgp.sound24?.flourish();
          vgp.sound24?.crowd(1);
          vgp.film?.card({ lines: ['RECORD OLYMPIQUE', t(TX.recordCard, dec(m1(d)))], hold: 3.4, className: 'record' });
        }, 1500);
      }
    });
    game.events?.on?.('takeoff', () => E && landCard(null, true));

    // ---------- after the player's jump: the others, one at a time ----------
    function after() {
      if (!E) return;
      const k = K();
      const round = E.round;
      const me = E.order.find((j) => j.me);
      me.res[round] = E.scored || { d: 0, pts: 0, fell: true };
      hideHud();
      const at = E.order.indexOf(me);
      const pending = E.order.slice(at + 1).filter((j) => !j.res[round] && !j.withdrawn);
      k.live({
        title: t(TX.round[round]),
        sub: `Chamonix 1924 · ${t(E.state.ev.name)}`,
        count: pending.length,
        heads: heads(round),
        era: 1924,
        cut: round === 1 ? 3 : 0,
        rule: round === 1 ? t(k.T.ruleMedals) : t(TX.ruleR1),
        nowLabel: t(TX.jumped),
        next(i) {
          const j = pending[i];
          if (round === 1 && j.dnf && j.res[0]?.fell) {
            j.withdrawn = true;
            return { ref: j, nation: j.nation, name: j.name, result: t(TX.dnf) };
          }
          const res = (j.res[round] = computerJump(j, round));
          const rec = note(j, res);
          return { ref: j, nation: j.nation, name: j.name, result: `${m1(res.d)} m${res.fell ? ` · ${t(TX.fell)}` : ''} · ${m3(res.pts)}${rec ? ` · ${t(TX.record)}` : ''}` };
        },
        rows: () => rows(round),
        status: (left) => {
          const p = ranked(round).indexOf(me) + 1;
          return round === 1 ? k.chairText(p, left, 3) : p === 1 ? { text: t(k.T.chairLead), cls: 'good' } : { text: t(k.T.chairPlace, p) };
        },
        done: () => {
          if (round === 0) {
            // the dnf: he does not come back for the second jump
            for (const j of E.order) if (j.dnf && j.res[0]?.fell) j.withdrawn = true;
            E.round = 1;
            before();
          } else end();
        },
      });
    }

    function end() {
      const k = K();
      const list = ranked(1);
      const me = list.find((j) => j.me);
      const place = list.indexOf(me) + 1;
      const board = k.table([t(TX.first2), t(TX.second2), t(TX.total)], rows(1, list), 1924, 3, '');
      k.finish({
        place,
        points: Math.round(totalOf(me) * 1000) / 1000,
        podium: list.filter((j) => !j.withdrawn).slice(0, 3).map((j) => ({ name: j.name, nation: j.nation, player: !!j.me })),
        board,
      });
    }

    // ---------- the 1924 HUD and scorecard (7.2) ----------
    let target = null;
    let land = null;
    function showHud() {
      hideHud();
      if (E?.need != null) {
        target = el('div', 'vgp-target24', [el('small', '', t(TX.target)), el('b', '', dec(m3(E.need))), el('span', '', `≈ ${dec(m1(half(5 * (E.need - 9))))} m`)]);
        ui()?.append(target);
      }
    }
    function hideHud() {
      target?.remove();
      target = null;
      land?.remove();
      land = null;
      document.querySelector('.vgp-score24')?.remove();
    }
    function landCard(d, clear) {
      land?.remove();
      land = null;
      if (clear || d == null) return;
      land = el('div', 'vgp-land24', dec(`${m1(d)} m`));
      ui()?.append(land);
    }
    // the scorecard: the length, the three judges' style marks, the jump's mark
    vgp.beforeRender(() => {
      if (!E || !E.state.jumping) return;
      if (game.game.phase !== 'result' || !E.scored || document.querySelector('.vgp-score24')) return;
      const s = E.scored;
      const k = K();
      const me = E.order.find((j) => j.me);
      const round = E.round;
      // where that puts him for now
      const mine = round === 0 ? s.pts : (me.res[0].pts + s.pts) / 2;
      const others = E.order.filter((j) => !j.me && j.res[round]);
      const place = 1 + others.filter((j) => (round === 0 ? j.res[0].pts : totalOf(j)) > mine).length;
      const btn = el('button', 'mb-btn vgp-oly-next', [el('span', '', t(TX.standings)), el('kbd', 'kb-only', 'SPACE')], { type: 'button' });
      btn.addEventListener('click', () => k.next());
      const p = s.parts.map((x) => dec(x.toFixed(1)));
      land?.remove();
      land = null;
      const card = el('div', 'vgp-score24 vgp-card24', [
        el('i', 'fan top'),
        el('i', 'fan bottom'),
        el('div', 'body', [
          el('h2', '', `${dec(m1(s.d))} m`),
          el('div', 'row', [el('span', '', t(TX.length)), el('b', '', dec(m3(s.lengthMark)))]),
          el('div', 'row', [el('span', '', t(TX.style)), el('span', 'judges', s.judges.map((x) => el('i', '', dec(x.toFixed(2))))), el('b', '', dec(m3(s.style)))]),
          el('small', 'parts', s.fell ? t(TX.fallLine) : t(TX.parts, ...p)),
          el('div', 'row big', [el('span', '', t(TX.jumpMark)), el('b', '', dec(m3(s.pts)))]),
          el('small', 'parts', t(TX.place2, place)),
        ]),
        el('div', 'foot', btn),
      ]);
      ui()?.append(card);
    });
    // the start (7.2, 7.3): no start light in 1924. While the track is not clear a small card says to wait; when the
    // game's own green light comes on the horn blows its two notes and the card says the track is clear, then goes.
    let green = false;
    let signal = null;
    let signalOff = 0;
    const setSignal = (text, cls) => {
      if (!signal) {
        signal = el('div', 'vgp-signal24');
        ui()?.append(signal);
      }
      if (signal.dataset.text !== text) {
        signal.dataset.text = text;
        signal.textContent = text;
        signal.className = `vgp-signal24 ${cls}`;
      }
    };
    const clearSignal = () => {
      signal?.remove();
      signal = null;
    };
    vgp.beforeRender(() => {
      const g = !!game.game.greenLight?.active;
      if (!E || !E.state.jumping) {
        green = g;
        if (signal) clearSignal();
        return;
      }
      if (g && !green) {
        vgp.sound24?.horn();
        setSignal(t(TX.clear), 'go');
        signalOff = performance.now() + 2600;
      } else if (!g && game.game.phase === 'gate') setSignal(t(TX.wait), 'wait');
      else if (signal && (game.game.phase !== 'gate' && game.game.phase !== 'inrun' ? true : signal.classList.contains('go') && performance.now() > signalOff)) clearSignal();
      green = g;
    });

    // ---------- the kit of 1924 (4.5) ----------
    // the sweater in the nation's first colour (a light one would vanish against the white cap: darkened)
    const WOOL = { NOR: '#ba0c2f', SWE: '#1d5c94', FIN: '#24427a', USA: '#2a3160', SUI: '#b81d1d', FRA: '#24407a', ITA: '#2f6b3a', CZE: '#24427a', SVK: '#24427a', POL: '#a8243a', AUT: '#b0202e', GER: '#2a2a2a', JPN: '#a8243a', CAN: '#b0202e', SLO: '#24427a', EST: '#24427a', UKR: '#24508f', KAZ: '#1f7f95', BUL: '#2f6b3a', CHN: '#a8243a' };
    function kit1924(on) {
      try {
        vgp.kit?.wear1924?.(on, WOOL[E?.state?.nation] || '#3d4a5c');
        vgp.models?.era1924?.(on);
      } catch (err) {
        console.error('[vgp] the 1924 kit', err);
      }
    }

    vgp.cham24 = {
      start,
      leave,
      after,
      score,
      /** Coubertin's words for a medal (a card: the first line French) */
      words: (medal) => vgp.t(medal === 0 ? TX.gold : TX.other),
      FIELD,
      get event() {
        return E;
      },
    };
  });
})();
