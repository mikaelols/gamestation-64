// The numeric check of the Bislett speed skating (vikersund-gp/SKATING.md, section 3.4). Node, no browser.
// node vikersund-gp/skate/check.mjs  -> a table, and exit 1 if anything is outside its window.
import { readFileSync } from 'node:fs';
// the mod is a classic script (the repository's package is ESM): run it with a module object of its own
const mod = { exports: {} };
new Function('module', readFileSync(new URL('../../public/games/vikersund-gp/mods/skate-physics.js', import.meta.url), 'utf8'))(mod);
const P = mod.exports;
// the browser mods of the skating must at least parse (they need the game to run)
for (const f of ['skate-world.js', 'skate.js', 'skate-event.js', 'olympics.js', 'menu.js', 'alpine.js', 'olympic-flags.js']) {
  try {
    new Function(readFileSync(new URL(`../../public/games/vikersund-gp/mods/${f}`, import.meta.url), 'utf8'));
  } catch (e) {
    console.log(`BAD ${f} does not parse: ${e.message}`);
    process.exitCode = 1;
  }
}

function race(D, opt = {}) {
  const st = P.create({ D, ice: P.iceFactor(D, opt.frac ?? 0) });
  st.started = true;
  let n = 0;
  opt.k = 0;
  while (!st.done && n++ < 120 * 2400) {
    const inp = P.driver(st, opt);
    if (opt.offBeat && inp.stroke && ++opt.k % 3 === 0) inp.stroke = st.lastFoot || 'L';
    if (opt.rush && st.sinceStroke >= 0.75 &&!inp.stroke && st.s > 30) inp.stroke = st.lastFoot === 'L' ? 'R' : 'L';
    P.step(st, inp);
  }
  return st;
}
if (process.argv[2] === 'tune') {
  // a sweep of the two stroke gains: the cruise sets the 10,000 m, the sprint the 500 m
  for (const gain of [0.66, 0.69]) for (const sg of [2.0, 2.2]) {
    Object.assign(P.C, { gain, sprintGain: sg, vmax: 18 });
    console.log(gain, sg, [500, 1500, 5000, 10000].map((D) => { const r = race(D); return `${r.finish.toFixed(1)}(${r.slips}/${r.stumbles}/${r.events.filter((e) => e.type === 'bank').length})`; }).join(' '));
  }
  process.exit(0);
}
const fmt = (s) => (s == null ? 'never' : s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1));
let bad = 0;
const row = (name, st, lo, hi) => {
  const ok = st.finish >= lo && st.finish <= hi;
  if (!ok) bad++;
  const laps = st.laps.slice(1, -1);
  const avg = laps.length ? laps.reduce((a, b) => a + b, 0) / laps.length : 0;
  console.log(`${ok ? 'ok ' : 'BAD'} ${name.padEnd(34)} ${fmt(st.finish).padStart(8)}  window ${fmt(lo)}..${fmt(hi)}  lap ${avg.toFixed(2)} s  slips ${st.slips}  stumbles ${st.stumbles}`);
  return avg;
};
for (const D of [500, 1500, 5000, 10000]) {
  const g = P.DIST[D].gold;
  row(`${D} m, good run`, race(D), g * 0.985, g * 1.02);
}
const early = row('10000 m, first pair (frac 0)', race(10000, { frac: 0 }), 990, 1025);
const late = row('10000 m, last pair (frac 1)', race(10000, { frac: 1 }), 1005, 1060);
if (!(late > early + 0.4)) { bad++; console.log('BAD soft ice: the last pair is not measurably slower a lap'); }
else console.log(`ok  soft ice: ${(late - early).toFixed(2)} s a lap slower for the last pair`);
const g5 = P.DIST[500].gold;
row('500 m, every third stroke same foot', race(500, { offBeat: true }), g5 * 1.04, 80);
row('1500 m, rushing the beat', race(1500, { rush: true }), P.DIST[1500].gold * 1.03, 400);
row('500 m, 9° too little lean', race(500, { leanErr: -9 }), g5 * 1.02, 80);
row('500 m, 10° too much lean', race(500, { leanErr: 10 }), g5 * 1.02, 80);
// the bell rings once, for the last lap, in every race but the 500 m
for (const D of [500, 1500, 5000, 10000]) {
  const st = race(D);
  const bells = st.events.filter((e) => e.type === 'bell');
  const want = D === 500 ? 0 : 1;
  const left = bells.length ? st.finish - bells[0].t : null;
  const ok = bells.length === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${D} m: ${bells.length} bell${bells.length === 1 ? '' : 's'}${left != null ? `, ${left.toFixed(1)} s before the finish` : ''} (want ${want})`);
}
const a = race(1500), b = race(1500);
if (a.finish !== b.finish) { bad++; console.log('BAD same in, same out'); } else console.log('ok  same in, same out');
process.exit(bad ? 1 : 0);
