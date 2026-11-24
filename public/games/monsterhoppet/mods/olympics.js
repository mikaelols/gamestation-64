// The Olympic mode: Oslo 1952 and Lillehammer 1994.
//
// A button in the main menu opens the Games. The player picks a nation and jumps the Games as one run: the four
// events one after the other, each a whole competition against a field of invented jumpers from twenty nations.
// The run is kept between visits (an event that was under way starts again). Any event can also be jumped alone;
// the cinematics (the opening shots, the medal ceremony, the closing ceremonies) belong to the run only.
//
//   Oslo 1952, Holmenkollen       individual K-72: qualification, then two rounds
//   Lillehammer 1994, Lysgårds-   normal hill K-90 and large hill K-120: qualification, then two rounds
//   bakken                        large hill team K-120: four jumpers a nation, two rounds, eight jumps
//
// 50 start the qualification, the best 40 go on to the first round, the best 30 to the final round, which is jumped
// in reverse order. In the team event the best 8 of 12 nations jump the second round. Between jumps a board shows the
// standings; at the end the medals are handed out on a podium (olympic-venue.js) and kept in this browser.
//
// How it reaches the game: every jump is an ordinary single jump (game.startJump), on a hill of the event's own
// shape (olympic-hills.js builds it under the game). The points follow the rules of that hill size: 60 points at the
// K-point, 2.0 or 1.8 points a metre, wind and gate points scaled to match, no flight bonus. The game's own top list
// and personal best are left as they were. (If the hill cannot be rebuilt, the flying hill is used and its metres
// are scaled by K / 200.)
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp || !vgp.nations) return;
  const { el } = vgp;

  const KEY = 'olympics.v1';
  const FLYING_K = 200; // the game's own hill: what its wind and gate points are made for
  const QUALIFY = 40;
  const FINAL = 30;
  const TEAMS = 12;
  const TEAM_FINAL = 8;
  const HEAVY_WIND = 1.5; // m/s, average over a flight: from here on it counts as bad weather

  const GAMES = [
    {
      id: 'oslo52',
      era: 1952,
      city: 'Oslo',
      hill: { en: 'Holmenkollen', nb: 'Holmenkollbakken' },
      events: [{ id: 'oslo52-k72', kind: 'ind', hill: 'k72', K: 72, ppm: 2, name: { en: 'Individual · K-72', nb: 'Individuelt · K-72' } }],
    },
    {
      id: 'lh94',
      era: 1994,
      city: 'Lillehammer',
      hill: { en: 'Lysgårdsbakken', nb: 'Lysgårdsbakken' },
      events: [
        { id: 'lh94-k90', kind: 'ind', hill: 'k90', K: 90, ppm: 2, name: { en: 'Normal hill individual · K-90', nb: 'Normalbakke individuelt · K-90' } },
        { id: 'lh94-k120', kind: 'ind', hill: 'k120', K: 120, ppm: 1.8, name: { en: 'Large hill individual · K-120', nb: 'Stor bakke individuelt · K-120' } },
        { id: 'lh94-team', kind: 'team', hill: 'k120', K: 120, ppm: 1.8, name: { en: 'Large hill team · K-120', nb: 'Stor bakke lag · K-120' } },
      ],
    },
  ];

  // Four invented jumpers for every nation, the best first. None of them is a real athlete.
  const ROSTER = {
    NOR: ['Aksel Bratthaug', 'Jonas Tindevik', 'Sondre Kvamli', 'Trym Fonnås'],
    AUT: ['Lukas Steinbichl', 'Matthias Hochegg', 'Florian Wieshofer', 'Tobias Kranzmair'],
    GER: ['Felix Brandmeier', 'Jannik Thalhofer', 'Moritz Eschbach', 'Kilian Rothmoser'],
    JPN: ['Haruto Minekawa', 'Ren Yukishiro', 'Sota Kazehara', 'Daiki Shirayama'],
    FIN: ['Eero Kuusvaara', 'Antti Lumikoski', 'Ville Haapasalmi', 'Juho Tuulimaa'],
    SLO: ['Žiga Planinc', 'Luka Snežnik', 'Matic Gorjanec', 'Nejc Vetrovec'],
    POL: ['Kacper Wicherek', 'Jakub Śnieżyński', 'Marek Halny', 'Piotr Zaspa'],
    CZE: ['Vojtěch Sněhota', 'Ondřej Horal', 'Marek Větrný', 'Tomáš Skokan'],
    SUI: ['Nico Gletschmann', 'Remo Firnberger', 'Luca Alpiger', 'Jan Schneeberg'],
    FRA: ['Mathis Névier', 'Hugo Montclair', 'Léo Givrand', 'Théo Vallorcin'],
    ITA: ['Matteo Nevoso', 'Davide Cimalta', 'Luca Brinato', 'Simone Valfredda'],
    USA: ['Cody Winterborn', 'Tyler Frostwick', 'Jake Summit', 'Ryan Coldwater'],
    SWE: ['Oskar Fjällgren', 'Viktor Snöberg', 'Emil Isaksvall', 'Anton Backlöf'],
    CAN: ['Liam Snowden', 'Noah Whitepine', 'Ethan Laroche', 'Owen Frostad'],
    SVK: ['Martin Snehuliak', 'Patrik Tatranec', 'Jakub Vetrík', 'Samuel Horský'],
    KAZ: ['Arman Karzhanov', 'Daniyar Shynbek', 'Timur Akkarov', 'Nurlan Zhelbayev'],
    EST: ['Rasmus Lumiste', 'Karl Tuulik', 'Markus Mäeots', 'Siim Külmsalu'],
    UKR: ['Taras Snihur', 'Andriy Viterenko', 'Bohdan Hirchak', 'Oleksa Moroziuk'],
    BUL: ['Boris Snezhanov', 'Dimitar Planinski', 'Georgi Vetrev', 'Ivan Skokov'],
    CHN: ['Li Xuefeng', 'Wang Binghe', 'Zhang Yunshan', 'Chen Fengyi'],
  };
  const SKILL_STEP = [0.02, -0.05, -0.11, -0.2]; // how far each of a nation's four is from the nation's strength

  const T = {
    button: { en: 'Olympics', nb: 'OL' },
    title: { en: 'Olympic Winter Games', nb: 'Olympiske vinterleker' },
    hubSub: { en: 'Pick an event', nb: 'Velg en øvelse' },
    medals: { en: 'Your medals', nb: 'Medaljene dine' },
    medal: [{ en: 'Gold', nb: 'Gull' }, { en: 'Silver', nb: 'Sølv' }, { en: 'Bronze', nb: 'Bronse' }],
    noMedal: { en: 'no medal yet', nb: 'ingen medalje ennå' },
    close: { en: 'Close', nb: 'Lukk' },
    back: { en: 'Back', nb: 'Tilbake' },
    nation: { en: 'Pick your nation', nb: 'Velg nasjon' },
    start: { en: 'Start', nb: 'Start' },
    toGate: { en: 'To the gate', nb: 'Til bommen' },
    quit: { en: 'Leave the event', nb: 'Avbryt øvelsen' },
    quitAsk: { en: 'Leave the event? What you have jumped is lost.', nb: 'Avbryte øvelsen? Det du har hoppet, går tapt.' },
    quitYes: { en: 'Yes, leave', nb: 'Ja, avbryt' },
    quitNo: { en: 'Keep jumping', nb: 'Fortsett å hoppe' },
    left: { en: 'You left the event.', nb: 'Du avbrøt øvelsen.' },
    next: { en: 'Standings', nb: 'Resultatliste' },
    stage: {
      qual: { en: 'Qualification', nb: 'Kvalifisering' },
      r1: { en: 'First round', nb: '1. omgang' },
      r2: { en: 'Final round', nb: 'Finaleomgang' },
      t1: { en: 'Team · first round', nb: 'Lag · 1. omgang' },
      t2: { en: 'Team · final round', nb: 'Lag · finaleomgang' },
    },
    final: { en: 'Final result', nb: 'Sluttresultat' },
    startNo: { en: (n, of) => `You jump as number ${n} of ${of}`, nb: (n, of) => `Du hopper som nummer ${n} av ${of}` },
    jumped: { en: (n) => `${n} have jumped`, nb: (n) => `${n} har hoppet` },
    first: { en: 'You are first out. Nobody has jumped yet.', nb: 'Du er første hopper. Ingen har hoppet ennå.' },
    toLead: { en: (p) => `${p} points takes the lead`, nb: (p) => `${p} poeng gir ledelsen` },
    cutQ: { en: `The best ${QUALIFY} go on`, nb: `De ${QUALIFY} beste går videre` },
    cutF: { en: `The best ${FINAL} jump the final round`, nb: `De ${FINAL} beste hopper finaleomgangen` },
    cutT: { en: `The best ${TEAM_FINAL} nations jump the final round`, nb: `De ${TEAM_FINAL} beste nasjonene hopper finaleomgangen` },
    through: { en: (p) => `You are through, in place ${p}.`, nb: (p) => `Du er videre, på ${p}. plass.` },
    out: { en: (p) => `You are out, in place ${p}.`, nb: (p) => `Du er ute, på ${p}. plass.` },
    place: { en: (p) => `You finished in place ${p}.`, nb: (p) => `Du ble nummer ${p}.` },
    won: { en: (m) => `${m} medal!`, nb: (m) => `${m}medalje!` },
    nextRound: { en: 'Next round', nb: 'Neste omgang' },
    ceremony: { en: 'Medal ceremony', nb: 'Medaljeseremoni' },
    finish: { en: 'Finish', nb: 'Ferdig' },
    you: { en: 'You', nb: 'Du' },
    team: { en: 'team', nb: 'lag' },
    teamJump: { en: (n, name) => `Jumper ${n} of 4: ${name}`, nb: (n, name) => `Hopper ${n} av 4: ${name}` },
    provisional: { en: (p) => `Place for now: ${p}`, nb: (p) => `Foreløpig plass: ${p}` },
    col: { name: { en: 'Jumper', nb: 'Hopper' }, nation: { en: 'Nation', nb: 'Nasjon' }, m: 'm', pts: { en: 'Pts', nb: 'Poeng' }, total: { en: 'Total', nb: 'Totalt' }, r1: { en: '1st', nb: '1. omg.' }, r2: { en: '2nd', nb: '2. omg.' } },
    // the statement behind Russia's flag
    stTitle: { en: 'A statement from the developers', nb: 'En erklæring fra utviklerne' },
    stBody: {
      en: [
        'Russia is a terrorist state.',
        'It uses international sport and the achievements of its athletes as propaganda, to whitewash aggression and war crimes. That is why Russia cannot take part in these Games.',
        'We stand firmly with Ukraine and its right to freedom, sovereignty and self-determination.',
      ],
      nb: [
        'Russland er en terrorstat.',
        'Landet bruker internasjonal idrett og utøvernes prestasjoner som propaganda, for å hvitvaske aggresjon og krigsforbrytelser. Derfor får ikke Russland delta i disse lekene.',
        'Vi står fullt og helt sammen med Ukraina og landets rett til frihet, suverenitet og selvbestemmelse.',
      ],
    },
    slava: 'Slava Ukraini.',
    asUkraine: { en: 'Play as Ukraine', nb: 'Spill som Ukraina' },
    toNations: { en: 'Back to the nations', nb: 'Tilbake til nasjonene' },
    // the ceremony
    king: {
      1952: { en: 'King Haakon VII', nb: 'Kong Haakon VII' },
      1994: { en: 'King Harald V', nb: 'Kong Harald V' },
    },
    president: { en: 'President Volodymyr Zelenskyy', nb: 'President Volodymyr Zelenskyj' },
    official: { en: 'Master of ceremonies', nb: 'Seremonimester' },
    steps: { en: (who) => `${who} steps onto the podium`, nb: (who) => `${who} går opp på pallen` },
    kingGold: {
      1952: {
        en: ['Congratulations on the gold medal.', 'That was a splendid jump. Holmenkollen has seldom seen its like.'],
        nb: ['Gratulerer med gullmedaljen.', 'Det var et prektig hopp. Holmenkollen har sjelden sett maken.'],
      },
      1994: {
        en: ['Congratulations on your Olympic gold.', 'That was a jump we will remember for a long time.'],
        nb: ['Gratulerer med olympisk gull.', 'Det var et hopp vi kommer til å huske lenge.'],
      },
    },
    officialLine: {
      en: (m) => [`Congratulations on the ${m.toLowerCase()} medal.`],
      nb: (m) => [`Gratulerer med ${m.toLowerCase()}medaljen.`],
    },
    // all three golds at Lillehammer, for Norway
    sweepNorway: {
      nb: [
        'Tre olympiske gull på hjemmebane på Lillehammer – det du har utrettet her vil bli husket i generasjoner.',
        'Gjennom mot, disiplin og ekte idrettsglede har du samlet en hel nasjon og minnet verden på Norges storhet.',
        'På vegne av det norske folk: tusen takk for ditt enestående bidrag til fedrelandet.',
        'Gratulerer!',
      ],
      en: [
        'Three Olympic golds on home snow at Lillehammer – what you have done here will be remembered for generations.',
        'Through courage, discipline and a true joy in sport you have brought a whole nation together and reminded the world of Norway’s greatness.',
        'On behalf of the Norwegian people: thank you for your outstanding contribution to the fatherland.',
        'Congratulations!',
      ],
    },
    // ... and for any other nation
    sweepGuest: {
      nb: [
        'Tre olympiske gull på Lillehammer – det du har utrettet her vil bli husket i generasjoner.',
        'Med mot, disiplin og ekte idrettsglede har du vunnet et helt publikum og vist verden hva skihopping kan være.',
        'På vegne av vertsnasjonen: tusen takk, og gratulerer!',
      ],
      en: [
        'Three Olympic golds at Lillehammer – what you have done here will be remembered for generations.',
        'With courage, discipline and a true joy in sport you have won over a whole crowd and shown the world what ski jumping can be.',
        'On behalf of the host nation: thank you, and congratulations!',
      ],
    },
    // ... and for Ukraine
    sweepUkraine: {
      en: [
        'In the darkest of times, it is the unbreakable Ukrainian spirit that lights the way for the world.',
        'On this snow, before the eyes of every nation, you have shown what courage, resilience, and freedom look like.',
        'Thank you for lifting our blue-and-yellow flag high and giving our people a moment of pure pride when it matters most.',
        'Slava Ukraini!',
      ],
      nb: [
        'I de mørkeste tider er det den ukuelige ukrainske ånden som lyser vei for verden.',
        'På denne snøen, foran øynene på alle nasjoner, har du vist hva mot, utholdenhet og frihet er.',
        'Takk for at du løftet det blå og gule flagget vårt høyt, og ga folket vårt et øyeblikk av ren stolthet når det betyr mest.',
        'Slava Ukraini!',
      ],
    },
    heroyam: 'Heroyam slava!',
    run: { en: 'The Games', nb: 'Lekene' },
    runText: { en: 'All four events in a row, for one nation.', nb: 'Alle fire øvelsene etter hverandre, for én nasjon.' },
    runStart: { en: 'Start the Games', nb: 'Start lekene' },
    runGo: { en: 'Continue', nb: 'Fortsett' },
    runAgain: { en: 'Start over', nb: 'Start på nytt' },
    runNext: { en: (x) => `Next: ${x}`, nb: (x) => `Neste: ${x}` },
    runOn: { en: 'The Games go on', nb: 'Lekene fortsetter' },
    runPause: { en: 'Take a break', nb: 'Ta en pause' },
    runOver: { en: 'The Games are over', nb: 'Lekene er over' },
    singles: { en: 'Single events', nb: 'Enkeltøvelser' },
    noMedalShort: { en: 'no medal', nb: 'ingen medalje' },
    // the closing ceremony for a jumper with every gold
    grand: {
      en: (n) => [`${n} enters the stadium. Its flag bearer has won every gold there was to win.`, 'Oslo 1952 and Lillehammer 1994: four events, four golds.'],
      nb: (n) => [`${n} kommer inn på stadion. Flaggbæreren har vunnet alle gullene som var å vinne.`, 'Oslo 1952 og Lillehammer 1994: fire øvelser, fire gull.'],
    },
    grandOut: { en: 'The Olympic flame is put out. Thank you for the Games.', nb: 'Den olympiske ilden slukkes. Takk for lekene.' },
    closing: {
      en: (city, era) => `The Games of ${city} ${era} are over. Thank you for the jumps.`,
      nb: (city, era) => `Lekene i ${city} ${era} er over. Takk for hoppene.`,
    },
  };
  const t = (x, ...args) => {
    const v = vgp.t(x);
    return typeof v === 'function' ? v(...args) : v;
  };

  // ---------- what is kept ----------
  const saved = vgp.store.get(KEY, { nation: 'NOR', medals: {}, played: {}, sweep: false, grand: false, run: null });
  // every event in the order of the Games: what a run goes through
  const ORDER = GAMES.flatMap((g) => g.events.map((ev) => ({ g, ev })));
  const save = () => vgp.store.set(KEY, saved);

  // ---------- small helpers ----------
  const round1 = (v) => Math.round(v * 10) / 10;
  const half = (v) => Math.round(v * 2) / 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const gauss = () => {
    let u = 0;
    let w = 0;
    while (!u) u = Math.random();
    while (!w) w = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w);
  };
  const fmt = (v) => (Number.isFinite(v) ? v.toFixed(1) : '–');
  const factor = (ev) => (ev.ppm * ev.K) / (1.2 * FLYING_K); // what a "flying hill point" is worth on this hill
  // on the hill's own shape a jump is measured as it is; without it (no hook in the bundle) the flying hill's
  // metres are scaled down to this hill's size
  const scaled = () => !vgp.hills?.current;
  const toMetres = (ev, real) => half(scaled() ? (real * ev.K) / FLYING_K : real);
  const distancePoints = (ev, metres) => Math.max(0, round1(60 + (metres - ev.K) * ev.ppm));

  /** One jump by a computer jumper, in the same terms as the player's. */
  function simulate(skill, ev) {
    const s = clamp(skill + gauss() * 0.025, 0, 1);
    // from 0.8 K for the weakest to a little past the hill size for the best
    const d = half(clamp(ev.K * (0.8 + 0.3 * s + gauss() * 0.028), ev.K * 0.55, ev.K * 1.16));
    const fell = Math.random() < 0.025;
    const style = fell ? half(21 + Math.random() * 6) : half(clamp(49 + 8.5 * s + gauss() * 1.4, 40, 60));
    const wind = round1(gauss() * 2.5 * factor(ev));
    return { d, pts: round1(distancePoints(ev, d) + style + wind), fell };
  }

  function jumpersOf(code, count, shift) {
    const n = vgp.nations.get(code);
    return ROSTER[code].slice(0, count).map((name, i) => ({ name, nation: code, skill: clamp(n.strength + SKILL_STEP[i] + shift, 0.05, 0.97), res: {} }));
  }

  // ---------- the running event ----------
  let state = null;
  let osloGoldNow = false; // this sitting: Norway just won Oslo's gold in a run
  let expectMenu = false;
  let panelNow = null;

  vgp.ready((game) => {
    const ui = () => vgp.ui();
    const scoringCfg = game.config?.scoring;
    const difficulty = () => ({ easy: -0.1, hard: 0.03 })[game.settings?.difficulty] || 0;

    // ---------- a dialog with our own buttons ----------
    /** { title, sub?, body: Node[], buttons: [{ label, kind?, fn }], className?, onEsc? } -> { close } */
    function panel({ title, sub, body, buttons, className = '', onEsc }) {
      panelNow?.close();
      const release = vgp.lockInput();
      const head = el('div', 'sheet-head', [el('h2', '', title), sub ? el('div', 'vgp-sub', sub) : null]);
      const foot = el('div', 'sheet-foot vgp-oly-foot');
      const sheet = el('div', `mb-sheet vgp-sheet vgp-oly-sheet ${className}`, [head, el('div', 'sheet-body', body), foot], { role: 'dialog', 'aria-modal': 'true' });
      const modal = el('div', `mb-modal vgp-modal vgp-oly-modal ${className}`, sheet);
      let open = true;
      const self = {
        el: modal,
        close() {
          if (!open) return;
          open = false;
          offKey();
          modal.remove();
          release();
          if (panelNow === self) panelNow = null;
        },
      };
      let first = null;
      for (const b of buttons) {
        const btn = el('button', `mb-btn ${b.kind || ''}`, el('span', '', b.label), { type: 'button' });
        btn.addEventListener('click', () => b.fn(self));
        foot.append(btn);
        if (!first && !b.kind) first = btn;
      }
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && ev.code === 'Escape' && !ev.repeat) onEsc?.(self);
        return true;
      });
      ui()?.append(modal);
      (first || foot.firstChild)?.focus({ preventScroll: true });
      panelNow = self;
      return self;
    }

    // ---------- tables ----------
    const flagCell = (code, era) => el('span', 'fl', vgp.nations.flag(code, era, 48));
    /** rows: [{ place, nation, name, cells: [], me, faded }], heads: [], cutAfter: a line under that many rows */
    function table(heads, rows, era, cutAfter, cutText) {
      const body = el('tbody');
      rows.forEach((r, i) => {
        body.append(
          el('tr', `${r.me ? 'me' : ''}${r.faded ? ' faded' : ''}`, [
            el('td', 'pl mb-num', String(r.place)),
            el('td', 'nm', [flagCell(r.nation, era), el('span', '', r.name), el('small', '', r.nation)]),
            ...r.cells.map((c, k) => el('td', `n mb-num${k === r.cells.length - 1 ? ' tot' : ''}`, c)),
          ]),
        );
        if (cutAfter && i === cutAfter - 1 && rows.length > cutAfter) body.append(el('tr', 'cut', el('td', '', cutText || '', { colspan: String(2 + r.cells.length) })));
      });
      const head = el('thead', '', el('tr', '', [el('th', '', '#'), el('th', '', ''), ...heads.map((h) => el('th', 'n', h))]));
      const wrap = el('div', 'vgp-oly-table', el('table', '', [head, body]));
      // bring the player's row into view once the table is on screen
      requestAnimationFrame(() => wrap.querySelector('tr.me')?.scrollIntoView({ block: 'center' }));
      return wrap;
    }
    const note = (text, className = '') => el('p', `vgp-oly-note ${className}`, text);

    // ---------- starting and ending an event ----------
    let savedCfg = null;
    let bestsBefore = null;

    function begin(games, ev, nationCode, inRun = false) {
      const shift = difficulty();
      state = { games, ev, nation: nationCode, era: games.era, jumping: false, last: null, inRun };
      saved.nation = nationCode;
      save();
      vgp.hills?.set(ev.hill);
      vgp.venue?.enter({ id: games.id, era: games.era, city: games.city, hill: ev.hill });
      if (scoringCfg) {
        savedCfg = { kPoint: scoringCfg.kPoint, pointsAtK: scoringCfg.pointsAtK };
        scoringCfg.kPoint = ev.K;
        scoringCfg.pointsAtK = 60;
      }
      ui()?.classList.add('vgp-oly');

      // the opening titles first (olympic-director.js), then the first board
      const opening = (inRun && vgp.director?.intro({ city: games.city, era: games.era, hill: t(games.hill), event: t(ev.name), nation: nationCode })) || Promise.resolve();
      const mine = state;
      const then = (fn) => opening.catch(() => {}).then(() => state === mine && fn());

      if (ev.kind === 'team') {
        const order = vgp.nations.list.filter((n) => !n.barred).sort((a, b) => b.strength - a.strength);
        const codes = order.slice(0, TEAMS).map((n) => n.code);
        if (!codes.includes(nationCode)) codes[TEAMS - 1] = nationCode;
        state.teams = codes.map((code) => ({ nation: code, me: code === nationCode, members: jumpersOf(code, 4, code === nationCode ? 0 : shift), jumps: [[], []], total: 0 }));
        state.alive = [...state.teams];
        state.round = 0;
        state.group = 0;
        then(teamBefore);
      } else {
        const strong = new Set([...vgp.nations.list].filter((n) => !n.barred).sort((a, b) => b.strength - a.strength).slice(0, 10).map((n) => n.code));
        const field = [];
        for (const n of vgp.nations.list) if (!n.barred) field.push(...jumpersOf(n.code, strong.has(n.code) ? 3 : 2, shift));
        // the player takes the place of his nation's last starter
        const mine = field.filter((j) => j.nation === nationCode);
        const me = mine[mine.length - 1];
        Object.assign(me, { name: t(T.you), me: true, skill: 0.6 });
        state.field = field;
        state.alive = field;
        state.stage = 0;
        then(stageBefore);
      }
    }

    function restoreGame() {
      if (scoringCfg && savedCfg) Object.assign(scoringCfg, savedCfg);
      savedCfg = null;
      ui()?.classList.remove('vgp-oly');
      vgp.venue?.leave();
      vgp.hills?.reset();
    }

    function abandon(tell) {
      if (!state) return;
      state = null;
      panelNow?.close();
      restoreGame();
      if (tell) vgp.toast(t(T.left));
    }

    function askQuit(reopen) {
      panel({
        title: t(T.quit),
        body: [note(t(T.quitAsk))],
        buttons: [
          { label: t(T.quitNo), fn: reopen },
          { label: t(T.quitYes), kind: 'ghost', fn: () => abandon(true) },
        ],
        onEsc: reopen,
      });
    }

    /** Close the board and send the player to the gate. */
    function jump() {
      panelNow?.close();
      state.jumping = true;
      state.last = null;
      try {
        const b = game.scoring.bests();
        bestsBefore = { distance: b.distance, total: b.total, top: b.top.map((x) => ({ ...x })), raw: localStorage.getItem('monsterbakken.scores.v1') };
      } catch {
        bestsBefore = null;
      }
      game.game.startJump();
    }

    /** From the scorecard back to the board. */
    function afterJump() {
      if (!state?.jumping || !state.last) return;
      state.jumping = false;
      expectMenu = true;
      game.game.toMenu();
      expectMenu = false;
      if (state.ev.kind === 'team') teamAfter();
      else stageAfter();
    }

    // ---------- individual events ----------
    const STAGES = ['qual', 'r1', 'r2'];
    const metric = (stage) => (j) => (stage === 'r2' ? (j.res.r1?.pts || 0) + (j.res.r2?.pts ?? -1) : (j.res[stage]?.pts ?? -1));
    const ranked = (list, stage) => [...list].sort((a, b) => metric(stage)(b) - metric(stage)(a));
    const heads = (stage) => (stage === 'r2' ? [t(T.col.r1), t(T.col.r2), t(T.col.total)] : ['m', t(T.col.pts)]);
    const cells = (stage) => (j) =>
      stage === 'r2' ? [fmt(j.res.r1?.d), fmt(j.res.r2?.d), fmt(metric('r2')(j) + (j.res.r2 ? 0 : 1))] : [fmt(j.res[stage]?.d), fmt(j.res[stage]?.pts)];
    const rowsOf = (list, stage) => list.map((j, i) => ({ place: i + 1, nation: j.nation, name: j.name, me: j.me, cells: cells(stage)(j) }));

    function startOrder(stage) {
      if (stage === 'qual') return [...state.alive].sort((a, b) => a.skill + Math.random() * 0.3 - (b.skill + Math.random() * 0.3));
      return ranked(state.alive, STAGES[state.stage - 1]).reverse();
    }

    function stageBefore() {
      const stage = STAGES[state.stage];
      state.order = startOrder(stage);
      const at = state.order.findIndex((j) => j.me);
      for (let i = 0; i < at; i++) state.order[i].res[stage] = simulate(state.order[i].skill, state.ev);
      showStageBefore();
    }

    function showStageBefore() {
      const stage = STAGES[state.stage];
      const at = state.order.findIndex((j) => j.me);
      const done = ranked(state.order.slice(0, at), stage);
      const body = [note(t(T.startNo, at + 1, state.order.length), 'strong')];
      if (done.length) {
        const lead = metric(stage)(done[0]);
        const mine = stage === 'r2' ? state.order[at].res.r1.pts : 0;
        body.push(note(`${t(T.jumped, done.length)} · ${t(T.toLead, fmt(round1(lead - mine + 0.1)))}`));
        body.push(table(heads(stage), rowsOf(done, stage), state.era));
      } else body.push(note(t(T.first)));
      panel({
        title: t(T.stage[stage]),
        sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
        body,
        buttons: [
          { label: t(T.toGate), fn: jump },
          { label: t(T.quit), kind: 'ghost', fn: () => askQuit(showStageBefore) },
        ],
        onEsc: () => askQuit(showStageBefore),
      });
    }

    function stageAfter() {
      const stage = STAGES[state.stage];
      const me = state.order.find((j) => j.me);
      me.res[stage] = state.last;
      for (const j of state.order) if (!j.res[stage]) j.res[stage] = simulate(j.skill, state.ev);
      if (stage === 'r2') return finishIndividual();
      showStageAfter();
    }

    function showStageAfter() {
      const stage = STAGES[state.stage];
      const me = state.order.find((j) => j.me);
      const list = ranked(state.order, stage);
      const place = list.indexOf(me) + 1;
      const cut = stage === 'qual' ? QUALIFY : FINAL;
      const through = place <= cut;
      if (stage === 'qual' && !through) vgp.achievements?.award('tidlig-hjemreise');
      state.alive = list.slice(0, cut);
      panel({
        title: t(T.stage[stage]),
        sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
        body: [note(t(through ? T.through : T.out, place), through ? 'good' : 'bad'), table(heads(stage), rowsOf(list, stage), state.era, cut, t(stage === 'qual' ? T.cutQ : T.cutF))],
        buttons: through
          ? [
              { label: t(T.nextRound), fn: () => (state.stage++, stageBefore()) },
              { label: t(T.quit), kind: 'ghost', fn: () => askQuit(showStageAfter) },
            ]
          : [{ label: t(T.final), fn: finishIndividual }],
        onEsc: () => through && askQuit(showStageAfter),
      });
    }

    function finishIndividual() {
      // whoever is still in jumps the rounds that are left (the player may be out already)
      const all = state.field;
      let alive = ranked(all, 'qual').slice(0, QUALIFY);
      for (const j of alive) if (!j.res.r1 && !j.me) j.res.r1 = simulate(j.skill, state.ev);
      alive = ranked(alive.filter((j) => j.res.r1), 'r1').slice(0, FINAL);
      for (const j of alive) if (!j.res.r2 && !j.me) j.res.r2 = simulate(j.skill, state.ev);
      const finalists = ranked(alive.filter((j) => j.res.r2), 'r2');
      const rest1 = ranked(all.filter((j) => j.res.r1 && !finalists.includes(j)), 'r1');
      const rest0 = ranked(all.filter((j) => !j.res.r1), 'qual');
      const order = [...finalists, ...rest1, ...rest0];
      const me = all.find((j) => j.me);
      const rows = order.map((j, i) => ({
        place: i + 1,
        nation: j.nation,
        name: j.name,
        me: j.me,
        faded: !finalists.includes(j),
        cells: [fmt(j.res.r1?.d), fmt(j.res.r2?.d), fmt(j.res.r2 ? j.res.r1.pts + j.res.r2.pts : (j.res.r1?.pts ?? j.res.qual?.pts))],
      }));
      finish({
        place: order.indexOf(me) + 1,
        points: round1((me.res.r1?.pts || 0) + (me.res.r2?.pts || 0)),
        podium: finalists.slice(0, 3).map((j) => ({ name: j.name, nation: j.nation, player: !!j.me })),
        board: table([t(T.col.r1), t(T.col.r2), t(T.col.total)], rows, state.era, FINAL, ''),
      });
    }

    // ---------- the team event ----------
    const teamTotal = (tm) => round1(tm.jumps.flat().reduce((sum, j) => sum + j.pts, 0));
    const teamRound = (tm, r) => (tm.jumps[r].length ? fmt(round1(tm.jumps[r].reduce((sum, j) => sum + j.pts, 0))) : '–');
    const teamRanked = (list) => [...list].sort((a, b) => teamTotal(b) - teamTotal(a));
    const teamName = (tm) => vgp.nations.name(tm.nation, state.era);
    const teamRows = (list, out = []) =>
      [...list, ...out].map((tm, i) => ({ place: i + 1, nation: tm.nation, name: teamName(tm), me: tm.me, faded: out.includes(tm), cells: [teamRound(tm, 0), teamRound(tm, 1), fmt(teamTotal(tm))] }));
    const teamHeads = () => [t(T.col.r1), t(T.col.r2), t(T.col.total)];

    function teamBefore() {
      const mine = state.teams.find((tm) => tm.me);
      const member = mine.members[state.group];
      const list = teamRanked(state.alive);
      const out = teamRanked(state.teams.filter((tm) => !state.alive.includes(tm)));
      panel({
        title: t(T.stage[state.round ? 't2' : 't1']),
        sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
        body: [note(t(T.teamJump, state.group + 1, member.name), 'strong'), table(teamHeads(), teamRows(list, out), state.era)],
        buttons: [
          { label: t(T.toGate), fn: jump },
          { label: t(T.quit), kind: 'ghost', fn: () => askQuit(teamBefore) },
        ],
        onEsc: () => askQuit(teamBefore),
      });
    }

    function teamAfter() {
      const { round, group } = state;
      for (const tm of state.alive) tm.jumps[round][group] = tm.me ? state.last : simulate(tm.members[group].skill, state.ev);
      state.group++;
      if (state.group < 4) return teamBefore();
      const list = teamRanked(state.alive);
      const mine = list.find((tm) => tm.me);
      const place = list.indexOf(mine) + 1;
      if (round === 1) return finishTeam();
      const through = place <= TEAM_FINAL;
      const showCut = () =>
        panel({
          title: t(T.stage.t1),
          sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
          body: [note(t(through ? T.through : T.out, place), through ? 'good' : 'bad'), table(teamHeads(), teamRows(list), state.era, TEAM_FINAL, t(T.cutT))],
          buttons: through
            ? [
                {
                  label: t(T.nextRound),
                  fn: () => {
                    state.alive = list.slice(0, TEAM_FINAL);
                    state.round = 1;
                    state.group = 0;
                    teamBefore();
                  },
                },
                { label: t(T.quit), kind: 'ghost', fn: () => askQuit(showCut) },
              ]
            : [{ label: t(T.final), fn: finishTeam }],
          onEsc: () => through && askQuit(showCut),
        });
      showCut();
    }

    function finishTeam() {
      // the nations still in finish the final round (the player's may be out)
      const firstRound = teamRanked(state.teams);
      const finalists = state.round === 1 ? state.alive : firstRound.slice(0, TEAM_FINAL);
      for (const tm of finalists) for (let g = 0; g < 4; g++) if (!tm.jumps[1][g]) tm.jumps[1][g] = simulate(tm.members[g].skill, state.ev);
      const top = teamRanked(finalists);
      const out = teamRanked(state.teams.filter((tm) => !finalists.includes(tm)));
      const order = [...top, ...out];
      const mine = state.teams.find((tm) => tm.me);
      finish({
        place: order.indexOf(mine) + 1,
        points: teamTotal(mine),
        podium: top.slice(0, 3).map((tm) => ({ name: teamName(tm), nation: tm.nation, player: !!tm.me })),
        board: table(teamHeads(), teamRows(top, out), state.era, TEAM_FINAL, ''),
      });
    }

    // ---------- the end of an event: the result, the medals, the ceremony ----------
    function finish({ place, points, podium, board }) {
      const { ev, games, nation, era } = state;
      const medal = place <= 3 ? place - 1 : -1;
      saved.played[ev.id] = true;
      const had = saved.medals[ev.id];
      const newGold = medal === 0 && had?.medal !== 0;
      if (medal >= 0 && (!had || medal < had.medal || (medal === had.medal && medal === 0))) saved.medals[ev.id] = { medal, nation, points, at: Date.now() };
      // all three golds at Lillehammer
      const lh = GAMES[1].events.map((e) => saved.medals[e.id]);
      const sweep = games.id === 'lh94' && medal === 0 && lh.every((m) => m?.medal === 0) && (newGold || !saved.sweep);
      if (sweep) saved.sweep = true;
      // a run moves on to its next event
      const run = state.inRun ? saved.run : null;
      if (run) {
        run.medals[run.at] = medal;
        run.at += 1;
      }
      // every gold there is, at both Games, in one run
      const grand = !!run && run.at >= ORDER.length && ORDER.every((o, i) => run.medals[i] === 0);
      if (grand) saved.grand = true;
      save();

      const a = vgp.achievements;
      a?.award('olympian');
      if (medal >= 0) a?.award('olympic-medal');
      if (medal === 0) a?.award('olympic-gold');
      if (medal === 0 && !state.calm) a?.award('darlig-vaer'); // every one of the event's jumps in heavy wind
      // Oslo's gold and then Lillehammer's first, for Norway, in one run and one sitting: both kings met
      if (ev.id === ORDER[0].ev.id) osloGoldNow = !!run && nation === 'NOR' && medal === 0;
      else {
        if (ev.id === ORDER[1].ev.id && run && osloGoldNow && nation === 'NOR' && medal === 0) a?.award('for-vart-fedreland');
        osloGoldNow = false;
      }
      if (medal >= 0 && ev.kind === 'team') a?.award('team-medal');
      if (lh.every((m) => m?.medal === 0)) a?.award('clean-sweep');
      if (grand) a?.award('all-golds');

      // in a run the flame goes out after the last event of each Games; alone, the first time all of them are done
      // the ceremonies belong to a run: there the flame goes out after the last event of each Games
      const close = !!run && games.events[games.events.length - 1] === ev;
      const headline = medal >= 0 ? t(T.won, t(T.medal[medal])) : t(T.place, place);

      const end = async () => {
        panelNow?.close();
        if (run && medal >= 0) await vgp.venue?.ceremony(ceremonyFor({ medal, podium, sweep, lh }));
        if (grand && state) await vgp.venue?.grandClosing({ nation, lines: t(T.grand, vgp.nations.name(nation, era)), out: t(T.grandOut) });
        else if (close && state) await vgp.venue?.closing(t(T.closing, games.city, era));
        if (!state) return;
        state = null;
        restoreGame();
        if (run) between();
        else hub();
      };
      panel({
        title: t(T.final),
        sub: `${games.city} ${era} · ${t(ev.name)}`,
        body: [note(headline, medal >= 0 ? `good medal-${medal}` : ''), board],
        buttons: [{ label: t(run && medal >= 0 ? T.ceremony : T.finish), fn: end }],
      });
    }

    function ceremonyFor({ medal, podium, sweep, lh }) {
      const { ev, games, era } = state;
      const king = t(T.king[era]);
      let presenter = 'official';
      let who = t(T.official);
      let lines = t(T.officialLine, t(T.medal[medal]));
      let after = [];
      if (medal === 0) {
        presenter = era === 1952 ? 'haakon' : 'harald';
        who = king;
        lines = t(T.kingGold[era]);
        if (sweep) {
          const nations = new Set(lh.map((m) => m.nation));
          if (nations.size === 1 && nations.has('UKR')) {
            presenter = 'zelensky';
            who = t(T.president);
            lines = t(T.sweepUkraine);
            // the jumper, silent until now, answers
            after = [{ who: t(T.you), text: T.heroyam, pause: 1.2 }];
          } else lines = t(nations.size === 1 && nations.has('NOR') ? T.sweepNorway : T.sweepGuest);
        }
      }
      return {
        title: `${t(ev.name)}`,
        podium,
        presenter,
        presenterLine: t(T.steps, who),
        lines: [...lines.map((text) => ({ who, text })), ...after],
        games,
      };
    }

    // ---------- the hub, the nations, the statement ----------
    const dot = (medal) => el('i', `vgp-medal m${medal}`, '', { title: t(T.medal[medal]) });

    const eventName = (o) => `${o.g.city} ${o.g.era} · ${t(o.ev.name)}`;
    /** The run so far, one line an event. */
    function runRows(run) {
      return el('div', 'vgp-oly-run-rows', ORDER.map((o, i) => {
        const m = run.medals[i];
        const what = i >= run.at ? null : m >= 0 ? [dot(m), el('small', '', t(T.medal[m]))] : [el('small', 'none', t(T.noMedalShort))];
        return el('div', `row${i === run.at ? ' next' : ''}${i < run.at ? ' done' : ''}`, [el('span', '', eventName(o)), el('span', 'got', what || [])]);
      }));
    }
    const startRun = () => pickNation(ORDER[0].g, ORDER[0].ev, saved.nation, true);
    const goOn = () => begin(ORDER[saved.run.at].g, ORDER[saved.run.at].ev, saved.run.nation, true);

    /** Between two events of a run, and after the last. */
    function between() {
      const run = saved.run;
      if (!run) return hub();
      if (run.at >= ORDER.length) {
        saved.run = null;
        save();
        return panel({
          title: t(T.runOver),
          sub: vgp.nations.name(run.nation, 1994),
          className: 'vgp-oly-hub',
          body: [runRows(run)],
          buttons: [{ label: t(T.finish), fn: hub }],
          onEsc: hub,
        });
      }
      panel({
        title: t(T.runOn),
        sub: t(T.runNext, eventName(ORDER[run.at])),
        className: 'vgp-oly-hub',
        body: [runRows(run)],
        buttons: [
          { label: t(T.runGo), fn: goOn },
          { label: t(T.runPause), kind: 'ghost', fn: hub },
        ],
        onEsc: hub,
      });
    }

    function hub() {
      // the run: start it, or go on where it stands
      const run = saved.run && saved.run.at < ORDER.length ? saved.run : null;
      const go = el('button', 'mb-btn', el('span', '', run ? t(T.runGo) : t(T.runStart)), { type: 'button' });
      go.addEventListener('click', run ? goOn : startRun);
      const again = run ? el('button', 'mb-btn ghost', el('span', '', t(T.runAgain)), { type: 'button' }) : null;
      again?.addEventListener('click', () => {
        saved.run = null;
        save();
        startRun();
      });
      const runCard = el('section', 'vgp-oly-run', [
        el('div', 'top', [el('b', '', t(T.run)), el('span', '', run ? `${vgp.nations.name(run.nation, 1994)} · ${t(T.runNext, eventName(ORDER[run.at]))}` : t(T.runText))]),
        run ? runRows(run) : null,
        el('div', 'go', [go, again]),
      ]);
      const cards = GAMES.map((g) => {
        const rows = g.events.map((ev) => {
          const m = saved.medals[ev.id];
          const b = el('button', 'mb-btn sec vgp-oly-event', [
            el('span', 'nm', t(ev.name)),
            m ? el('span', 'got', [dot(m.medal), el('small', '', `${t(T.medal[m.medal])} · ${m.nation}`)]) : el('small', 'none', t(T.noMedal)),
          ], { type: 'button' });
          b.addEventListener('click', () => pickNation(g, ev));
          return b;
        });
        const badge = document.createElement('canvas');
        badge.width = 220;
        badge.height = 110;
        const c = badge.getContext('2d');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, 220, 110);
        vgp.venue?.paintRings?.(c, 110, 44, 19);
        return el('section', `vgp-oly-games era${g.era}`, [el('div', 'top', [badge, el('div', '', [el('b', '', `${g.city} ${g.era}`), el('span', '', t(g.hill))])]), ...rows]);
      });
      const count = [0, 1, 2].map((k) => Object.values(saved.medals).filter((m) => m.medal === k).length);
      const tally = el('p', 'vgp-oly-tally', [el('span', '', `${t(T.medals)}:`), ...count.flatMap((n, k) => [dot(k), el('b', 'mb-num', String(n))])]);
      panel({
        title: t(T.title),
        sub: t(T.hubSub),
        className: 'vgp-oly-hub',
        body: [tally, runCard, el('h3', '', t(T.singles)), el('div', 'vgp-oly-cards', cards)],
        buttons: [{ label: t(T.close), kind: 'ghost', fn: (p) => p.close() }],
        onEsc: (p) => p.close(),
      });
    }

    function pickNation(g, ev, chosen = saved.nation, forRun = false) {
      let code = vgp.nations.get(chosen)?.barred ? 'NOR' : chosen;
      const grid = el('div', 'vgp-oly-nations');
      const paint = () => {
        grid.replaceChildren(
          ...vgp.nations.list.map((n) => {
            const b = el('button', `vgp-oly-nation${n.code === code ? ' sel' : ''}${n.barred ? ' barred' : ''}`, [vgp.nations.flag(n.code, g.era, 96), el('span', '', vgp.nations.name(n.code, g.era))], {
              type: 'button',
              'aria-pressed': String(n.code === code),
            });
            b.addEventListener('click', () => {
              if (n.barred) return statement(g, ev, code, forRun);
              code = n.code;
              paint();
            });
            return b;
          }),
        );
      };
      paint();
      panel({
        title: t(T.nation),
        sub: forRun ? t(T.run) : `${g.city} ${g.era} · ${t(ev.name)}`,
        className: 'vgp-oly-pick',
        body: [grid],
        buttons: [
          {
            label: t(T.start),
            fn: () => {
              if (forRun) {
                saved.run = { nation: code, at: 0, medals: [] };
                save();
              }
              begin(g, ev, code, forRun);
            },
          },
          { label: t(T.back), kind: 'ghost', fn: hub },
        ],
        onEsc: hub,
      });
    }

    function statement(g, ev, chosen, forRun) {
      const flag = vgp.nations.flag('UKR', 1994, 160);
      panel({
        title: t(T.stTitle),
        className: 'vgp-oly-statement',
        body: [flag, ...vgp.t(T.stBody).map((p, i) => el('p', i ? '' : 'lead', p)), el('p', 'slava', T.slava)],
        buttons: [
          { label: t(T.asUkraine), fn: () => pickNation(g, ev, 'UKR', forRun) },
          { label: t(T.toNations), kind: 'ghost', fn: () => pickNation(g, ev, chosen, forRun) },
        ],
        onEsc: () => pickNation(g, ev, chosen, forRun),
      });
    }

    // ---------- the jump itself ----------

    // The scored jump: let the other mods see it as it is (real metres), then turn it into this hill's numbers.
    const original = globalThis.__gs64jump;
    globalThis.__gs64jump = (r) => {
      if (!state?.jumping || !r || typeof r.distance !== 'number') return original?.(r);
      // no hill record, personal best or top-list place can come out of an Olympic jump
      r.beatsHillRecord = false;
      r.isPersonalBest = false;
      r.isBestTotal = false;
      original?.(r);
      if ((r.judges || []).some((j) => j >= 20)) vgp.achievements?.award('perfectionist');
      if (Math.abs(r.windAvg || 0) < HEAVY_WIND) state.calm = true; // one jump in quiet air: not a bad-weather win
      const ev = state.ev;
      const f = factor(ev);
      const d = toMetres(ev, r.distance);
      r.distance = d;
      if (r.touchdown) r.touchdown.hillDistance = d;
      r.distancePoints = distancePoints(ev, d);
      r.windPoints = round1((r.windPoints || 0) * f);
      if (r.gate) r.gate.points = round1(r.gate.points * f);
      r.bonusPoints = 0;
      r.total = round1(r.distancePoints + (r.stylePoints || 0) + r.windPoints + (r.gate?.points || 0));
      r.olympic = true;
      Object.defineProperty(r, 'rank', { get: () => 0, set() {}, enumerable: true, configurable: true });
      state.last = { d, pts: r.total, fell: r.touchdown?.kind === 'fall' };
      state.scoredAt = performance.now();
    };

    // ... and take it out of the game's own top list again
    function restoreBests() {
      if (!bestsBefore) return;
      try {
        const b = game.scoring.bests();
        b.distance = bestsBefore.distance;
        b.total = bestsBefore.total;
        b.top.length = 0;
        b.top.push(...bestsBefore.top);
        if (bestsBefore.raw == null) localStorage.removeItem('monsterbakken.scores.v1');
        else localStorage.setItem('monsterbakken.scores.v1', bestsBefore.raw);
      } catch {
        /* the list keeps the jump */
      }
    }
    game.events?.on?.('result', (r) => {
      if (!r?.olympic) return;
      restoreBests();
      setTimeout(restoreBests, 0);
    });

    vgp.on('phase', (p) => {
      if (!state) return;
      // the flight course (rings, bells, gulls) is not part of an Olympic jump
      if (p.phase === 'gate') {
        try {
          game.course?.clear?.();
        } catch {
          /* it stays */
        }
      }
      // back in the menu in the middle of a jump: the player left through the pause menu
      if (p.phase === 'menu' && state.jumping && !expectMenu) abandon(true);
    });

    // No second tries: R is off during an Olympic jump, and the scorecard's own buttons give way to ours.
    vgp.onKey((ev) => {
      if (!state?.jumping || vgp.inputLocked) return false;
      if (ev.code === 'KeyR') return true;
      if (game.game.phase !== 'result') return false;
      if (['Space', 'Enter', 'NumpadEnter'].includes(ev.code)) {
        if (ev.type === 'keydown' && !ev.repeat && performance.now() - (state.scoredAt || 0) > 900) afterJump();
        return true;
      }
      return false;
    });

    function provisionalPlace() {
      if (!state?.last) return 0;
      if (state.ev.kind === 'team') {
        const mine = state.teams.find((tm) => tm.me);
        const now = teamTotal(mine) + state.last.pts;
        return 1 + state.alive.filter((tm) => !tm.me && teamTotal(tm) > now).length;
      }
      const stage = STAGES[state.stage];
      const me = state.order.find((j) => j.me);
      const mine = state.last.pts + (stage === 'r2' ? me.res.r1.pts : 0);
      return 1 + state.order.filter((j) => !j.me && j.res[stage] && metric(stage)(j) > mine).length;
    }

    // The HUD and the scorecard, every frame while an Olympic jump is on.
    let lastBig = '';
    const NUMBER = /([+−-]?)\s*(\d+(?:[.,]\d+)?)(\s*m)/;
    vgp.beforeRender(() => {
      if (!state?.jumping) return;
      const ev = state.ev;
      const phase = game.game.phase;

      // metres on this hill's tape
      const big = document.querySelector('.hud-main .row0 .mb-num.big');
      const delta = document.querySelector('.hud-main .kdelta');
      if (scaled() && big && delta && delta.textContent && /\d/.test(delta.textContent) && phase !== 'result') {
        if (big.textContent !== lastBig) {
          const real = parseFloat(big.textContent);
          if (Number.isFinite(real)) {
            const d = (real * ev.K) / FLYING_K;
            big.textContent = lastBig = d.toFixed(1);
            const off = d - ev.K;
            delta.textContent = delta.textContent.replace(NUMBER, `${off < 0 ? '−' : '+'}${Math.abs(off).toFixed(1)}$3`);
          }
        }
      }
      const land = document.querySelector('.mb-land:not(.mb-hidden) .dist .n');
      if (scaled() && land && !land.dataset.vgpOly) {
        const real = parseFloat(land.textContent);
        if (Number.isFinite(real)) {
          land.textContent = toMetres(ev, real).toFixed(1);
          land.dataset.vgpOly = '1';
        }
      }

      // the scorecard: our button, the place for now, and no flight bonus line
      if (phase !== 'result' || !state.last) return;
      const card = document.querySelector('.mb-result .res-card');
      if (!card || card.querySelector('.vgp-oly-next')) return;
      const lines = [...card.querySelectorAll('.res-body .res-line:not(.vgp-gate-line)')];
      if (lines[3]) lines[3].classList.add('vgp-oly-hide'); // length, style, wind, then the flight bonus
      const btn = el('button', 'mb-btn vgp-oly-next', [el('span', '', t(T.next)), el('kbd', 'kb-only', 'SPACE')], { type: 'button' });
      btn.addEventListener('click', afterJump);
      card.append(el('div', 'vgp-oly-card-foot', [el('span', 'place', t(T.provisional, provisionalPlace())), btn]));
    });
    vgp.on('phase', (p) => {
      if (p.phase === 'gate') {
        lastBig = '';
        document.querySelectorAll('[data-vgp-oly]').forEach((n) => delete n.dataset.vgpOly);
      }
    });

    // ---------- the menu button ----------
    let tries = 0;
    const wait = setInterval(() => {
      const buttons = document.querySelector('.menu-buttons');
      if (!buttons) {
        if (++tries > 100) clearInterval(wait);
        return;
      }
      clearInterval(wait);
      const icon = document.createElement('canvas');
      icon.width = 132;
      icon.height = 64;
      icon.className = 'rings';
      const c = icon.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 132, 64);
      vgp.venue?.paintRings?.(c, 66, 25, 12);
      const label = el('span', '', t(T.button));
      const btn = el('button', 'mb-btn sec vgp-oly-btn', [icon, label], { type: 'button' });
      btn.addEventListener('click', hub);
      (buttons.querySelector('.menu-row') || buttons.lastChild).before(btn);
      vgp.on('lang', () => (label.textContent = t(T.button)));
    }, 100);

    vgp.olympics = { open: hub, get state() { return state; }, games: GAMES };
  });
})();
