// The main menu: the Olympic Games as the one big button (start or continue, Space), then PRACTICE (every event on
// its own, and the flying hill's free jump and competition) and PROGRAMME, the game's own row (how to play, top list,
// settings), ACHIEVEMENTS and LOCKER, and a medal table at the bottom. The game's own two start buttons stay in the
// page, hidden: the practice screen presses them.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  const TEXT = {
    achievements: { en: 'Achievements', nb: 'Prestasjoner' },
    locker: { en: 'Locker', nb: 'Garderobe' },
    points: { en: 'points', nb: 'poeng' },
    secret: { en: 'Secret', nb: 'Hemmelig' },
    secretText: { en: 'Keep jumping to find this one.', nb: 'Fortsett å hoppe for å finne denne.' },
    earned: { en: 'Earned', nb: 'Oppnådd' },
    yourPoints: { en: 'Achievement points', nb: 'Prestasjonspoeng' },
    bib: { en: 'Bib number', nb: 'Startnummer' },
    ski: { en: 'Skis', nb: 'Ski' },
    suit: { en: 'Suit', nb: 'Dress' },
    helmet: { en: 'Helmet', nb: 'Hjelm' },
    wearing: { en: 'Wearing', nb: 'I bruk' },
    lockerHint: { en: 'Unlock more by earning achievements.', nb: 'Lås opp mer ved å oppnå prestasjoner.' },
    turn: { en: 'Drag to turn him', nb: 'Dra for å snu ham' },
    tier: { bronze: { en: 'Bronze', nb: 'Bronse' }, silver: { en: 'Silver', nb: 'Sølv' }, gold: { en: 'Gold', nb: 'Gull' } },
    // the front end
    lead: { en: 'Olympic Winter Games', nb: 'Olympiske vinterleker' },
    season: { en: 'Chamonix 1924 · Oslo 1952 · Lillehammer 1994', nb: 'Chamonix 1924 · Oslo 1952 · Lillehammer 1994' },
    tag: { en: (n) => `${n} events · three Games · one set of medals`, nb: (n) => `${n} øvelser · tre leker · ett sett medaljer` },
    begin: { en: 'Start the Games', nb: 'Start lekene' },
    goOn: { en: 'Continue the Games', nb: 'Fortsett lekene' },
    startOver: { en: 'Start over', nb: 'Start på nytt' },
    beginSub: { en: 'Pick a nation, go for every medal', nb: 'Velg nasjon, gå for alle medaljene' },
    eventOf: { en: (i, n) => `Event ${i} of ${n}`, nb: (i, n) => `Øvelse ${i} av ${n}` },
    nextEvent: { en: 'Next event', nb: 'Neste øvelse' },
    upNext: { en: 'Up next', nb: 'Neste' },
    fmtInd: { en: 'Qualification + 2 rounds', nb: 'Kvalifisering + 2 omganger' },
    fmtTeam: { en: '4 jumpers · 2 rounds', nb: '4 hoppere · 2 omganger' },
    fmtSkate: { en: 'Pairs · one race', nb: 'Par · ett løp' },
    fmtRuns: { en: (n) => (n === 1 ? 'One run' : `${n} runs`), nb: (n) => (n === 1 ? 'Én omgang' : `${n} omganger`) },
    placeN: { en: (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'} place`, nb: (n) => `${n}. plass` },
    noFinish: { en: 'No result', nb: 'Uten resultat' },
    doneOf: { en: (a, b) => `${a} of ${b} done`, nb: (a, b) => `${a} av ${b} ferdig` },
    nEvents: { en: (n) => `${n} ${n === 1 ? 'event' : 'events'}`, nb: (n) => `${n} ${n === 1 ? 'øvelse' : 'øvelser'}` },
    nMedals: { en: (n) => `${n} ${n === 1 ? 'medal' : 'medals'}`, nb: (n) => `${n} ${n === 1 ? 'medalje' : 'medaljer'}` },
    noMedalShort: { en: 'No medal', nb: 'Ingen medalje' },
    theGames: { en: 'The Games', nb: 'Lekene' },
    yourGames: { en: 'Your Games', nb: 'Dine leker' },
    yourMedals: { en: 'Your medals', nb: 'Medaljene dine' },
    medalsWon: { en: 'Medals', nb: 'Medaljer' },
    venue: { en: 'Venue', nb: 'Arena' },
    sports: { en: 'Sports', nb: 'Idretter' },
    sportsList: { en: 'Ski jumping, bobsleigh, slalom, giant slalom, downhill, speed skating', nb: 'Skihopp, bob, slalåm, storslalåm, utfor, skøyter' },
    editions: { en: 'Olympic editions', nb: 'Olympiske leker' },
    editionOf: { en: (r) => `${r} Olympic Winter Games`, nb: (r) => `De ${r}. olympiske vinterleker` },
    gamesTitle: { en: 'Olympic Games', nb: 'Olympiske leker' },
    gamesSub: { en: 'Both Games as one run, for one nation', nb: 'Begge lekene som ett løp, for én nasjon' },
    practiceTitle: { en: 'Practice', nb: 'Trening' },
    practiceSub: { en: 'Train · one event at a time · master the venues', nb: 'Tren · én øvelse om gangen · lær arenaene' },
    leaderboard: { en: 'Leaderboard', nb: 'Toppliste' },
    howto: { en: 'How to play', nb: 'Slik spiller du' },
    settings: { en: 'Settings', nb: 'Innstillinger' },
    events: { en: 'Events', nb: 'Øvelser' },
    flying: { en: 'Ski flying · K-200', nb: 'Skiflyging · K-200' },
    flyingText: { en: 'The monster hill. Fly past 250 metres and chase the hill record.', nb: 'Monsterbakken. Fly over 250 meter og jakt på bakkerekorden.' },
    freeJump: { en: 'Free jump', nb: 'Fritt hopp' },
    competition: { en: 'Competition', nb: 'Konkurranse' },
    singleHint: { en: 'The whole event, for a medal', nb: 'Hele øvelsen, om medalje' },
    compete: { en: 'Compete', nb: 'Konkurrer' },
    freeRun: { en: 'Free run', nb: 'Fri kjøring' },
    boardSub: { en: 'Your records on this device', nb: 'Rekordene dine på denne enheten' },
    rank: { en: 'Rank', nb: 'Plass' },
    distance: { en: 'Distance', nb: 'Lengde' },
    date: { en: 'Date', nb: 'Dato' },
    noJumps: { en: 'No jumps yet. Fly the monster hill to get on the board.', nb: 'Ingen hopp ennå. Fly i monsterbakken for å komme på lista.' },
    jumpNow: { en: 'Jump now', nb: 'Hopp nå' },
    records: { en: 'Personal records', nb: 'Personlige rekorder' },
    longest: { en: 'Longest jump', nb: 'Lengste hopp' },
    bestPoints: { en: 'Best score', nb: 'Beste poeng' },
    bestTimes: { en: 'Best times · free runs', nb: 'Beste tider · fri kjøring' },
    olympicMedals: { en: 'Olympic medals', nb: 'OL-medaljer' },
    noNation: { en: 'No nation yet', nb: 'Ingen nasjon ennå' },
    keyStart: { en: 'Start the Games', nb: 'Start lekene' },
    keyGoOn: { en: 'Continue', nb: 'Fortsett' },
    keyBack: { en: 'Back', nb: 'Tilbake' },
    keySound: { en: 'Sound', nb: 'Lyd' },
  };
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 16.7 6.5 19.8l1.2-6.2L3.1 9.3l6.2-.8z"/></svg>';
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5v10h-13V10zm2 0h6V7.5a3 3 0 0 0-6 0z"/></svg>';
  const icon = (svg, className) => {
    const span = el('span', className);
    span.innerHTML = svg;
    return span;
  };
  const number = (n) => n.toLocaleString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB');

  // ---------- the achievements screen ----------

  function openAchievements() {
    const a = vgp.achievements;
    const all = a.all();
    const order = { gold: 0, silver: 1, bronze: 2 };
    all.sort((x, y) => (y.at ? 1 : 0) - (x.at ? 1 : 0) || (order[x.tier] ?? 3) - (order[y.tier] ?? 3));

    const bar = el('div', 'vgp-bar', el('i'));
    bar.firstChild.style.width = `${Math.round((a.count() / Math.max(1, a.total())) * 100)}%`;

    const item = (x) => {
      const hidden = x.secret && !x.at;
      const words = el('div', 'words', [
        el('b', '', hidden ? vgp.t(TEXT.secret) : x.title),
        el('span', '', hidden ? vgp.t(TEXT.secretText) : x.text),
      ]);
      if (x.goal && !x.at) {
        const p = el('div', 'vgp-bar small', el('i'));
        p.firstChild.style.width = `${Math.round((x.have / x.goal) * 100)}%`;
        words.append(p, el('small', '', `${number(x.have)} / ${number(x.goal)}`));
      }
      if (x.at) words.append(el('small', 'when', `${vgp.t(TEXT.earned)} ${new Date(x.at).toLocaleDateString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB')}`));
      return el('li', `vgp-ach tier-${x.tier || 'bronze'}${x.at ? ' done' : ''}`, [
        icon(STAR, 'star'),
        words,
        el('div', 'pts', [el('b', 'mb-num', `${x.points}`), el('span', '', vgp.t(TEXT.tier[x.tier] || TEXT.tier.bronze))]),
      ]);
    };

    vgp.sheet({
      title: vgp.t(TEXT.achievements),
      sub: `${a.count()} / ${a.total()} · ${a.points()} / ${a.maxPoints()} ${vgp.t(TEXT.points)}`,
      className: 'vgp-ach-sheet',
      body: [bar, el('ul', 'vgp-ach-list', all.map(item))],
    });
  }

  // ---------- the locker ----------

  function openLocker() {
    const locker = vgp.locker;
    const ui = vgp.ui();
    const body = el('div', 'vgp-locker-body');

    /** The bib number: a plain number field (1 to 99), taken when it is left or Enter is pressed. */
    function bibField(now) {
      const input = el('input', 'vgp-bib-input', [], {
        type: 'number',
        min: '1',
        max: '99',
        step: '1',
        inputmode: 'numeric',
        value: String(now.bib),
        'aria-label': vgp.t(TEXT.bib),
      });
      input.addEventListener('change', () => {
        locker.setBib(input.value);
        render(); // the suit pictures carry the number too
      });
      input.addEventListener('keydown', (ev) => ev.key === 'Enter' && input.blur());
      return el('label', 'vgp-bib', [el('span', '', vgp.t(TEXT.bib)), input, el('small', '', '1–99')]);
    }

    function render() {
      const now = locker.current();
      const pts = vgp.achievements.points();
      body.replaceChildren();
      body.append(el('p', 'vgp-points', [icon(STAR, 'star'), el('b', 'mb-num', String(pts)), el('span', '', vgp.t(TEXT.yourPoints).toLowerCase())]));
      body.append(bibField(now));

      for (const kind of locker.kinds) {
        const cards = locker.catalogue[kind].map((it) => {
          const open = locker.isUnlocked(it);
          const selected = now[kind] === it.id;
          const picture = vgp.kit?.preview ? vgp.kit.preview(kind, it.id) : el('span');
          picture.classList?.add('pic');
          const card = el(
            'button',
            `vgp-item kind-${kind}${selected ? ' sel' : ''}${open ? '' : ' locked'}`,
            [picture, el('b', '', vgp.t(it.name)), open ? null : el('span', 'req', [icon(LOCK, 'lock'), locker.requirement(it)])],
            { type: 'button', 'aria-pressed': String(selected), title: open ? vgp.t(it.note) : locker.requirement(it) },
          );
          if (!open) card.disabled = true;
          card.addEventListener('click', () => locker.pick(kind, it.id) && render());
          return card;
        });
        body.append(el('h3', '', vgp.t(TEXT[kind])), el('div', `vgp-items kind-${kind}`, cards));
      }
      body.append(el('p', 'vgp-hint', vgp.t(TEXT.lockerHint)));
    }

    const offAchievement = vgp.on('achievement', () => render()); // something new may have unlocked
    vgp.room?.enter(); // the jumper stands in the changing room while the locker is open
    ui?.classList.add('vgp-locker-open');
    render();
    const { el: modal } = vgp.sheet({
      title: vgp.t(TEXT.locker),
      className: 'vgp-locker',
      body: [body],
      backdrop: false, // the room behind is for turning the jumper round, not for closing
      onClose: () => {
        offAchievement();
        vgp.room?.leave();
        ui?.classList.remove('vgp-locker-open');
      },
    });

    // drag across the room to turn him
    let from = null;
    modal.addEventListener('pointerdown', (ev) => {
      if (ev.target !== modal) return;
      from = ev.clientX;
      modal.setPointerCapture?.(ev.pointerId);
      modal.classList.add('turning');
    });
    modal.addEventListener('pointermove', (ev) => {
      if (from == null) return;
      vgp.room?.turnBy(ev.clientX - from);
      from = ev.clientX;
    });
    const stop = () => {
      from = null;
      modal.classList.remove('turning');
    };
    modal.addEventListener('pointerup', stop);
    modal.addEventListener('pointercancel', stop);
    modal.append(el('div', 'vgp-turn-hint', vgp.t(TEXT.turn)));
  }

  // ---------- the front end: a shell with a rail, pages and a bottom bar ----------

  const ICON = {
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    games: '<path d="M12 3l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
    practice: '<path d="M12 3a9 9 0 1 0 9 9h-2.2A6.8 6.8 0 1 1 12 5.2zm0 4a5 5 0 1 0 5 5h-2.2A2.8 2.8 0 1 1 12 9.2zm8.6-4.4L13 10.2V12h1.8l7.6-7.6-1.4-.4z"/>',
    board: '<path d="M4 20V12h3.6v8zm6.2 0V4h3.6v16zm6.2 0V9H20v11z"/>',
    star: '<path d="M12 2.8l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 16.7 6.5 19.8l1.2-6.2L3.1 9.3l6.2-.8z"/>',
    locker: '<path d="M8.5 3L3 6.2l2 3.6L7 8.8V21h10V8.8l2 1 2-3.6L15.500 3a3.6 3.6 0 0 1-7 0z"/>',
    help: '<path d="M12 2.5a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zm1.100 15.200h-2.2v-2.2h2.2zm1.900-6.600c-.9.800-1.700 1.300-1.700 2.800h-2.200c0-2.300 1.100-3.200 2.100-4 .7-.600 1.100-1 1.100-1.700a2.300 2.300 0 0 0-4.600 0H7.500a4.500 4.500 0 0 1 9 0c0 1.400-.700 2.200-1.500 2.900z"/>',
    gear: '<path d="M19.4 13a7.600 7.600 0 0 0 0-2l2-1.600-2-3.400-2.400 1a7.400 7.400 0 0 0-1.700-1L15 3.500h-4L10.700 6a7.400 7.400 0 0 0-1.700 1l-2.400-1-2 3.400 2 1.600a7.600 7.600 0 0 0 0 2l-2 1.600 2 3.400 2.400-1c.5.400 1.100.700 1.700 1l.3 2.500h4l.3-2.500c.6-.300 1.200-.600 1.700-1l2.400 1 2-3.400zM13 15.300a3.300 3.300 0 1 1 0-6.600 3.300 3.300 0 0 1 0 6.600z"/>',
    back: '<path d="M14.500 5l-7 7 7 7 1.600-1.600L10.700 12l5.400-5.400z"/>',
  };
  const svg = (name, className = 'ic') => {
    const span = el('span', className);
    span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
    return span;
  };
  const medalDot = (m) => el('i', `vgp-medal m${m}`);
  const medalWord = [
    { en: 'Gold', nb: 'Gull' },
    { en: 'Silver', nb: 'Sølv' },
    { en: 'Bronze', nb: 'Bronse' },
  ];
  const SPORT = { jump: { en: 'Ski jumping', nb: 'Skihopp' }, alpine: { en: 'Alpine skiing', nb: 'Alpint' }, skate: { en: 'Speed skating', nb: 'Skøyter' }, bob: { en: 'Bobsleigh', nb: 'Bob' }, drive: { en: 'The opening', nb: 'Åpningen' } };
  /** the drive's best time on this difficulty (drive.js keeps it), as text, or '' */
  const driveBest = () => {
    const b = vgp.store.get('drive.v1', {}).best?.[window.__game?.settings?.difficulty || 'normal'];
    return b && vgp.drive ? vgp.drive.fmt(b) : '';
  };
  const ROMAN = { 1924: 'I', 1952: 'VI', 1994: 'XVII' };

  let showPage = () => {};
  let practiceOpen = null; // the open column of the practice page, kept for the session
  vgp.menu = { practice: () => showPage('practice'), games: () => showPage('games') };

  vgp.ready((game) => {
    let tries = 0;
    const wait = setInterval(() => {
      const buttons = document.querySelector('.menu-buttons');
      if (!buttons || !vgp.olympics) {
        if (++tries > 100) clearInterval(wait);
        return;
      }
      clearInterval(wait);
      const O = vgp.olympics;
      const title = buttons.closest('.mb-title');
      const tx = (k, ...args) => {
        const v = vgp.t(TEXT[k]);
        return typeof v === 'function' ? v(...args) : v;
      };
      // the game's own buttons stay in the page, out of sight: we press them
      const own = (key) => title.querySelector(`.menu-buttons [data-k="${key}"]`)?.closest('button');

      let page = 'home';
      const stage = el('div', 'vgp-stage');
      const rail = el('nav', 'vgp-rail');
      const lockup = el('header', 'vgp-lockup');
      const profile = el('div', 'vgp-profile');
      const bar = el('footer', 'vgp-bar-bottom');
      const home = el('div', 'vgp-home', [el('div', 'vgp-stripes', '', { 'aria-hidden': 'true' }), lockup, profile, rail, stage, bar]);
      title.append(home);
      title.classList.add('vgp-home-on');

      const freeRun = (g, ev) => {
        const look = vgp.locker?.current?.() || {};
        vgp.alpine
          .run({ test: true, venue: ev.venue, disc: ev.disc, run: 1, kit: ev.kit, era: g.era, bib: look.bib || 7, nation: O.status().lastNation || 'NOR', difficulty: game?.settings?.difficulty })
          .catch((err) => console.error('[vgp] practice run failed', err));
      };
      const button = (label, fn, className = 'sec', icon) => {
        const b = el('button', `mb-btn ${className}`, [icon ? svg(icon) : null, el('span', '', label)], { type: 'button' });
        b.addEventListener('click', fn);
        return b;
      };
      const pips = (s) => el('span', 'vgp-pips', s.runMedals.map((m, i) => el('i', m == null ? (s.run && i === s.at ? 'now' : '') : m >= 0 ? `done m${m}` : 'done')));
      const head = (icon, name, sub) => {
        const back = el('button', 'vgp-back', [svg('back'), el('span', '', tx('keyBack'))], { type: 'button' });
        back.addEventListener('click', () => showPage('home'));
        return el('div', 'vgp-page-head', [back, el('h2', '', [svg(icon), el('span', '', name)]), el('p', '', sub)]);
      };
      // before a nation is picked for the Games the front end is neutral: a plain plate, no flag, no name
      const flagOf = (s, w) => (s.nation ? vgp.nations.flag(s.nation, s.era, w) : el('i', 'vgp-noflag', '', { 'aria-hidden': 'true' }));
      const nameOf = (s) => (s.nation ? vgp.nations.name(s.nation, s.era) : tx('noNation'));
      const stat = (label, value, className = '') => el('div', `vgp-stat ${className}`, [el('small', '', label), el('b', '', value)]);

      // ----- the pages -----
      function homePage(s) {
        const next = el('button', 'vgp-card vgp-card-next', [
          el('small', 'kicker', tx(s.run ? 'nextEvent' : 'theGames')),
          el('b', 'big', s.run ? s.next : tx('beginSub')),
          s.run ? el('span', 'line', [flagOf(s, 48), el('span', '', `${nameOf(s)} · ${tx('eventOf', s.at + 1, s.total)}`)]) : el('span', 'line', tx('tag', s.total)),
          pips(s),
        ], { type: 'button' });
        next.addEventListener('click', () => showPage('games'));
        const medals = el('div', 'vgp-card vgp-card-medals', [
          el('small', 'kicker', tx('yourMedals')),
          el('div', 'row', [0, 1, 2].map((k) => el('div', `m m${k}`, [medalDot(k), el('b', '', String(s.count[k])), el('small', '', vgp.t(medalWord[k]))]))),
          el('span', 'line', `${tx('events')} ${s.played}/${s.total}`),
        ]);
        const info = el('div', 'vgp-card vgp-card-info', [
          el('div', '', [el('small', 'kicker', tx('sports')), el('b', '', tx('sportsList'))]),
          el('div', '', [el('small', 'kicker', tx('editions')), el('b', '', 'Chamonix 1924, Oslo 1952, Lillehammer 1994')]),
        ]);
        return [el('div', 'vgp-home-cards', [next, medals, info])];
      }

      function gamesPage(s) {
        const venueOf = (g, ev) => (ev.where ? vgp.t(ev.where) : ev.sport === 'skate' ? 'Bislett stadion' : ev.sport === 'bob' ? 'Piste des Pèlerins' : ev.sport === 'alpine' ? vgp.t(globalThis.AlpineCourse?.VENUES?.[ev.venue]?.name || '') : vgp.t(g.hill));
        const formatOf = (ev) => (ev.format ? vgp.t(ev.format) : ev.kind === 'team' ? tx('fmtTeam') : ev.kind === 'alp' || ev.kind === 'bob' ? tx('fmtRuns', ev.runs) : ev.kind === 'skate' ? tx('fmtSkate') : tx('fmtInd'));
        const cards = O.games.map((g) => {
          // the programme: the events in the order they are held, under their sport
          const groups = [];
          for (const ev of g.events) {
            const last = groups[groups.length - 1];
            if (last && last.sport === ev.sport) last.events.push(ev);
            else groups.push({ sport: ev.sport, events: [ev] });
          }
          const list = el('div', 'vgp-prog');
          for (const grp of groups) {
            const venues = [...new Set(grp.events.map((ev) => venueOf(g, ev)))];
            const shared = venues.length === 1;
            list.append(el('h3', '', [el('b', '', vgp.t(SPORT[grp.sport])), shared ? el('span', '', venues[0]) : null]));
            const rows = grp.events.map((ev) => {
              const i = s.order.indexOf(ev.id);
              const best = s.medals[ev.id];
              const m = s.run ? s.runMedals[i] : best ? best.medal : null;
              const now = s.run && i === s.at;
              const res = s.run ? s.results[ev.id] : null;
              const state = m != null ? 'done' : now ? 'now' : s.run ? 'locked' : '';
              let got;
              if (m != null) {
                const score = res ? (res.time != null ? vgp.alpine?.fmt(res.time, g.era < 1960) : res.points != null ? `${res.points.toFixed(g.era === 1924 ? 3 : 1)} p` : '') : '';
                const where = res?.place ? tx('placeN', res.place) : m >= 0 ? vgp.t(medalWord[m]) : s.run ? tx('noFinish') : '';
                got = el('span', `got${m >= 0 ? ` m${m}` : ' none'}`, [m >= 0 ? medalDot(m) : null, el('b', '', where), score ? el('small', 'mb-num', score) : null]);
              } else got = el('span', `got none${now ? ' next' : ''}`, now ? tx('upNext') : '');
              return el('li', state, [
                el('i', 'no mb-num', String(i + 1)),
                el('span', 'nm', [el('b', '', vgp.t(ev.name)), el('small', '', shared ? formatOf(ev) : `${venueOf(g, ev)} · ${formatOf(ev)}`)]),
                got,
              ]);
            });
            list.append(el('ol', '', rows));
          }
          const idx = g.events.map((ev) => s.order.indexOf(ev.id));
          const done = s.run ? idx.filter((i) => s.runMedals[i] != null).length : 0;
          const won = s.run ? idx.filter((i) => s.runMedals[i] != null && s.runMedals[i] >= 0).length : g.events.filter((ev) => s.medals[ev.id]).length;
          const bar = el('i', 'fill');
          bar.style.width = `${Math.round((done / g.events.length) * 100)}%`;
          return el('section', `vgp-edition era${g.era}`, [
            el('div', 'art', [
              el('i', 'year', String(g.era)),
              el('div', 'ttl', [el('b', '', `${g.city} ${g.era}`), el('small', '', tx('editionOf', ROMAN[g.era] || ''))]),
              el('div', 'vgp-prog-head', [el('b', '', tx('nMedals', won)), el('span', '', s.run ? tx('doneOf', done, g.events.length) : tx('nEvents', g.events.length)), el('span', 'track', bar)]),
            ]),
            list,
          ]);
        });
        const go = button(tx(s.run ? 'goOn' : 'begin'), () => O.play(), 'vgp-cta', 'play');
        go.append(el('kbd', 'kb-only', 'SPACE'));
        const again = s.run ? button(tx('startOver'), () => O.restart(), 'ghost small') : null;
        const pct = Math.round((s.run ? s.at / s.total : 0) * 100);
        const strip = el('div', 'vgp-progress', [
          el('div', 'who', [flagOf(s, 96), el('div', '', [el('small', '', tx(s.run ? 'yourGames' : 'theGames')), el('b', '', nameOf(s))])]),
          el('div', 'mid', [el('small', '', s.run ? `${tx('eventOf', Math.min(s.at + 1, s.total), s.total)} · ${pct} %` : tx('beginSub')), pips(s), el('span', 'next', s.run ? `${tx('nextEvent')}: ${s.next}` : tx('tag', s.total))]),
          el('div', 'go', [go]),
        ]);
        const top = head('games', tx('gamesTitle'), tx('gamesSub'));
        if (again) top.append(el('span', 'vgp-head-act', again));
        return [top, el('div', `vgp-editions${cards.length === 3 ? ' three' : ''}`, cards), strip];
      }

      // Practice: an accordion of four columns (the flying hill, then the three Games). One is open and takes the
      // width; the others fold into slim spines. Opening one only moves classes on the columns already in the page,
      // so the width transition runs (paint() would replace them and the change would jump).
      let practiceCols = [];
      const openPractice = (key, focus = false) => {
        if (!practiceCols.length) return;
        practiceOpen = key;
        for (const c of practiceCols) {
          const on = c.key === key;
          c.el.classList.toggle('open', on);
          c.spine.setAttribute('aria-expanded', String(on));
          c.spine.inert = on;
          c.pane.inert = !on;
        }
        if (focus) practiceCols.find((c) => c.key === key)?.fold.focus({ preventScroll: true });
      };
      const stepPractice = (dir, focus) => {
        const i = practiceCols.findIndex((c) => c.key === practiceOpen);
        const n = practiceCols.length;
        if (n) openPractice(practiceCols[(((i < 0 ? 0 : i) + dir) % n + n) % n].key, focus);
      };

      function practicePage(s) {
        const bests = vgp.store.get('alpine.v1', { best: {} }).best || {};
        let hill = [];
        try {
          hill = JSON.parse(localStorage.getItem('monsterbakken.scores.v1') || '{}').top || [];
        } catch {}
        const longest = hill.reduce((a, r) => Math.max(a, (r && r.distance) || 0), 0);
        const m1 = (v) => v.toLocaleString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        const row = (i, name, sub, got, acts) =>
          el('li', '', [el('span', 'nm', [el('small', '', sub), name]), el('span', 'got', got), el('span', 'acts', acts)], { style: `--i:${i}` });

        const cols = [
          {
            key: 'flying',
            era: 'flying',
            year: 'K200',
            city: 'Vikersund',
            title: 'Vikersund',
            sub: tx('flying'),
            count: 'K-200',
            dots: [],
            body: [
              el('p', 'blurb', tx('flyingText')),
              el('ol', 'vgp-events with-acts', [
                row(0, tx('flying'), 'Vikersund', longest ? `${m1(longest)} m` : '', [
                  button(tx('freeJump'), () => own('start')?.click(), 'ghost small', 'play'),
                  button(tx('competition'), () => own('comp.start')?.click(), 'small'),
                ]),
              ]),
            ],
          },
          ...O.games.map((g) => ({
            key: String(g.era),
            era: `era${g.era}`,
            year: String(g.era),
            city: g.city,
            title: `${g.city} ${g.era}`,
            sub: tx('singleHint'),
            count: tx('nEvents', g.events.length),
            dots: g.events.filter((ev) => ev.medal !== false).map((ev) => s.medals[ev.id]?.medal ?? null), // the drive gives no medal
            body: [
              el(
                'ol',
                'vgp-events with-acts',
                g.events.map((ev, i) => {
                  const m = s.medals[ev.id];
                  const alpine = ev.sport === 'alpine';
                  const best = alpine ? bests[`${ev.venue}/${ev.disc}/1/${ev.kit}`] : null;
                  return row(
                    i,
                    vgp.t(ev.name),
                    vgp.t(SPORT[ev.sport]),
                    m ? [medalDot(m.medal), vgp.t(medalWord[m.medal])] : ev.sport === 'bob' && vgp.bob?.store().best ? vgp.bob.fmt(vgp.bob.store().best) : best && vgp.alpine ? vgp.alpine.fmt(best.time, g.era < 1960) : ev.sport === 'drive' ? driveBest() : '',
                    [
                      alpine && vgp.alpine ? button(tx('freeRun'), () => freeRun(g, ev), 'ghost small') : null,
                      ev.sport === 'bob' && vgp.bob ? button(tx('freeRun'), () => vgp.bob.practice().catch((err) => console.error('[vgp] practice bob failed', err)), 'ghost small') : null,
                      ev.sport === 'drive' && vgp.drive ? button(tx('freeRun'), () => vgp.drive.run({ test: true, difficulty: game?.settings?.difficulty }).catch((err) => console.error('[vgp] practice drive failed', err)), 'ghost small') : null,
                      button(tx('compete'), () => O.single(g, ev), 'small'),
                    ],
                  );
                }),
              ),
            ],
          })),
        ];

        if (!cols.some((c) => c.key === practiceOpen)) practiceOpen = s.run && cols.some((c) => c.key === String(s.era)) ? String(s.era) : '1952';
        practiceCols = cols.map((c, n) => {
          const won = c.dots.filter((m) => m != null).length;
          const spine = el(
            'button',
            'spine',
            [
              el('b', 'yr', c.year),
              el('span', 'city', c.city),
              el('span', 'dots', c.dots.map((m, k) => el('i', m == null ? '' : `m${m}`, '', { style: `--k:${k}` }))),
              el('small', 'cnt', c.count),
            ],
            { type: 'button', 'aria-label': `${c.title} · ${c.dots.length ? tx('nMedals', won) : c.sub}` },
          );
          spine.addEventListener('click', () => openPractice(c.key, true));
          const fold = el('button', 'fold', svg('back'), { type: 'button', 'aria-label': cols[(n + 1) % cols.length].title, title: cols[(n + 1) % cols.length].title });
          fold.addEventListener('click', () => stepPractice(1, true));
          const pane = el('div', `pane vgp-edition ${c.era === 'flying' ? 'flying' : c.era}`, [
            el('div', 'art', [el('i', 'year', c.year), el('div', 'ttl', [el('b', '', c.title), el('small', '', c.sub)]), fold]),
            ...c.body,
          ]);
          const col = el('section', `vgp-col ${c.era}`, [spine, pane], { style: `--n:${n}` });
          return { key: c.key, el: col, spine, pane, fold };
        });
        openPractice(practiceOpen);
        return [head('practice', tx('practiceTitle'), tx('practiceSub')), el('div', 'vgp-acc', practiceCols.map((c) => c.el))];
      }

      function boardPage(s) {
        let top = [];
        try {
          top = JSON.parse(localStorage.getItem('monsterbakken.scores.v1') || '{}').top || [];
        } catch {}
        top = top.filter((r) => r && Number.isFinite(r.total)).slice(0, 10);
        const m1 = (v) => v.toLocaleString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        const day = (d) => {
          const t = new Date(d);
          return Number.isNaN(+t) ? '' : t.toLocaleDateString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
        };
        const who = () => nameOf(s);
        const step = (k) => {
          const r = top[k];
          return el('div', `vgp-step p${k + 1}${r ? '' : ' empty'}`, [
            el('i', 'pos', String(k + 1)),
            r ? flagOf(s, 96) : null,
            el('b', 'pts', r ? m1(r.total) : '–'),
            el('small', '', r ? `${m1(r.distance)} m · ${day(r.date)}` : tx('points')),
          ]);
        };
        const rows = top.slice(3).map((r, i) =>
          el('li', '', [el('span', 'pos', String(i + 4)), el('span', '', `${m1(r.distance)} m`), el('b', '', m1(r.total)), el('span', 'dt', day(r.date))]),
        );
        const jump = button(tx('jumpNow'), () => own('start')?.click(), 'small', 'play');
        const main = el('section', 'vgp-board-main', [
          el('div', 'vgp-board-cap', [el('b', '', tx('flying')), jump]),
          el('div', 'vgp-podium', [step(1), step(0), step(2)]),
          top.length
            ? el('ol', 'vgp-board-rows', [el('li', 'hd', [el('span', '', tx('rank')), el('span', '', tx('distance')), el('span', '', tx('points')), el('span', 'dt', tx('date'))]), ...rows])
            : el('p', 'vgp-board-none', tx('noJumps')),
        ]);
        const bests = vgp.store.get('alpine.v1', { best: {} }).best || {};
        const longest = top.reduce((a, r) => Math.max(a, r.distance || 0), 0);
        const times = [];
        const medals = [];
        for (const g of O.games)
          for (const ev of g.events) {
            const label = el('span', 'nm', [el('small', '', String(g.era)), vgp.t(ev.name)]);
            const best = ev.sport === 'alpine' ? bests[`${ev.venue}/${ev.disc}/1/${ev.kit}`] : null;
            if (ev.sport === 'drive') {
              times.push(el('li', driveBest() ? '' : 'none', [label, el('b', '', driveBest() || '–')]));
              continue;
            }
            if (ev.sport === 'alpine') times.push(el('li', best ? '' : 'none', [label, el('b', '', best && vgp.alpine ? vgp.alpine.fmt(best.time, g.era < 1960) : '–')]));
            const m = s.medals[ev.id];
            medals.push(el('li', m ? '' : 'none', [label.cloneNode(true), m ? el('span', 'got', [medalDot(m.medal), vgp.t(medalWord[m.medal])]) : el('b', '', '–')]));
          }
        const side = el('aside', 'vgp-board-side', [
          el('div', 'cap', [flagOf(s, 96), el('div', '', [el('small', 'kicker', tx('records')), el('b', '', who())])]),
          el('div', 'two', [stat(tx('longest'), longest ? `${m1(longest)} m` : '–'), stat(tx('bestPoints'), top[0] ? m1(top[0].total) : '–', 'wide')]),
          el('div', 'lists', [el('small', 'kicker', tx('olympicMedals')), el('ol', 'vgp-recs', medals), el('small', 'kicker', tx('bestTimes')), el('ol', 'vgp-recs', times)]),
        ]);
        return [head('board', tx('leaderboard'), tx('boardSub')), el('div', 'vgp-board', [main, side])];
      }

      // ----- the rail -----
      const items = [
        { id: 'play', icon: 'play', label: () => tx(O.status().run ? 'goOn' : 'begin'), fn: () => O.play(), primary: true },
        { id: 'games', icon: 'games', label: () => tx('gamesTitle'), page: 'games' },
        { id: 'practice', icon: 'practice', label: () => tx('practiceTitle'), page: 'practice' },
        { id: 'scores', icon: 'board', label: () => tx('leaderboard'), page: 'scores' },
        { id: 'ach', icon: 'star', label: () => tx('achievements'), fn: () => vgp.achievements && openAchievements(), count: true },
        { id: 'locker', icon: 'locker', label: () => tx('locker'), fn: () => vgp.locker && openLocker() },
        { id: 'howto', icon: 'help', label: () => tx('howto'), fn: () => own('howto')?.click() },
        { id: 'settings', icon: 'gear', label: () => tx('settings'), fn: () => own('settings')?.click() },
      ];
      for (const it of items) {
        it.text = el('span', 'lbl');
        it.badge = it.count ? el('b', 'vgp-count') : null;
        it.el = el('button', `vgp-nav${it.primary ? ' primary' : ''}`, [svg(it.icon), it.text, it.badge, it.primary ? el('kbd', 'kb-only', 'SPACE') : null], { type: 'button' });
        it.el.addEventListener('click', () => (it.page ? showPage(page === it.page ? 'home' : it.page) : it.fn()));
        rail.append(it.el);
      }

      function paint() {
        const s = { ...O.status(), order: O.games.flatMap((g) => g.events.map((ev) => ev.id)) };
        const a = vgp.achievements;
        lockup.replaceChildren(
          el('div', 'mark', '', { 'aria-hidden': 'true' }),
          el('div', 'words', [el('small', 'kicker', 'Vikersund GP'), el('h1', '', tx('lead')), el('p', '', tx('season'))]),
        );
        const pts = a ? a.points() : 0;
        const max = a ? Math.max(1, a.maxPoints()) : 1;
        const meter = el('i', 'meter', el('i'));
        meter.firstChild.style.width = `${Math.round((pts / max) * 100)}%`;
        profile.replaceChildren(
          flagOf(s, 96),
          el('div', 'who', [el('b', '', nameOf(s)), el('span', '', [el('small', '', tx('points')), meter, el('small', 'n', `${pts} / ${max}`)])]),
          el('div', 'tally', [0, 1, 2].map((k) => el('span', '', [medalDot(k), String(s.count[k])]))),
        );
        for (const it of items) {
          it.text.textContent = it.label();
          it.el.classList.toggle('on', !!it.page && it.page === page);
          if (it.badge) it.badge.textContent = a && a.total() ? `${a.count()}/${a.total()}` : '';
        }
        home.dataset.page = page;
        if (page !== 'practice') practiceCols = [];
        stage.replaceChildren(...(page === 'games' ? gamesPage(s) : page === 'practice' ? practicePage(s) : page === 'scores' ? boardPage(s) : homePage(s)));
        const key = (k, text) => el('span', 'key', [el('kbd', '', k), text]);
        bar.replaceChildren(
          el('span', 'ver', 'Vikersund GP'),
          el('span', 'keys kb-only', [key('SPACE', tx(s.run ? 'keyGoOn' : 'keyStart')), page === 'home' ? null : key('Esc', tx('keyBack')), key('M', tx('keySound'))]),
        );
      }
      showPage = (name) => {
        page = name;
        paint();
        stage.classList.remove('in');
        void stage.offsetWidth;
        stage.classList.add('in');
      };
      for (const name of ['achievement', 'lang', 'olympics', 'locker']) vgp.on(name, paint);
      vgp.on('phase', (p) => p.phase === 'menu' && paint());
      paint();
      stage.classList.add('in');

      // Space and Enter start the Games from the front end (the game's own Space would start a jump on the flying hill)
      const atMenu = () => {
        const ui = vgp.ui();
        return ui?.dataset.phase === 'menu' && !O.state && !vgp.alpine?.active && !vgp.drive?.active && !ui.querySelector('.mb-modal') && home.offsetParent !== null;
      };
      vgp.onKey((ev) => {
        if (!atMenu()) return false;
        if (ev.code === 'Escape' && page !== 'home') {
          if (ev.type === 'keydown') showPage('home');
          return true;
        }
        if (page === 'practice' && (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight')) {
          if (ev.type === 'keydown') stepPractice(ev.code === 'ArrowLeft' ? -1 : 1, true);
          return true;
        }
        if (ev.code !== 'Space' && ev.code !== 'Enter' && ev.code !== 'NumpadEnter') return false;
        const onButton = ev.target instanceof HTMLElement && ev.target.closest('button');
        if (!onButton && ev.type === 'keydown' && !ev.repeat) O.play();
        return true;
      });
    }, 100);
  });
})();
