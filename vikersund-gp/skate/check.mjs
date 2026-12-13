// The numeric check of the Bislett speed skating (vikersund-gp/SKATING.md, section 4). Node, no browser.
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
  while (!st.done && n++ < 120 * 2400) P.step(st, P.driver(st, opt));
  return st;
}
const inTurn = (st) => P.where(st.D, st.s).turn;
if (process.argv[2] === 'tune') {
  // a sweep of the two stroke gains: the cruise sets the 10,000 m, the sprint the 500 m
  for (const gain of [0.56, 0.566]) for (const sg of [2.1, 2.2]) {
    Object.assign(P.C, { gain, sprintGain: sg });
    console.log(gain, sg, [500, 1500, 5000, 10000].map((D) => { const r = race(D); return `${r.finish.toFixed(1)}(${r.misses}/${r.banks})`; }).join(' '));
  }
  process.exit(0);
}
const fmt = (s) => (s == null ? 'never' : s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1));
let bad = 0;
const row = (name, st, lo, hi, ref) => {
  const ok = st.finish >= lo && st.finish <= hi;
  if (!ok) bad++;
  const laps = st.laps.slice(1, -1);
  const avg = laps.length ? laps.reduce((a, b) => a + b, 0) / laps.length : 0;
  console.log(`${ok ? 'ok ' : 'BAD'} ${name.padEnd(40)} ${fmt(st.finish).padStart(8)}  window ${fmt(lo)}..${fmt(hi)}${ref ? `  ${st.finish >= ref ? '+' : ''}${((st.finish / ref - 1) * 100).toFixed(0)} %` : ''}  lap ${avg.toFixed(2)} s  perfect ${st.perfects}  good ${st.goods}  miss ${st.misses}  banks ${st.banks}`);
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
const g5 = P.DIST[500].gold, g15 = P.DIST[1500].gold;
// every marker hit, but each a little late: Good, not Perfect (0.2 beat late is just inside Good since the window
// widened to 0.32; a Good costs a little: 2 to 6 % over the gold time)
row('500 m, every press Good (0.2 beat late)', race(500, { late: 0.2 }), g5 * 1.02, g5 * 1.06, g5);
// the edges of the windows (late is judged softer than early)
for (const [off, want] of [[0.11, 'perfect'], [-0.11, 'perfect'], [0.19, 'good'], [-0.13, 'good'], [0.4, 'good'], [-0.26, 'good'], [0.45, 'miss'], [-0.3, 'miss']]) {
  const r = P.rating(P.quality(off));
  if (r !== want) bad++;
  console.log(`${r === want ? 'ok ' : 'BAD'} a press ${off > 0 ? '+' : ''}${off} beat off is ${r} (want ${want})`);
}
// every third marker left unpressed: a Miss each, the rhythm goes on
row('500 m, every third marker missed', race(500, { skip: (m) => m.k % 3 === 0 }), g5 * 1.1, g5 * 1.4, g5);
row('1500 m, every third marker missed', race(1500, { skip: (m) => m.k % 3 === 0 }), g15 * 1.1, g15 * 1.5, g15);
// every third marker pressed on the wrong side
row('500 m, every third press the wrong side', race(500, { wrong: (m) => m.k % 3 === 0 }), g5 * 1.1, g5 * 1.4, g5);
// Misses only in the turns, two in three: he drifts out into the snowbank
const tm = race(500, { skip: (m, st) => inTurn(st) && m.k % 3 !== 0 });
row('500 m, Misses in the turns (2 in 3)', tm, g5 * 1.1, g5 * 1.5, g5);
if (!(tm.banks >= 2)) { bad++; console.log(`BAD Misses in the turns: ${tm.banks} snowbank bumps, want 2 or more`); }
// the same Misses on the straights only cost the push, not the snowbank
const sm = race(500, { skip: (m, st) => !inTurn(st) && m.k % 3 !== 0 });
if (sm.banks) { bad++; console.log(`BAD Misses on the straights: ${sm.banks} snowbank bumps, want none`); }
else console.log('ok  Misses on the straights: no snowbank bump');
// a sloppy, honest player: every other marker missed, presses late; he finishes, and never stands still after the start
const sl = race(1500, { skip: (m) => m.k % 2 === 0, late: 0.25 });
row('1500 m, sloppy (half missed, late)', sl, g15 * 1.3, g15 * 3, g15);
// nothing pressed at all: the push off the line and the glide, no getting stuck in a loop
const none = race(500, { skip: () => true });
console.log(`${none.done ? 'BAD' : 'ok '} 500 m, no presses at all: ${none.done ? 'finished?' : `stops at ${none.s.toFixed(0)} m`} after ${none.misses} misses`);
if (none.done) bad++;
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
// the running start on one key (Space): its markers take any key as their own foot, so a clean Space start, a clean
// alternating one and one pressed all on the wrong side give the same time; after the changeover Space does nothing
// (the marker passes unpressed: a Miss), and the first left-and-right marker comes on the cruise's beat
for (const D of [500, 1500, 5000, 10000]) {
  const alt = race(D), sp = race(D, { space: true }), wr = race(D, { wrong: (m) => m.one });
  const ok = sp.finish === alt.finish && wr.finish === alt.finish && sp.perfects === alt.perfects;
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${D} m, a clean Space start ${fmt(sp.finish)}, alternating ${fmt(alt.finish)}, wrong keys on the start ${fmt(wr.finish)} (want the same)`);
}
{
  const all = race(500, { space: 'all' }), skip = race(500, { skip: (m) => !m.one });
  const ok = !all.done && all.s === skip.s && all.perfects === P.C.oneKey && !all.events.some((e) => e.type === 'stroke' && !P.marker(e.k).one);
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} 500 m, Space all race: the ${all.perfects} start markers count, then nothing (stops at ${all.s.toFixed(0)} m, as with no presses after the start)`);
  // the gap from the last start marker to the first left-and-right one, against the beat after it: at least 80 % of a
  // full beat, also after a slow start (every third marker missed, late)
  for (const [name, D, opt] of [['500 m (sprinting)', 500, {}], ['1500 m', 1500, {}], ['1500 m, slow start', 1500, { skip: (m) => m.k % 3 === 0, late: 0.25 }]]) {
    // when each marker is due: the time the beat's clock reaches it
    const st = P.create({ D });
    st.started = true;
    const due = {};
    for (let n = 0; n < 120 * 30; n++) {
      P.step(st, P.driver(st, opt));
      const k = Math.floor(st.beat - P.C.ahead + 1);
      if (k >= 1 && due[k] == null) due[k] = st.t;
    }
    const at = (k) => due[k];
    const quick = at(P.C.oneKey) - at(P.C.oneKey - 1), first = at(P.C.oneKey + 1) - at(P.C.oneKey), next = at(P.C.oneKey + 2) - at(P.C.oneKey + 1);
    const ok2 = first >= 0.8 * next && next > 0.7;
    if (!ok2) bad++;
    console.log(`${ok2 ? 'ok ' : 'BAD'} ${name}, the changeover after marker ${P.C.oneKey}: ${quick.toFixed(2)} s a start stroke, ${first.toFixed(2)} s to the first left-and-right marker, then ${next.toFixed(2)} s`);
  }
}
const a = race(1500), b = race(1500);
if (a.finish !== b.finish) { bad++; console.log('BAD same in, same out'); } else console.log('ok  same in, same out');
process.exit(bad ? 1 : 0);
