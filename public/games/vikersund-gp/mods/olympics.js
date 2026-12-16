// The Olympic mode: Chamonix 1924, Oslo 1952 and Lillehammer 1994.
//
// A button in the main menu opens the Games. The player picks a nation and skis and jumps the Games as one run: the
// events one after the other, each a whole competition against a field of invented athletes from twenty nations.
// The run is kept between visits (an event that was under way starts again). Any event can also be jumped alone;
// the cinematics (the opening shots, the medal ceremony, the closing ceremonies) belong to the run only.
//
//   Chamonix 1924, Le Mont        ski jumping K-71.5: the real field of 27, two jumps each, marks out of 20, the
//                                 upright flight with circling arms (olympic-1924.js, olympic-windmill.js)
//   Oslo 1952, Holmenkollen       individual K-72: qualification, then two rounds
//   Oslo 1952, Norefjell and      giant slalom in one run, slalom in two (alpine-event.js, alpine.js), timed in tenths
//   Rødkleiva
//   Lillehammer 1994, Lysgårds-   normal hill K-90 and large hill K-120: qualification, then two rounds
//   bakken                        large hill team K-120: four jumpers a nation, two rounds, eight jumps
//   Lillehammer 1994, Hafjell     giant slalom and slalom: two runs each (alpine-event.js, alpine.js)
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
    // the first Winter Games, first in the run (vikersund-gp/CHAMONIX.md): one event, run by olympic-1924.js
    {
      id: 'cham24',
      era: 1924,
      city: 'Chamonix',
      hill: { en: 'Le Tremplin Olympique du Mont', nb: 'Le Tremplin Olympique du Mont' },
      events: [
        // the four-man bobsleigh on 2 and 3 February, before the jump (bob-event.js, vikersund-gp/BOBSLEIGH.md 8.3)
        { id: 'cham24-bob4', kind: 'bob', sport: 'bob', track: 'pelerins24', kit: 'bob1924', runs: 4, name: { en: 'Four-man bobsleigh', nb: 'Firerbob' } },
        { id: 'cham24-k71', kind: 'ind', sport: 'jump', hill: 'mont', K: 71.5, rules: 1924, name: { en: 'Ski jumping · K-71.5', nb: 'Skihopp · K-71,5' } },
      ],
    },
    {
      id: 'oslo52',
      era: 1952,
      city: 'Oslo',
      hill: { en: 'Holmenkollen', nb: 'Holmenkollbakken' },
      events: [
        // the opening (drive-event.js, vikersund-gp/DRIVE.md 8.1): Princess Ragnhild driven to Bislett. No medal; a run
        // that already has an Oslo result does not go back for it
        { id: 'oslo52-drive', kind: 'drive', sport: 'drive', medal: false, name: { en: 'The drive to Bislett', nb: 'Kjøreturen til Bislett' }, where: { en: 'The Palace to Bislett', nb: 'Slottet til Bislett' }, format: { en: 'The opening · no medal', nb: 'Åpningen · ingen medalje' }, onTime: { en: 'On time', nb: 'I tide' }, late: { en: 'Too late', nb: 'For sent' } },
        { id: 'oslo52-k72', kind: 'ind', sport: 'jump', hill: 'k72', K: 72, ppm: 2, name: { en: 'Individual · K-72', nb: 'Individuelt · K-72' } },
        // the alpine events of 1952 (alpine-event.js), in the order they were raced: giant slalom at Norefjell in one run,
        // the downhill there (vikersund-gp/DOWNHILL.md), slalom at Rødkleiva. A run saved before the downhill was added
        // goes back for it: the next event of a run is the first in ORDER without a medal
        { id: 'oslo52-gs', kind: 'alp', sport: 'alpine', disc: 'gs', venue: 'norefjell', kit: 'gs1952', runs: 1, name: { en: 'Giant slalom', nb: 'Storslalåm' } },
        { id: 'oslo52-dh', kind: 'alp', sport: 'alpine', disc: 'dh', venue: 'norefjell', kit: 'dh1952', runs: 1, name: { en: 'Downhill', nb: 'Utfor' } },
        { id: 'oslo52-sl', kind: 'alp', sport: 'alpine', disc: 'sl', venue: 'rodkleiva', kit: 'sl1952', runs: 2, name: { en: 'Slalom', nb: 'Slalåm' } },
        // the men's speed skating at Bislett (skate-event.js, vikersund-gp/SKATING.md), in the order of the race days
        { id: 'oslo52-500', kind: 'skate', sport: 'skate', D: 500, name: { en: 'Speed skating · 500 m', nb: 'Skøyter · 500 m' } },
        { id: 'oslo52-5000', kind: 'skate', sport: 'skate', D: 5000, name: { en: 'Speed skating · 5000 m', nb: 'Skøyter · 5000 m' } },
        { id: 'oslo52-1500', kind: 'skate', sport: 'skate', D: 1500, name: { en: 'Speed skating · 1500 m', nb: 'Skøyter · 1500 m' } },
        { id: 'oslo52-10000', kind: 'skate', sport: 'skate', D: 10000, name: { en: 'Speed skating · 10,000 m', nb: 'Skøyter · 10 000 m' } },
      ],
    },
    {
      id: 'lh94',
      era: 1994,
      city: 'Lillehammer',
      hill: { en: 'Lysgårdsbakken', nb: 'Lysgårdsbakken' },
      events: [
        { id: 'lh94-k90', kind: 'ind', sport: 'jump', hill: 'k90', K: 90, ppm: 2, name: { en: 'Normal hill individual · K-90', nb: 'Normalbakke individuelt · K-90' } },
        { id: 'lh94-k120', kind: 'ind', sport: 'jump', hill: 'k120', K: 120, ppm: 1.8, name: { en: 'Large hill individual · K-120', nb: 'Stor bakke individuelt · K-120' } },
        { id: 'lh94-team', kind: 'team', sport: 'jump', hill: 'k120', K: 120, ppm: 1.8, name: { en: 'Large hill team · K-120', nb: 'Stor bakke lag · K-120' } },
        // the alpine events (alpine-event.js), after the jumping
        { id: 'lh94-gs', kind: 'alp', sport: 'alpine', disc: 'gs', venue: 'hafjell', kit: 'gs1994', runs: 2, name: { en: 'Giant slalom', nb: 'Storslalåm' } },
        { id: 'lh94-sl', kind: 'alp', sport: 'alpine', disc: 'sl', venue: 'hafjell', kit: 'sl1994', runs: 2, name: { en: 'Slalom', nb: 'Slalåm' } },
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
  const byId = (id) => GAMES.find((g) => g.id === id);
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
    youAre: { en: 'You compete for', nb: 'Du stiller for' },
    strength: { en: 'Team strength', nb: 'Lagstyrke' },
    pickFirst: { en: 'Pick a nation from the list to start.', nb: 'Velg en nasjon fra lista for å starte.' },
    start: { en: 'Start', nb: 'Start' },
    toGate: { en: 'To the gate', nb: 'Til bommen' },
    quit: { en: 'Leave the event', nb: 'Avbryt øvelsen' },
    quitAsk: { en: 'Leave the event? What you have jumped is lost.', nb: 'Avbryte øvelsen? Det du har hoppet, går tapt.' },
    quitYes: { en: 'Yes, leave', nb: 'Ja, avbryt' },
    quitNo: { en: 'Keep jumping', nb: 'Fortsett å hoppe' },
    quitNoBob: { en: 'Keep going', nb: 'Fortsett' },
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
    unplaced: { en: 'You are not placed.', nb: 'Du ble ikke plassert.' },
    won: { en: (m) => `${m} medal!`, nb: (m) => `${m}medalje!` },
    nextRound: { en: 'Next round', nb: 'Neste omgang' },
    // the live board after the player's attempt: the rest of the field, one at a time
    ff: { en: 'Fast forward', nb: 'Spol frem' },
    liveLeft: { en: (n) => (n === 1 ? '1 to go' : `${n} to go`), nb: (n) => `${n} igjen` },
    chairLead: { en: 'You lead', nb: 'Du leder' },
    chairMedal: { en: 'On the podium, for now', nb: 'På pallen, foreløpig' },
    chairIn: { en: 'Above the line, for now', nb: 'Over streken, foreløpig' },
    chairPlace: { en: (p) => `Place ${p}`, nb: (p) => `${p}. plass` },
    chairBelow: { en: 'Below the line', nb: 'Under streken' },
    chairOff: { en: 'Off the podium', nb: 'Utenfor pallen' },
    liveNew: { en: 'New', nb: 'Ny' },
    livePlace: { en: 'place', nb: 'plass' },
    liveAll: { en: 'all done', nb: 'alle ferdige' },
    liveNow: { en: 'Just jumped', nb: 'Hoppet nå' },
    liveOf: { en: (a, b) => `${a} of ${b}`, nb: (a, b) => `${a} av ${b}` },
    liveWait: { en: (n) => `${n} still to come`, nb: (n) => `${n} gjenstår` },
    liveFull: { en: 'Full list', nb: 'Hele lista' },
    liveShort: { en: 'Short list', nb: 'Kort liste' },
    ruleMedals: { en: 'The top three take the medals', nb: 'De tre beste får medalje' },
    chairSafeMedal: { en: 'The medal is safe', nb: 'Medaljen er sikret' },
    chairSafeGold: { en: 'The gold is yours', nb: 'Gullet er ditt' },
    chairSafeCut: { en: 'Safely through', nb: 'Sikret videre' },
    liveAhead: { en: 'ahead of you', nb: 'foran deg' },
    liveBehind: { en: 'behind you', nb: 'bak deg' },
    teamLeft: { en: (n) => `${n} nations to jump in this group`, nb: (n) => `${n} nasjoner igjen i denne puljen` },
    teamPlace: { en: (p) => `Your team is in place ${p}`, nb: (p) => `Laget ditt ligger på ${p}. plass` },
    target: { en: 'To lead', nb: 'Til ledelse' },
    targetBy: { en: (p) => `You lead by ${p} points`, nb: (p) => `Du leder med ${p} poeng` },
    targetShort: { en: (p) => `${p} points behind the lead`, nb: (p) => `${p} poeng bak ledelsen` },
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
    // ... and after a run on skis
    kingGoldAlpine: {
      1952: {
        en: ['Congratulations on the gold medal.', 'That was a splendid run. Few have seen its like.'],
        nb: ['Gratulerer med gullmedaljen.', 'Det var et prektig løp. Sjelden har noen sett maken.'],
      },
      1994: {
        en: ['Congratulations on your Olympic gold.', 'That was a run we will remember for a long time.'],
        nb: ['Gratulerer med olympisk gull.', 'Det var et løp vi kommer til å huske lenge.'],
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
    runText: { en: (n) => `All ${n} events in a row, for one nation.`, nb: (n) => `Alle ${n} øvelsene etter hverandre, for én nasjon.` },
    runStart: { en: 'Start the Games', nb: 'Start lekene' },
    runGo: { en: 'Continue', nb: 'Fortsett' },
    runAgain: { en: 'Start over', nb: 'Start på nytt' },
    runNext: { en: (x) => `Next: ${x}`, nb: (x) => `Neste: ${x}` },
    runOn: { en: 'The Games go on', nb: 'Lekene fortsetter' },
    runPause: { en: 'Take a break', nb: 'Ta en pause' },
    runOver: { en: 'The Games are over', nb: 'Lekene er over' },
    // between two events of a run
    btwDone: { en: 'Just finished', nb: 'Nettopp ferdig' },
    btwTable: { en: 'Medal table', nb: 'Medaljeoversikt' },
    btwNext: { en: 'Next event', nb: 'Neste øvelse' },
    btwNo: { en: (i, n) => `Event ${i} of ${n}`, nb: (i, n) => `Øvelse ${i} av ${n}` },
    btwEmpty: { en: 'No medals handed out yet', nb: 'Ingen medaljer delt ut ennå' },
    btwNewGames: { en: (y) => `${y} years later`, nb: (y) => `${y} år senere` },
    btwYours: { en: 'Your Games', nb: 'Dine leker' },
    btwAllDone: { en: (n) => `All ${n} events done`, nb: (n) => `Alle ${n} øvelser ferdig` },
    btwNoResult: { en: 'No result', nb: 'Uten resultat' },
    fmtInd: { en: 'Qualification + 2 rounds', nb: 'Kvalifisering + 2 omganger' },
    fmtTeam: { en: '4 jumpers · 2 rounds', nb: '4 hoppere · 2 omganger' },
    fmt1924: { en: '28 starters · 2 jumps each', nb: '28 startende · 2 hopp hver' },
    fmtSkate: { en: 'Pairs · one race', nb: 'Par · ett løp' },
    fmtRuns: { en: (n) => (n === 1 ? 'One run' : `${n} runs`), nb: (n) => (n === 1 ? 'Én omgang' : `${n} omganger`) },
    singles: { en: 'Single events', nb: 'Enkeltøvelser' },
    noMedalShort: { en: 'no medal', nb: 'ingen medalje' },
    // the closing ceremony for a jumper with every gold
    grand: {
      en: (n, k) => [`${n} enters the stadium. Its flag bearer has won every gold there was to win.`, `Chamonix 1924, Oslo 1952 and Lillehammer 1994: ${k} events, ${k} golds.`],
      nb: (n, k) => [`${n} kommer inn på stadion. Flaggbæreren har vunnet alle gullene som var å vinne.`, `Chamonix 1924, Oslo 1952 og Lillehammer 1994: ${k} øvelser, ${k} gull.`],
    },
    grandOut: { en: 'The Olympic flame is put out. Thank you for the Games.', nb: 'Den olympiske ilden slukkes. Takk for lekene.' },
    closing: {
      en: (city, era) => `The Games of ${city} ${era} are over. Thank you for the Games.`,
      nb: (city, era) => `Lekene i ${city} ${era} er over. Takk for lekene.`,
    },
  };
  const WORDS = { en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], nb: ['null', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'] };
  /** a small count in words: 'six', 'seks' */
  const words = (n) => (vgp.lang() === 'nb' ? WORDS.nb : WORDS.en)[n] ?? String(n);
  const t = (x, ...args) => {
    const v = vgp.t(x);
    return typeof v === 'function' ? v(...args) : v;
  };

  // ---------- what is kept ----------
  const saved = vgp.store.get(KEY, { nation: 'NOR', medals: {}, played: {}, sweep: false, grand: false, run: null });
  // every event in the order of the Games: what a run goes through
  const ORDER = GAMES.flatMap((g) => g.events.map((ev) => ({ g, ev })));
  // A run keeps its medals by event id: { nation, medals: { [id]: medal } }; the next event is the first in ORDER
  // without one. Runs were once kept by place in a shorter ORDER (an array, and `at`): those are read in the old order.
  {
    const OLD = ['oslo52-k72', 'lh94-k90', 'lh94-k120', 'lh94-team', 'lh94-gs', 'lh94-sl'];
    const r = saved.run;
    if (r && Array.isArray(r.medals)) {
      const medals = {};
      for (let i = 0; i < Math.min(r.at || 0, OLD.length); i++) medals[OLD[i]] = r.medals[i] ?? -1;
      saved.run = { nation: r.nation, medals };
    }
  }
  /** Where a run stands: the index in ORDER of its next event (ORDER.length when every event is done). */
  const runAt = (run) => {
    const i = ORDER.findIndex((o) => !(o.ev.id in run.medals) && !(o.ev.medal === false && o.g.events.some((e) => e.id in run.medals)));
    return i < 0 ? ORDER.length : i;
  };
  const save = () => {
    vgp.store.set(KEY, saved);
    vgp.emit('olympics'); // the main menu shows where the Games stand
  };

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
        btn.addEventListener('click', () => b.fn(self, btn));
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
          el('tr', `${r.me ? 'me' : ''}${r.faded ? ' faded' : ''}${r.fresh ? ' fresh' : ''}`, [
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

    // ---------- the live board: the rest of the field, one at a time ----------
    /**
     * The player has had his attempt; the others have theirs one by one. Nothing scrolls: a card for the one who has
     * just gone, a plate with where the player stands, and a short board (the top three, the rows around the player,
     * the row on the cut line and the one who has just gone). "Full list" swaps the short board for the whole table.
     *   count          how many are left
     *   heads, era     the columns of the board, and the Games' year (for the flags)
     *   cut            how many places count (the cut line is drawn under that place; 0: none)
     *   rule           the rule in plain words, under the player's standing
     *   nowLabel       what the one who has just gone did ("Jumped", "Skied")
     *   next(i)        the i-th of them has his attempt now: returns { ref, nation, name, result }
     *   rows()         the standings as they are now: [{ ref, place, nation, name, cells, me, faded }]
     *   status(left)   { text, cls }: the player's standing in words (the leader's chair)
     *   done()         all have had theirs: what comes next
     * Esc or the button runs through what is left at once.
     */
    function live({ title, sub, count, heads, era, cut = 0, rule = '', nowLabel, next, rows, status, done }) {
      if (count <= 0) return done();
      const nowCard = el('div', 'vgp-live-now');
      const plate = el('div', 'vgp-live-chair');
      const holder = el('div', 'vgp-live-board');
      let i = 0, timer = 0, over = false, full = false, lastPlace = null, said = null;
      const row = (r, fresh, moved) =>
        el('tr', `${r.me ? 'me' : ''}${r.faded ? ' faded' : ''}${fresh ? ' fresh' : ''}`, [
          el('td', 'pl mb-num', String(r.place)),
          el('td', 'nm', [
            flagCell(r.nation, era),
            el('span', '', r.name),
            el('small', '', r.nation),
            fresh ? el('i', 'tag', t(T.liveNew)) : null,
            moved ? el('i', `tag move ${moved > 0 ? 'down' : 'up'}`, `${moved > 0 ? '▼' : '▲'} ${Math.abs(moved)}`) : null,
          ]),
          ...r.cells.map((c, k) => el('td', `n mb-num${k === r.cells.length - 1 ? ' tot' : ''}`, c)),
        ]);
      const draw = () => {
        const list = rows();
        const at = list.findIndex((r) => r.me);
        const mine = list[at];
        const freshAt = said ? list.findIndex((r) => r.ref === said.ref) : -1;
        const left = count - i;
        // the plate: the place, what it means, the rule
        const st = status(left) || {};
        const place = mine && typeof mine.place === 'number' ? mine.place : null;
        const moved = place != null && lastPlace != null ? place - lastPlace : 0;
        if (place != null) lastPlace = place;
        plate.className = `vgp-live-chair ${st.cls || ''}`;
        plate.replaceChildren(
          el('div', 'pl', [el('b', 'mb-num', place != null ? `${place}.` : '–'), el('small', '', t(T.livePlace))]),
          el('div', 'txt', [el('b', '', st.text || ''), el('small', '', [rule, left > 0 ? t(T.liveLeft, left) : t(T.liveAll)].filter(Boolean).join(' · '))]),
        );
        // the card: who has just gone, and where that put him
        if (said) {
          const f = list[freshAt];
          const ahead = f && mine && freshAt < at;
          nowCard.replaceChildren(
            el('small', 'lbl', `${nowLabel || t(T.liveNow)} · ${t(T.liveOf, i, count)}`),
            el('div', 'who', [flagCell(said.nation, era), el('b', '', said.name), el('span', 'res mb-num', said.result)]),
            f ? el('span', `to ${ahead ? 'bad' : 'good'}`, `→ ${typeof f.place === 'number' ? t(T.chairPlace, f.place) : f.place}${mine && !mine.faded ? ` · ${t(ahead ? T.liveAhead : T.liveBehind)}` : ''}`) : null,
          );
        } else nowCard.replaceChildren(el('small', 'lbl', t(T.liveWait, count)));
        nowCard.classList.remove('tick');
        void nowCard.offsetWidth;
        if (said) nowCard.classList.add('tick');
        // the board
        const body = el('tbody');
        let show;
        if (full) show = list.map((_, k) => k);
        else {
          const want = new Set([0, 1, 2]);
          if (at >= 0) for (const k of [at - 1, at, at + 1]) want.add(k);
          if (cut && list.length > cut) want.add(cut - 1).add(cut);
          if (freshAt >= 0) want.add(freshAt);
          show = [...want].filter((k) => k >= 0 && k < list.length).sort((x, y) => x - y);
        }
        const cols = 2 + (list[0]?.cells.length || 0);
        show.forEach((k, n) => {
          if (n && k !== show[n - 1] + 1) body.append(el('tr', 'gap', el('td', '', '···', { colspan: String(cols) })));
          body.append(row(list[k], k === freshAt, list[k].me ? moved : 0));
          if (cut && k === cut - 1 && list.length > cut) body.append(el('tr', 'cut', el('td', '', rule, { colspan: String(cols) })));
        });
        const head = el('thead', '', el('tr', '', [el('th', '', '#'), el('th', '', ''), ...heads.map((h) => el('th', 'n', h))]));
        holder.className = `vgp-live-board vgp-oly-table${full ? ' full' : ''}`;
        holder.replaceChildren(el('table', '', [head, body]));
        if (full) holder.querySelector('tr.me')?.scrollIntoView({ block: 'center' });
      };
      const end = (wait) => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        setTimeout(() => panelNow === p && done(), wait);
      };
      const per = Math.max(260, Math.min(900, 14000 / count));
      const step = () => {
        if (over || panelNow !== p) return;
        said = next(i++);
        draw();
        if (i >= count) return end(1800);
        // the last three take their time
        timer = setTimeout(step, count - i <= 3 ? Math.max(per, 1200) : per);
      };
      const rush = () => {
        if (over) return;
        while (i < count) said = next(i++);
        draw();
        end(900);
      };
      const toggle = (self, btn) => {
        full = !full;
        if (btn) btn.querySelector('span').textContent = t(full ? T.liveShort : T.liveFull);
        draw();
      };
      const p = panel({
        title,
        sub,
        className: 'vgp-oly-live',
        body: [el('div', 'vgp-live-top', [plate, nowCard]), holder],
        buttons: [
          { label: t(T.ff), fn: rush },
          { label: t(T.liveFull), kind: 'ghost', fn: toggle },
        ],
        onEsc: rush,
      });
      draw();
      timer = setTimeout(step, 1000);
    }
    /** The leader's chair: what `place` means with `left` still to come, when the best `limit` count (3: the medals). */
    function chairText(place, left, limit) {
      const medals = limit === 3;
      if (place > limit) return { text: t(medals ? T.chairOff : T.chairBelow), cls: 'bad' };
      if (left > 0 && place + left <= limit) return { text: (!medals && place === 1 ? `${t(T.chairLead)} · ` : '') + t(medals ? T.chairSafeMedal : T.chairSafeCut), cls: 'good safe' };
      if (medals && place === 1 && left === 0) return { text: t(T.chairSafeGold), cls: 'good safe' };
      if (place === 1) return { text: t(T.chairLead), cls: 'good' };
      return { text: t(medals ? T.chairMedal : T.chairIn), cls: medals ? 'good' : '' };
    }

    // ---------- starting and ending an event ----------
    let savedCfg = null;
    let bestsBefore = null;

    function begin(games, ev, nationCode, inRun = false) {
      const shift = difficulty();
      state = { games, ev, nation: nationCode, era: games.era, jumping: false, last: null, inRun };
      saved.nation = nationCode;
      save();
      if (ev.kind === 'drive') {
        // the drive to Bislett: drive-event.js runs it and ends it through finish(), with no medal
        ui()?.classList.add('vgp-oly');
        if (vgp.driveEvent) vgp.driveEvent.start(state);
        else abandon(false);
        return;
      }
      if (ev.kind === 'alp') {
        // an alpine event: no hill, no venue, no scoring of jumps. alpine-event.js runs it, with its own opening
        ui()?.classList.add('vgp-oly');
        if (vgp.alpineEvent) vgp.alpineEvent.start(state);
        else abandon(false);
        return;
      }
      if (ev.kind === 'bob') {
        // the bobsleigh at Les Pèlerins: bob-event.js runs it, with its own opening, heats and boards
        ui()?.classList.add('vgp-oly');
        if (vgp.bobEvent && vgp.bob?.run) vgp.bobEvent.start(state);
        else abandon(false);
        return;
      }
      if (ev.kind === 'skate') {
        // speed skating at Bislett: skate-event.js runs it, with its own intro (the outside, the weather card, the bowl)
        ui()?.classList.add('vgp-oly');
        if (vgp.skateEvent && vgp.skateWorld?.intro) vgp.skateEvent.start(state);
        else abandon(false);
        return;
      }
      vgp.hills?.set(ev.hill);
      vgp.venue?.enter({ id: games.id, era: games.era, city: games.city, hill: ev.hill });
      if (ev.rules === 1924) {
        // Chamonix 1924: its own field, rounds, marks, cards and opening (olympic-1924.js)
        ui()?.classList.add('vgp-oly');
        if (vgp.cham24) vgp.cham24.start(state);
        else abandon(false);
        return;
      }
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

    let dressed24 = false; // the bobsleigh's ceremony put on the 1924 film and kit
    function restoreGame() {
      vgp.drive?.leave?.();
      vgp.bob?.leave?.();
      if (dressed24) {
        dressed24 = false;
        vgp.film?.leave();
        vgp.sound24?.leave();
        try {
          vgp.kit?.wear1924?.(false);
          vgp.models?.era1924?.(false);
        } catch (err) {
          console.error('[vgp] the 1924 kit', err);
        }
      }
      vgp.skateWorld?.leave();
      vgp.alpine?.leave();
      vgp.cham24?.leave();
      if (scoringCfg && savedCfg) Object.assign(scoringCfg, savedCfg);
      savedCfg = null;
      ui()?.classList.remove('vgp-oly');
      vgp.venue?.leave();
      vgp.hills?.reset();
    }

    function abandon(tell) {
      if (!state) return;
      hideTarget();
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
          { label: t(state?.ev?.kind === 'bob' ? T.quitNoBob : T.quitNo), fn: reopen },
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
      showTarget();
      game.game.startJump();
    }

    // ---------- what it takes: the distance that gives the lead, on the picture during the jump ----------
    let targetEl = null;
    function hideTarget() {
      targetEl?.remove();
      targetEl = null;
      if (state) state.need = null;
    }
    function showTarget() {
      hideTarget();
      if (!state || state.ev.kind !== 'ind' || state.ev.rules === 1924) return;
      const stage = STAGES[state.stage];
      const at = state.order.findIndex((j) => j.me);
      const done = state.order.slice(0, at).filter((j) => j.res[stage]);
      if (!done.length) return;
      const lead = Math.max(...done.map(metric(stage)));
      const mine = stage === 'r2' ? state.order[at].res.r1.pts : 0;
      const need = round1(lead - mine + 0.1);
      state.need = need;
      // with ordinary style marks (three times 18) and no wind
      const metres = half(state.ev.K + (need - 60 - 54) / state.ev.ppm);
      targetEl = el('div', 'vgp-oly-target mb-plate', [el('small', '', t(T.target)), el('b', 'mb-num', `≈ ${fmt(metres)} m`), el('span', 'mb-num', `${fmt(need)} p`)]);
      ui()?.append(targetEl);
    }

    /** From the scorecard back to the board. */
    function afterJump() {
      if (!state?.jumping || !state.last) return;
      state.jumping = false;
      hideTarget();
      expectMenu = true;
      game.game.toMenu();
      expectMenu = false;
      if (state.ev.rules === 1924) vgp.cham24?.after();
      else if (state.ev.kind === 'team') teamAfter();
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
      // the rest jump one at a time, in start order: in the rounds after the qualification the best come last
      const pending = state.order.filter((j) => !j.res[stage]);
      const cut = stage === 'qual' ? QUALIFY : stage === 'r1' ? FINAL : 3;
      const now = () => ranked(state.order.filter((j) => j.res[stage]), stage);
      live({
        title: t(T.stage[stage]),
        sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
        count: pending.length,
        heads: heads(stage),
        era: state.era,
        cut: stage === 'r2' ? 0 : cut,
        rule: t(stage === 'qual' ? T.cutQ : stage === 'r1' ? T.cutF : T.ruleMedals),
        next(i) {
          const j = pending[i];
          j.res[stage] = simulate(j.skill, state.ev);
          return { ref: j, nation: j.nation, name: j.name, result: `${fmt(j.res[stage].d)} m · ${fmt(j.res[stage].pts)} p` };
        },
        rows: () => now().map((j, i) => ({ ref: j, place: i + 1, nation: j.nation, name: j.name, me: j.me, cells: cells(stage)(j) })),
        status: (left) => chairText(now().indexOf(me) + 1, left, cut),
        done: () => (stage === 'r2' ? finishIndividual() : showStageAfter()),
      });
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
      const own = state.alive.find((tm) => tm.me);
      own.jumps[round][group] = state.last;
      // the other nations' jumpers of this group, the one lying last first
      const pending = teamRanked(state.alive.filter((tm) => !tm.me)).reverse();
      const out = teamRanked(state.teams.filter((tm) => !state.alive.includes(tm)));
      const teamCut = round === 0 ? TEAM_FINAL : 0;
      live({
        title: t(T.stage[round ? 't2' : 't1']),
        sub: `${state.games.city} ${state.era} · ${t(state.ev.name)}`,
        count: pending.length,
        heads: teamHeads(),
        era: state.era,
        cut: teamCut,
        rule: t(round === 0 ? T.cutT : T.ruleMedals),
        next(i) {
          const tm = pending[i];
          const j = (tm.jumps[round][group] = simulate(tm.members[group].skill, state.ev));
          return { ref: tm, nation: tm.nation, name: tm.members[group].name, result: `${fmt(j.d)} m · ${fmt(j.pts)} p` };
        },
        rows: () => {
          const list = teamRanked(state.alive);
          return teamRows(list, out).map((r, i) => ({ ...r, ref: i < list.length ? list[i] : out[i - list.length] }));
        },
        status: (left) => (left > 0 ? { text: t(T.teamLeft, left) } : chairText(teamRanked(state.alive).indexOf(own) + 1, 0, teamCut || 3)),
        done: teamAfterAll,
      });
    }

    function teamAfterAll() {
      const { round } = state;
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
    function finish({ place, points, time, podium, board, headline: said }) {
      const { ev, games, nation, era } = state;
      const medal = ev.medal !== false && place >= 1 && place <= 3 ? place - 1 : -1;
      saved.played[ev.id] = true;
      const had = saved.medals[ev.id];
      const newGold = medal === 0 && had?.medal !== 0;
      if (medal >= 0 && (!had || medal < had.medal || (medal === had.medal && medal === 0))) saved.medals[ev.id] = { medal, nation, points, ...(time != null ? { time } : {}), at: Date.now() };
      // all three golds at Lillehammer
      const lh = byId('lh94').events.filter((e) => e.sport === 'jump').map((e) => saved.medals[e.id]); // a ski-jumping prize
      const sweep = games.id === 'lh94' && ev.sport === 'jump' && medal === 0 && lh.every((m) => m?.medal === 0) && (newGold || !saved.sweep);
      if (sweep) saved.sweep = true;
      // a run moves on to its next event
      const run = state.inRun ? saved.run : null;
      let ukraineSweep = false; // the Clean Sweep scene: all three Lillehammer golds, as Ukraine, in this run, once
      if (run) {
        run.medals[ev.id] = medal;
        ukraineSweep = run.nation === 'UKR' && games.id === 'lh94' && ev.sport === 'jump' && medal === 0 && !run.sweepShown
          && byId('lh94').events.filter((e) => e.sport === 'jump').every((e) => run.medals[e.id] === 0);
        if (ukraineSweep) run.sweepShown = true;
        // the placing and the result, for the programme
        (run.results ||= {})[ev.id] = { place: place >= 1 ? place : 0, points: time == null ? points : null, time: time ?? null };
        // who took the medals, for the medal table between the events
        (run.podiums ||= {})[ev.id] = (podium || []).slice(0, 3).map((x) => x.nation);
        // the drive: driven, and on time or not (DRIVE.md 8.1)
        if (ev.medal === false) run.drive = { onTime: place === 1, time: time ?? null };
      }
      // every gold there is, at both Games, in one run
      const grand = !!run && runAt(run) >= ORDER.length && ORDER.every((o) => o.ev.medal === false || run.medals[o.ev.id] === 0);
      if (grand) saved.grand = true;
      save();

      const a = vgp.achievements;
      a?.award('olympian');
      if (medal >= 0) a?.award('olympic-medal');
      if (medal === 0) a?.award('olympic-gold');
      if (medal === 0 && games.id === 'cham24' && ev.sport === 'jump') a?.award('chamonix-gold'); // the bobsleigh has its own (bob-event.js)
      if (medal === 0 && ev.sport === 'jump' && !state.calm) a?.award('darlig-vaer'); // every one of the event's jumps in heavy wind
      // Oslo's gold and then Lillehammer's first, for Norway, in one run and one sitting: both kings met
      // (Oslo's alpine events, which come between the two, do not break it)
      if (ev.id === 'oslo52-k72') osloGoldNow = !!run && nation === 'NOR' && medal === 0;
      else if (!(games.id === 'oslo52' && ev.sport !== 'jump')) {
        if (ev.id === 'lh94-k90' && run && osloGoldNow && nation === 'NOR' && medal === 0) a?.award('for-vart-fedreland');
        osloGoldNow = false;
      }
      if (medal >= 0 && ev.kind === 'team') a?.award('team-medal');
      if (lh.every((m) => m?.medal === 0)) a?.award('clean-sweep');
      if (grand) a?.award('all-golds');

      // in a run the flame goes out after the last event of each Games; alone, the first time all of them are done
      // the ceremonies belong to a run: there the flame goes out after the last event of each Games
      const close = !!run && games.events[games.events.length - 1] === ev;
      const headline = said || (medal >= 0 ? t(T.won, t(T.medal[medal])) : place >= 1 ? t(T.place, place) : t(T.unplaced));
      // the ceremonies take place at the jumping hill: after an alpine event, it is dressed as a jumping event would have it
      const dressHill = () => {
        if (ev.kind !== 'alp' && ev.kind !== 'bob') return;
        vgp.alpine?.leave();
        vgp.bob?.leave?.();
        const main = games.events.find((e) => e.sport === 'jump' && e.hill === 'k120') || games.events.find((e) => e.sport === 'jump');
        if (!main) return;
        vgp.hills?.set(main.hill);
        vgp.venue?.enter({ id: games.id, era: games.era, city: games.city, hill: main.hill });
        // the bobsleigh's ceremony is the 1924 one, in the film and the kit of 1924 (the jump's script does that for
        // the jump; restoreGame() takes them off)
        if (ev.kind === 'bob' && era === 1924) {
          dressed24 = true;
          vgp.film?.enter();
          vgp.sound24?.enter();
          try {
            vgp.kit?.wear1924?.(true, vgp.bobEvent?.BADGE?.[nation] || '#3d4a5c');
            vgp.models?.era1924?.(true);
          } catch (err) {
            console.error('[vgp] the 1924 kit', err);
          }
        }
      };

      // Oslo 1952 closes at Bislett (skate-world.js) once all of its events are done: jumping, alpine and skating.
      // In a run that is after its last event; outside a run, the first time every Oslo event has been played.
      const skate = ev.kind === 'skate';
      const oslo = games.id === 'oslo52';
      const osloClose = oslo && !grand && !!vgp.skateWorld?.closing && (run ? close : !saved.osloClosed && games.events.every((e) => saved.played[e.id]));
      if (osloClose && !run) {
        saved.osloClosed = true;
        save();
      }
      const end = async () => {
        panelNow?.close();
        if (run && (medal >= 0 || grand || (close && !osloClose)) && !skate) dressHill();
        // skating has its own ceremony on the Bislett infield (ties share a step), in a run and alone
        if (skate && medal >= 0) await vgp.skateWorld?.ceremony({ title: `${games.city} ${era} · ${t(ev.name)}`, podium, era });
        else if (run && medal >= 0) await vgp.venue?.ceremony(ceremonyFor({ medal, podium, sweep, lh, ukraineSweep }));
        if (grand && state) await vgp.venue?.grandClosing({ nation, lines: t(T.grand, vgp.nations.name(nation, era), words(ORDER.filter((o) => o.ev.medal !== false).length)), out: t(T.grandOut) });
        else if (osloClose && state) await vgp.skateWorld.closing({ lines: [t(T.closing, games.city, era)] });
        else if (close && state) await vgp.venue?.closing(t(T.closing, games.city, era));
        if (!state) return;
        state = null;
        restoreGame();
        if (run) between();
        else home(false);
      };
      panel({
        title: t(T.final),
        sub: `${games.city} ${era} · ${t(ev.name)}`,
        body: [note(headline, medal >= 0 ? `good medal-${medal}` : ''), board],
        buttons: [{ label: t(run && medal >= 0 ? T.ceremony : T.finish), fn: end }],
      });
    }

    function ceremonyFor({ medal, podium, sweep, lh, ukraineSweep }) {
      const { ev, games, era } = state;
      // Chamonix 1924: Baron de Coubertin hands out the medals himself, and his words are a card (olympic-1924.js)
      if (era === 1924) return { title: t(ev.name), podium, presenter: 'coubertin', lines: vgp.cham24?.words(medal) || [], games, medal };
      const king = t(T.king[era]);
      let presenter = 'official';
      let who = t(T.official);
      let lines = t(T.officialLine, t(T.medal[medal]));
      let guest = null;
      if (medal === 0) {
        presenter = era === 1952 ? 'haakon' : 'harald';
        who = king;
        lines = t((ev.sport === 'alpine' ? T.kingGoldAlpine : T.kingGold)[era]);
        if (ukraineSweep) {
          // the King speaks first, then the President steps up; the jumper, silent until now, answers in a caption
          lines = t(T.sweepNorway);
          guest = {
            presenter: 'zelensky',
            presenterLine: t(T.steps, t(T.president)),
            lines: [
              ...t(T.sweepUkraine).map((text) => ({ who: t(T.president), text })),
              { who: t(T.you), text: T.heroyam, pause: 1.2, silent: true },
            ],
          };
        } else if (sweep) {
          const nations = new Set(lh.map((m) => m.nation));
          lines = t(nations.size === 1 && nations.has('NOR') ? T.sweepNorway : T.sweepGuest);
        }
      }
      return {
        title: `${t(ev.name)}`,
        podium,
        presenter,
        presenterLine: t(T.steps, who),
        lines: lines.map((text) => ({ who, text })),
        guest,
        games,
      };
    }

    // ---------- the hub, the nations, the statement ----------
    const dot = (medal) => el('i', `vgp-medal m${medal}`, '', { title: t(T.medal[medal]) });

    const eventName = (o) => `${o.g.city} ${o.g.era} · ${t(o.ev.name)}`;
    /** The run so far, one line an event. */
    function runRows(run) {
      const at = runAt(run);
      return el('div', 'vgp-oly-run-rows', ORDER.map((o, i) => {
        const m = run.medals[o.ev.id];
        const done = o.ev.id in run.medals;
        const what = !done ? null : m >= 0 ? [dot(m), el('small', '', t(T.medal[m]))] : [el('small', 'none', t(T.noMedalShort))];
        return el('div', `row${i === at ? ' next' : ''}${done ? ' done' : ''}`, [el('span', '', eventName(o)), el('span', 'got', what || [])]);
      }));
    }
    const startRun = () => pickNation(ORDER[0].g, ORDER[0].ev, null, true);
    const goOn = () => {
      const o = ORDER[runAt(saved.run)];
      begin(o.g, o.ev, saved.run.nation, true);
    };

    const venueOf = (o) => (o.ev.where ? t(o.ev.where) : o.ev.sport === 'skate' ? 'Bislett stadion' : o.ev.sport === 'bob' ? 'Piste des Pèlerins' : o.ev.sport === 'alpine' ? t(globalThis.AlpineCourse?.VENUES?.[o.ev.venue]?.name || '') : t(o.g.hill));
    const formatOf = (ev) => (ev.format ? t(ev.format) : ev.rules === 1924 ? t(T.fmt1924) : ev.kind === 'team' ? t(T.fmtTeam) : ev.kind === 'alp' || ev.kind === 'bob' ? t(T.fmtRuns, ev.runs) : ev.kind === 'skate' ? t(T.fmtSkate) : t(T.fmtInd));
    /** The medal table of a run so far: [{ nation, count: [gold, silver, bronze], rank }], best first. */
    function medalTable(run) {
      const by = new Map();
      for (const o of ORDER) (run.podiums?.[o.ev.id] || []).forEach((nation, k) => {
        if (!by.has(nation)) by.set(nation, { nation, count: [0, 0, 0] });
        by.get(nation).count[k]++;
      });
      const list = [...by.values()].sort((a, b) => b.count[0] - a.count[0] || b.count[1] - a.count[1] || b.count[2] - a.count[2] || a.nation.localeCompare(b.nation));
      list.forEach((r, i) => {
        const up = list[i - 1];
        r.rank = up && up.count.join() === r.count.join() ? up.rank : i + 1;
      });
      return list;
    }

    /** Between two events of a run, and after the last: what just happened, the medal table, what comes next. */
    function between() {
      const run = saved.run;
      if (!run) return home(true);
      const at = runAt(run);
      const over = at >= ORDER.length;
      const last = ORDER[at - 1];
      const next = ORDER[at];
      const era = (next || last || ORDER[0]).g.era;
      const card = (cls, kicker, body) => el('section', `vgp-btw-card ${cls}`, [el('small', 'kicker', kicker), ...body]);

      // what just happened
      let doneCard = null;
      if (last) {
        const m = run.medals[last.ev.id];
        const res = run.results?.[last.ev.id];
        const score = res ? (res.time != null ? vgp.alpine?.fmt(res.time, last.g.era < 1960) : res.points != null ? (last.ev.rules === 1924 ? res.points.toFixed(3) : `${fmt(res.points)} p`) : '') : '';
        doneCard = card(`done${m >= 0 ? ` m${m}` : ''}`, t(T.btwDone), [
          el('b', 'name', t(last.ev.name)),
          el('span', 'where', `${last.g.city} ${last.g.era} · ${venueOf(last)}`),
          el('div', 'res', [
            m >= 0 ? dot(m) : null,
            last.ev.medal === false ? null : el('b', 'mb-num', res?.place ? `${res.place}.` : '–'),
            el('div', '', [el('span', '', last.ev.medal === false ? t(run.drive?.onTime ? last.ev.onTime : last.ev.late) : res?.place ? (m >= 0 ? t(T.medal[m]) : t(T.livePlace)) : t(T.btwNoResult)), score ? el('small', 'mb-num', score) : null]),
          ]),
        ]);
      }

      // the medal table: the best six, and the player's nation wherever it stands
      const all = medalTable(run);
      const top = all.slice(0, 6);
      const mine = all.find((r) => r.nation === run.nation) || { nation: run.nation, count: [0, 0, 0], rank: '–' };
      if (!top.includes(mine)) top.splice(Math.min(top.length, 5), top.length, mine);
      const tableCard = card('table', t(T.btwTable), [
        all.length
          ? el('table', '', [
              el('thead', '', el('tr', '', [el('th', '', '#'), el('th', '', ''), ...[0, 1, 2].map((k) => el('th', 'n', dot(k)))])),
              el('tbody', '', top.map((r) => el('tr', r.nation === run.nation ? 'me' : '', [
                el('td', 'pl mb-num', String(r.rank)),
                el('td', 'nm', [flagCell(r.nation, era), el('span', '', vgp.nations.name(r.nation, era))]),
                ...r.count.map((n) => el('td', 'n mb-num', n ? String(n) : '·')),
              ]))),
            ])
          : el('p', 'empty', t(T.btwEmpty)),
      ]);

      // what comes next (or, after the last event, the player's own tally)
      const myCount = [0, 1, 2].map((k) => ORDER.filter((o) => run.medals[o.ev.id] === k).length);
      const tally = el('div', 'tally', myCount.flatMap((n, k) => [dot(k), el('b', 'mb-num', String(n))]));
      const newGames = next && last && next.g !== last.g;
      const nextCard = next
        ? card(`next${newGames ? ' new' : ''}`, `${t(T.btwNext)} · ${t(T.btwNo, at + 1, ORDER.length)}`, [
            newGames ? el('span', 'jump', `${t(T.btwNewGames, next.g.era - last.g.era)} · ${next.g.city} ${next.g.era}`) : null,
            el('b', 'name', t(next.ev.name)),
            el('span', 'where', `${next.g.city} ${next.g.era} · ${venueOf(next)}`),
            el('span', 'fmt', formatOf(next.ev)),
            tally,
          ])
        : card('next over', t(T.btwYours), [el('b', 'name', vgp.nations.name(run.nation, era)), el('span', 'where', t(T.btwAllDone, ORDER.length)), tally]);

      // the programme as a strip: one pip an event
      const strip = el('div', 'vgp-btw-strip', ORDER.map((o, i) => {
        const m = run.medals[o.ev.id];
        const done = o.ev.id in run.medals;
        return el('i', `${done ? `done${m >= 0 ? ` m${m}` : ''}` : i === at ? 'now' : ''}${i && o.g !== ORDER[i - 1].g ? ' gap' : ''}`, String(i + 1), { title: eventName(o) });
      }));

      if (over) {
        saved.run = null;
        save();
      }
      panel({
        title: t(over ? T.runOver : T.runOn),
        sub: vgp.nations.name(run.nation, era),
        className: 'vgp-oly-hub vgp-oly-between',
        body: [el('div', 'vgp-btw', [doneCard, tableCard, nextCard]), strip],
        buttons: over
          ? [{ label: t(T.finish), fn: () => home(true) }]
          : [
              { label: t(T.runGo), fn: goOn },
              { label: t(T.runPause), kind: 'ghost', fn: () => home(true) },
            ],
        onEsc: () => home(true),
      });
    }

    /** Back to the main menu (after the Games) or to the practice screen (after an event on its own). */
    function home(forRun) {
      panelNow?.close();
      if (!forRun) vgp.menu?.practice?.();
    }

    /** The programme: where the Games stand, event by event. */
    function hub() {
      // the run: start it, or go on where it stands
      const run = saved.run && runAt(saved.run) < ORDER.length ? saved.run : null;
      const go = el('button', 'mb-btn', el('span', '', run ? t(T.runGo) : t(T.runStart)), { type: 'button' });
      go.addEventListener('click', run ? goOn : startRun);
      const again = run ? el('button', 'mb-btn ghost', el('span', '', t(T.runAgain)), { type: 'button' }) : null;
      again?.addEventListener('click', () => {
        saved.run = null;
        save();
        startRun();
      });
      const runCard = el('section', 'vgp-oly-run', [
        el('div', 'top', [el('b', '', t(T.run)), el('span', '', run ? `${vgp.nations.name(run.nation, 1994)} · ${t(T.runNext, eventName(ORDER[runAt(run)]))}` : t(T.runText, words(ORDER.length)))]),
        run ? runRows(run) : null,
        el('div', 'go', [go, again]),
      ]);
      const count = [0, 1, 2].map((k) => Object.values(saved.medals).filter((m) => m.medal === k).length);
      const tally = el('p', 'vgp-oly-tally', [el('span', '', `${t(T.medals)}:`), ...count.flatMap((n, k) => [dot(k), el('b', 'mb-num', String(n))])]);
      panel({
        title: t(T.title),
        className: 'vgp-oly-hub',
        body: [tally, runCard],
        buttons: [{ label: t(T.close), kind: 'ghost', fn: (p) => p.close() }],
        onEsc: (p) => p.close(),
      });
    }

    // The nation picker: a list, flag first, and the chosen nation large beside it. For the Games nothing is chosen
    // until the player picks: there is no default nation.
    function pickNation(g, ev, chosen = saved.nation, forRun = false) {
      let code = chosen && !vgp.nations.get(chosen)?.barred ? chosen : null;
      const byName = (a, b) => (a.barred ? 1 : 0) - (b.barred ? 1 : 0) || vgp.nations.name(a.code, g.era).localeCompare(vgp.nations.name(b.code, g.era), vgp.lang?.() === 'nb' ? 'nb' : 'en');
      // (Greece is in the list for the downhill's field only: not a nation to pick)
      const nations = [...vgp.nations.list].filter((n) => !n.fieldOnly).sort(byName);
      const pips = (n) => el('span', 'pips', [0, 1, 2, 3, 4].map((i) => el('i', i < Math.round(n.strength * 5) ? 'on' : '')));
      const list = el('div', 'vgp-oly-nations', '', { role: 'listbox', 'aria-label': t(T.nation) });
      const chosenBox = el('div', 'vgp-oly-chosen');
      let startBtn = null;
      const paint = () => {
        list.replaceChildren(
          ...nations.map((n) => {
            const b = el('button', `vgp-oly-nation${n.code === code ? ' sel' : ''}${n.barred ? ' barred' : ''}`, [vgp.nations.flag(n.code, g.era, 96), el('span', 'nm', vgp.nations.name(n.code, g.era)), el('small', '', n.code)], {
              type: 'button',
              role: 'option',
              'aria-selected': String(n.code === code),
            });
            b.addEventListener('click', () => {
              if (n.barred) return statement(g, ev, code, forRun);
              code = n.code;
              paint();
              list.querySelector('.sel')?.focus({ preventScroll: true });
            });
            return b;
          }),
        );
        const n = code && vgp.nations.get(code);
        chosenBox.classList.toggle('none', !n);
        chosenBox.replaceChildren(
          ...(n
            ? [vgp.nations.flag(code, g.era, 320), el('small', 'kicker', t(T.youAre)), el('b', '', vgp.nations.name(code, g.era)), el('div', 'str', [el('small', '', t(T.strength)), pips(n)])]
            : [el('div', 'noflag', '?'), el('small', 'kicker', t(T.nation)), el('p', '', t(T.pickFirst))]),
        );
        if (startBtn) startBtn.disabled = !code;
      };
      const p = panel({
        title: t(T.nation),
        sub: forRun ? t(T.run) : `${g.city} ${g.era} · ${t(ev.name)}`,
        className: 'vgp-oly-pick',
        body: [list, chosenBox],
        buttons: [
          {
            label: t(T.start),
            fn: () => {
              if (!code) return;
              if (forRun) {
                saved.run = { nation: code, medals: {} };
                save();
              }
              begin(g, ev, code, forRun);
            },
          },
          { label: t(T.back), kind: 'ghost', fn: () => home(forRun) },
        ],
        onEsc: () => home(forRun),
      });
      startBtn = p.el.querySelector('.vgp-oly-foot .mb-btn:not(.ghost)');
      paint();
      list.querySelector('.sel')?.scrollIntoView({ block: 'center' });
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
      if (state.ev.rules === 1924) {
        // 1924's marks (olympic-1924.js): the game's judges and points are not used, and no judge's 20 comes of them
        r.judges = [];
        original?.(r);
        vgp.cham24?.score(r);
        r.olympic = true;
        Object.defineProperty(r, 'rank', { get: () => 0, set() {}, enumerable: true, configurable: true });
        state.scoredAt = performance.now();
        return;
      }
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
      if (state.need != null) {
        const by = round1(r.total - state.need + 0.1);
        vgp.toast(by > 0 ? t(T.targetBy, fmt(by)) : t(T.targetShort, fmt(round1(-by))));
      }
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

      // the scorecard: our button, the place for now, and no flight bonus line (1924 has a card of its own)
      if (phase !== 'result' || !state.last || ev.rules === 1924) return;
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

    // what an event driver (alpine-event.js) needs to draw boards in the same style and end the same way
    const kit = { panel, close: () => panelNow?.close(), table, note, live, chairText, between, askQuit, abandon, finish, jump, next: afterJump, t, T, words, get state() { return state; } };
    /** Where the Games stand, for the main menu and the practice screen. */
    const status = () => {
      const run = saved.run && runAt(saved.run) < ORDER.length ? saved.run : null;
      const at = run ? runAt(run) : 0;
      return {
        run: !!run,
        at,
        total: ORDER.length,
        nation: run ? run.nation : null, // no nation before the player has picked one for the Games
        lastNation: saved.nation,
        next: eventName(ORDER[at]),
        era: ORDER[at].g.era,
        runMedals: ORDER.map((o) => (run && o.ev.id in run.medals ? run.medals[o.ev.id] : null)),
        results: (run && run.results) || {},
        medals: saved.medals,
        played: ORDER.filter((o) => saved.played[o.ev.id]).length,
        count: [0, 1, 2].map((k) => Object.values(saved.medals).filter((m) => m.medal === k).length),
      };
    };
    vgp.olympics = {
      open: hub,
      play: () => (status().run ? goOn() : startRun()),
      single: (g, ev) => pickNation(g, ev),
      restart: () => {
        saved.run = null;
        save();
        startRun();
      },
      status,
      get state() { return state; },
      games: GAMES,
      kit,
    };
    vgp.emit('olympics');

    // ?oly=cham24 (an event's id, or a Games' id for its first event) goes straight to it, for testing; &run=1 starts
    // a new run of the Games there instead of an event alone; &nation=SWE picks the nation
    const q = new URLSearchParams(location.search);
    const want = q.get('oly');
    if (want) {
      const o = ORDER.find((x) => x.ev.id === want) || ORDER.find((x) => x.g.id === want);
      const code = (q.get('nation') || saved.nation || 'NOR').toUpperCase();
      if (o) {
        const go = () => {
          if (q.get('run') === '1') {
            saved.run = { nation: code, medals: {} };
            for (const x of ORDER) if (x === o) break; else saved.run.medals[x.ev.id] = -1;
            save();
          }
          begin(o.g, o.ev, code, q.get('run') === '1');
        };
        let tries = 0;
        const wait = setInterval(() => {
          if (document.querySelector('.vgp-home') || ++tries > 60) {
            clearInterval(wait);
            go();
          }
        }, 250);
      }
    }
  });
})();
