// The numeric check of the bobsleigh (vikersund-gp/BOBSLEIGH.md, section 5.3). Node, no browser.
// node vikersund-gp/bob/check.mjs  -> a table, and exit 1 if anything is outside its window.
import { readFileSync } from 'node:fs';
// the mods are classic scripts (the repository's package is ESM): run each with a module object of its own
const load = (f) => {
  const mod = { exports: {} };
  new Function('module', readFileSync(new URL(`../../public/games/vikersund-gp/mods/${f}`, import.meta.url), 'utf8'))(mod);
  return mod.exports;
};
const BT = load('bob-track.js');
const BP = load('bob-physics.js');
// the browser mods of the bobsleigh must at least parse (they need the game to run)
for (const f of ['bob-world.js', 'bob.js', 'bob-sound.js', 'bob-event.js', 'olympics.js', 'olympic-flags.js', 'menu.js', 'achievements.js']) {
  let src;
  try {
    src = readFileSync(new URL(`../../public/games/vikersund-gp/mods/${f}`, import.meta.url), 'utf8');
  } catch {
    console.log(`--  ${f} not written yet`);
    continue;
  }
  try {
    new Function(src);
  } catch (e) {
    console.log(`BAD ${f} does not parse: ${e.message}`);
    process.exitCode = 1;
  }
}

let bad = 0;
const line = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${text}`);
};
const fmt = (s) => (s == null ? 'never' : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`);
const kmh = (v) => (v * 3.6).toFixed(1);

// ---------- the track ----------
const tr = BT.makeTrack('pelerins24');
const def = BT.TRACKS.pelerins24;
line(!tr.bad, `the plan's corners fit: ${tr.bad || 'no two roundings overlap'}`);
line(Math.abs(tr.length - 1369.88) <= 0.5, `length along the snow ${tr.length.toFixed(2)} m (1,369.88 ± 0.5), ${tr.scale.toFixed(3)} m a pixel of the plan`);
let worstPin = 0;
for (const p of tr.pins) worstPin = Math.max(worstPin, Math.abs(BT.at(tr, tr.y, p.s) - p.alt));
line(worstPin <= 0.3, `the ${tr.pins.length} printed altitudes: worst ${worstPin.toFixed(2)} m off (0.3)`);
line(tr.curves.length === 19, `${tr.curves.length} curves (19)`);
const rMin = Math.min(...tr.curves.map((c) => c.r));
line(rMin >= 11, `smallest radius ${rMin} m (11)`);
// no two places more than 60 m apart along it within 14 m of each other
let near = { d: Infinity };
for (let a = 0; a <= tr.length; a += 2) {
  const A = BT.centre(tr, a);
  for (let b = a + 62; b <= tr.length; b += 2) {
    const B = BT.centre(tr, b);
    const d = Math.hypot(A.x - B.x, A.z - B.z);
    if (d < near.d) near = { d, a, b };
  }
}
line(near.d >= 14, `closest approach of two places over 60 m apart: ${near.d.toFixed(1)} m (at ${near.a} and ${near.b} m; 14)`);
// laid over the plan picture: the drawn line, traced from vikersund-gp/bob/pelerins-plan-1924.jpg (pixels)
const DRAWN = [[672,54],[669,60],[669,66],[670,73],[670,79],[669,85],[668,91],[664,96],[661,101],[658,106],[654,112],[650,116],[646,121],[644,127],[640,131],[637,137],[633,142],[629,146],[628,153],[625,158],[622,164],[619,169],[618,175],[613,180],[611,180],[607,176],[598,176],[593,172],[590,167],[586,162],[583,157],[582,150],[578,146],[577,140],[574,134],[572,128],[569,122],[566,119],[561,115],[555,112],[548,111],[543,106],[538,103],[534,98],[530,94],[526,89],[522,84],[518,80],[511,78],[512,76],[505,78],[500,82],[496,87],[492,92],[487,96],[485,101],[481,106],[477,111],[472,115],[467,119],[463,123],[458,127],[453,131],[449,135],[441,136],[440,139],[432,137],[428,133],[424,128],[420,124],[416,120],[412,115],[408,110],[408,102],[401,100],[398,95],[396,89],[392,84],[388,80],[383,78],[377,79],[371,80],[365,82],[359,86],[354,88],[348,91],[345,94],[340,97],[336,102],[332,107],[329,112],[325,117],[320,120],[313,120],[306,119],[300,116],[296,112],[291,109],[286,105],[282,101],[277,98],[272,94],[267,89],[263,86],[258,82],[253,78],[248,75],[241,74],[236,74],[230,76],[226,80],[221,84],[216,88],[211,91],[206,92],[198,90],[194,86],[191,80],[188,75],[185,70],[182,64],[179,59],[177,53],[174,47],[170,42],[168,36],[162,33],[156,34],[152,38],[148,42],[144,47],[140,52],[136,56],[133,62],[129,66],[126,71],[122,76],[118,81],[114,85],[110,90],[106,94],[98,94],[92,99],[86,100],[80,101],[74,101],[68,99],[62,101],[58,96],[51,94],[46,90],[41,86],[36,82],[34,76],[31,70],[30,64],[34,58]];
const segDist = (px, pz, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1;
  const f = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  return Math.hypot(px - a[0] - f * dx, pz - a[1] - f * dz);
};
let off = { d: 0 };
for (let s = 0; s <= tr.length; s += 1) {
  const c = BT.centre(tr, s);
  const px = c.x / tr.scale;
  const pz = c.z / tr.scale;
  let d = Infinity;
  for (let i = 0; i < DRAWN.length - 1; i++) d = Math.min(d, segDist(px, pz, DRAWN[i], DRAWN[i + 1]));
  d *= tr.scale;
  if (d > off.d) off = { d, s };
}
line(off.d <= 15, `over the plan picture: at most ${off.d.toFixed(1)} m from the drawn line (at ${off.s} m; 15)`);
console.log(`    curves: ${tr.curves.map((c) => `${c.n}${c.named ? ` ${c.name}` : ''} r${c.r}`).join(', ')}`);

// ---------- runs ----------
const groove = BP.groove(tr, 'bob1924', BT);
const named = tr.curves.filter((c) => c.named);
const reversals = tr.curves.filter((c) => c.reversal);
const placeOf = (n) => tr.curves.find((c) => c.n === n);
const myrtilles = placeOf(3);
const pouteretz = placeOf(7);
function go(opt = {}) {
  const apex = {};
  let at1 = null;
  const st = BP.run(
    tr,
    opt.preset || 'bob1924',
    {
      heat: opt.heat ?? 3,
      help: opt.help,
      groove,
      drive: opt.drive || {},
      each: (s) => {
        for (const c of tr.curves) if (apex[c.n] == null && s.s >= c.apex) apex[c.n] = s.v;
        if (at1 == null && s.s >= tr.curves[0].s0) at1 = s.v;
      },
    },
    BT,
  );
  st.apex = apex;
  st.at1 = at1;
  st.hot = Object.values(st.Tmax).filter((x) => x > 0.8).length;
  return st;
}
const desc = (st) =>
  st.out
    ? `OUT (${st.out.kind}) at ${st.out.s.toFixed(0)} m`
    : `${fmt(st.time)}  top ${kmh(st.peakV)} km/h  load ${st.peakLoad.toFixed(2)} g  walls ${st.wallHits}  T>0.8 at ${st.hot} curves`;

const base = go();
const revV = reversals.map((c) => base.apex[c.n] * 3.6);
console.log(`    the driver, heat 3: ${desc(base)}`);
console.log(`    at the reversals (km/h): ${reversals.map((c, i) => `${c.name} ${revV[i].toFixed(0)}`).join(', ')}`);
console.log(`    at the other named curves (km/h): ${named.filter((c) => !c.reversal).map((c) => `${c.name} ${c.n} ${(base.apex[c.n] * 3.6).toFixed(0)}`).join(', ')}`);
console.log(`    splits: ${base.splits.map((x) => `${x.name} ${fmt(x.time)}`).join(', ')}  bobs ${JSON.stringify(base.bobs)}`);
const ok = (st) => !st.out && st.time != null;
line(ok(base) && base.time >= 84.5 && base.time <= 86.0, `the driver, heat 3: ${fmt(base.time)} (1:24.50..1:26.00; the Swiss 1:25.02)`);
line(base.peakV * 3.6 >= 80 && base.peakV * 3.6 <= 105, `top speed ${kmh(base.peakV)} km/h (80..105)`);
const RV = [45, 62];
line(Math.min(...revV) >= RV[0] && Math.max(...revV) <= RV[1], `at the reversals ${Math.min(...revV).toFixed(0)}..${Math.max(...revV).toFixed(0)} km/h (${RV[0]}..${RV[1]}; the plan's 35..50, see the History)`);
const LD = [1.5, 3.5];
line(base.peakLoad >= LD[0] && base.peakLoad <= LD[1], `peak load ${base.peakLoad.toFixed(2)} g (${LD[0]}..${LD[1]}; the plan's 1.8..3.5, see the History)`);
line(base.wallHits === 0, `no wall touched (${base.wallHits})`);

const HEATS = { 1: [86.5, 88.0, 87.39], 2: [86.0, 87.5, 86.6], 4: [85.0, 86.5, 85.67] };
for (const h of [1, 2, 4]) {
  const st = go({ heat: h });
  const [lo, hi, real] = HEATS[h];
  line(ok(st) && st.time >= lo && st.time <= hi, `heat ${h}: ${desc(st)} (${fmt(lo)}..${fmt(hi)}; ${fmt(real)})`);
}

const nb = go({ drive: { noBrake: true } });
line(!!nb.out && nb.out.s >= myrtilles.sIn - 20 && nb.out.s <= myrtilles.sOut + 35, `never braking: ${desc(nb)} (out at Les Myrtilles, ${myrtilles.s0.toFixed(0)}..${myrtilles.s1.toFixed(0)} m)`);

// ---------- off the track: the flight (3.3, 4.4) ----------
// the sled that went over flies on from the rim, lands on the ground beyond the bank (Node: the plain slope and the
// seed's forest of bob-physics.js), slides and comes to rest; then sleds thrown over the same rim at 60 and 80 km/h
const toRest = (st) => {
  let n = 0;
  while (st.phase !== 'stopped' && n++ < 120 * 40) BP.step(st, {}, BT);
  return st.fly;
};
const flyDesc = (F) => `left at ${kmh(F.vLeave)} km/h (${F.vUp.toFixed(1)} m/s up), ${F.first ? `${F.first.t.toFixed(2)} s in the air, first touch ${F.first.dist.toFixed(1)} m out and ${F.first.drop.toFixed(1)} m down` : 'never landed'}, ${F.impacts.length} impacts (${F.impacts.map((i) => i.into.toFixed(1)).join(', ')} m/s in), ${F.rest ? `at rest (${F.rest.why}) ${F.rest.dist.toFixed(1)} m from the rim after ${F.rest.t.toFixed(1)} s` : 'not at rest'}, at most ${(F.under * 100).toFixed(1)} cm under the snow`;
const nbF = nb.fly && toRest(nb);
line(!!nbF && nbF.kind === 'over' && nbF.first && nbF.first.t >= 0.3 && nbF.first.t <= 1.5 && nbF.first.dist >= 5 && nbF.first.dist <= 25, `never braking flies: ${nbF ? flyDesc(nbF) : 'no flight'} (0.3..1.5 s, 5..25 m to the first touch)`);
line(!!nbF?.rest && nbF.under <= 0.05 && Math.abs(nbF.rest.under) <= 0.05 && nbF.rest.t <= 10 && nbF.rest.dist >= 10 && nbF.rest.dist <= 60, `and lands on the snow, not under it, and comes to rest (at most 5 cm in at a touch, on the snow at rest, within 10 s, 10..60 m out)`);
// (at curve 4, a curve without plank walls; Les Myrtilles has them, see below)
const c4 = placeOf(4);
const thrownAt = (c, kmhV, w) => {
  const st = BP.create(tr, 'bob1924', { heat: 3, groove });
  BP.go(st);
  const ev = [];
  BP.throwOver(st, c.apex, c.outside, kmhV / 3.6, w, BT);
  let n = 0;
  while (st.phase !== 'stopped' && n++ < 120 * 40) {
    BP.step(st, {}, BT);
    ev.push(...st.events.splice(0));
  }
  return { st, F: st.fly, planks: ev.find((e) => e.type === 'planks') };
};
const thrown = (kmhV, w) => thrownAt(c4, kmhV, w).F;
const f60 = thrown(60, 2), f80 = thrown(80, 2), f80b = thrown(80, 2), f60c = thrown(60, 0.3);
line(f60.first && f60.first.t >= 0.3 && f60.first.t <= 1.2 && f60.first.dist >= 6 && f60.first.dist <= 16, `over curve 4 at 60 km/h, 2 m/s up the wall: ${flyDesc(f60)} (0.3..1.2 s, 6..16 m)`);
line(f80.first && f80.first.t >= 0.3 && f80.first.t <= 1.2 && f80.first.dist >= 8 && f80.first.dist <= 22, `over at 80 km/h, the same: ${flyDesc(f80)} (0.3..1.2 s, 8..22 m)`);
line(f80.first.dist >= f60.first.dist * 1.15 && f80.rest.dist > f60.rest.dist, `faster goes further: first touch ${f80.first.dist.toFixed(1)} against ${f60.first.dist.toFixed(1)} m (at least 15 % further), at rest ${f80.rest.dist.toFixed(1)} against ${f60.rest.dist.toFixed(1)} m`);
line(f60c.first && f60c.first.dist < f60.first.dist && f60c.first.t < f60.first.t, `creeping over (60 km/h, 0.3 m/s up) tips off the edge: ${f60c.first.t.toFixed(2)} s, ${f60c.first.dist.toFixed(1)} m (shorter and sooner than 2 m/s up)`);
line(f80.rest.p.every((x, i) => x === f80b.rest.p[i]) && f80.rest.t === f80b.rest.t, `the same throw twice: at rest at the same place to the last bit`);
line([f60, f80, f60c].every((F) => F.rest && F.under <= 0.05 && Math.abs(F.rest.under) <= 0.05), `none of the thrown sleds under the snow (at most 5 cm in at a touch)`);
// the plank walls on the named curves' rims: a slow sled is held and falls back into the track on its side, a fast one
// breaks through with 40 % of its speed outward
const pSlow = thrownAt(myrtilles, 40, 1), pFast = thrownAt(myrtilles, 80, 2);
line(pSlow.planks?.kind === 'held' && pSlow.planks.vo < BP.PLANK.hold && pSlow.st.out.kind === 'overturn' && !pSlow.st.fly && pSlow.st.phase === 'stopped' && Math.abs(pSlow.st.u) < BT.wall(tr, pSlow.st.s, myrtilles.outside).uRim, `the planks at Les Myrtilles hold a sled over at 40 km/h: ${pSlow.planks ? `${pSlow.planks.kind} at ${pSlow.planks.vo.toFixed(1)} m/s outward` : 'never met'}, overturned and stopped in the track at ${pSlow.st.s.toFixed(0)} m (under ${BP.PLANK.hold} m/s: held)`);
const pvo = pFast.planks?.vo;
line(pFast.planks?.kind === 'broken' && pvo >= BP.PLANK.hold && pFast.F?.rest && pFast.F.under <= 0.05, `and break under one at 80 km/h: ${pFast.planks ? `${pFast.planks.kind} at ${pvo.toFixed(1)} m/s outward, on at ${(pvo * BP.PLANK.through).toFixed(1)}` : 'never met'}, ${pFast.F ? flyDesc(pFast.F) : 'no flight'}`);

const ho = go({ drive: { handsOffFrom: 1 } });
const hoOk = (ho.out && ho.out.s < pouteretz.sOut) || ho.wallHits >= 3;
line(!!hoOk, `hands off the wheel from the first curve: ${desc(ho)}, ${ho.wallHits} wall hits (out, or three hits, by the end of Les Pouteretz at ${pouteretz.sOut.toFixed(0)} m; the plan's: before it, see the History)`);

const fl = go({ drive: { floor: true } });
const flD = fl.time - base.time;
line(ok(fl) && flD >= 5 && flD <= 10, `the floor line: ${desc(fl)}, +${flD.toFixed(2)} s, ${(flD / 19).toFixed(2)} s a curve (5..10 s; 0.2..0.5 a curve)`);

const hiL = go({ drive: { high: true } });
const hiD = hiL.time - base.time;
line(ok(hiL) && hiD >= 1.5 && hiD <= 5 && hiL.hot >= 2, `20 % of the wall too high: ${desc(hiL)}, +${(hiD || 0).toFixed(2)} s (1.5..5 s, T over 0.8 at 2 curves or more)`);

const nob = go({ drive: { noBob: true } });
const nobD = nob.time - base.time;
line(ok(nob) && nobD >= 0.6 && nobD <= 1.6, `no bobbing after the start: +${nobD.toFixed(2)} s (0.6..1.6)`);

line(base.at1 >= 9 && base.at1 <= 10, `a perfect start: ${base.at1.toFixed(2)} m/s at curve 1 (9..10)`);
// the start's keys (4.1): W or ↑ for every stride, Space for the load-in, a tap on a phone for both; a key on the
// other key's marker does nothing; no press ends the push; the load-in rated by the press nearest its window
const loadIn = (at, extra = [], o = {}) => {
  const st = BP.create(tr, 'bob1924', { heat: 3, groove });
  BP.go(st);
  const P0 = st.P, lt = BP.loadTime(P0);
  const loadKey = o.loadKey || 'bob', strideKey = o.strideKey || 'push';
  const presses = (Array.isArray(at) ? at : [at]).map((a2) => [lt + a2, loadKey]).concat(extra);
  let n = 0, phaseAt = null;
  while (n++ < 120 * 8) {
    const ns = BP.nextStride(st);
    const inp = { steer: 0, brake: false, push: false, bob: false, tap: false };
    if (st.phase === 'push') {
      if (!!ns && st.t + 1e-9 >= ns.at - BP.DT / 2) inp[strideKey] = true;
      for (const [p2, key] of presses) if (Math.abs(st.t - p2) < BP.DT / 2) inp[key] = true;
    } else if (phaseAt == null) phaseAt = st.t;
    // after the load-in nothing is pressed (so any bob counted is the load-in's press counted twice)
    BP.step(st, inp, BT);
    if (st.phase === 'run' && st.t > lt + 1) break;
  }
  const made = st.strides.filter((r) => r === 'perfect').length;
  return { st, made, v: st.v, bobs: st.bobs.perfect + st.bobs.good + st.bobs.miss + st.bobs.curve, endedAt: st.tLoad - lt };
};
const S0 = BP.PRESETS.bob1924.start;
const stride3 = BP.strideTime(BP.PRESETS.bob1924, 3);
const clean = loadIn(0), early = loadIn(-S0.loadWin - 0.15), late = loadIn(S0.loadWin + 0.05), none = loadIn([]);
line(clean.st.loadIn === 'clean' && clean.made === S0.strides && early.st.loadIn === 'early' && early.made === S0.strides && late.st.loadIn === 'late' && none.st.loadIn === 'missed', `W for the strides, Space for the load-in: Space in the window ${clean.st.loadIn} (${clean.made} of ${S0.strides} strides perfect); ${(S0.loadWin + 0.15).toFixed(2)} s early ${early.st.loadIn} with all ${early.made} strides still made (the push goes on to the window: rated ${early.endedAt.toFixed(2)} s after its middle); ${(S0.loadWin + 0.05).toFixed(2)} s late ${late.st.loadIn}; none ${none.st.loadIn}`);
line(early.v < clean.v - 0.5 && late.v < clean.v - 0.5 && Math.abs(early.v - late.v) < 0.3, `early and late both stumble: ${clean.v.toFixed(2)} m/s clean, ${early.v.toFixed(2)} early, ${late.v.toFixed(2)} late, a second after the window`);
const twice = loadIn([-0.4, 0.02]);
line(twice.st.loadIn === 'clean', `an early Space and then one in the window: rated by the nearer, ${twice.st.loadIn}`);
const between = loadIn(0, [[stride3 + 0.2, 'push']]);
line(between.st.loadIn === 'clean' && between.made === S0.strides - 1 && between.st.strides.filter((r) => r === 'good').length === 1 && between.st.phase === 'run', `a second W between two strides is a small Miss at most (one stride ${between.st.strides.join(' ')}), and the push goes on to a clean load-in`);
const spaceAmong = loadIn(0, [[stride3, 'bob'], [stride3 + 0.2, 'bob'], [BP.strideTime(BP.PRESETS.bob1924, 6) - 0.1, 'bob']]);
line(spaceAmong.st.loadIn === 'clean' && spaceAmong.made === S0.strides && spaceAmong.st.loadEarly == null, `Space among the strides does nothing: ${spaceAmong.made} of ${S0.strides} strides perfect, no early load-in kept, then ${spaceAmong.st.loadIn}`);
const wLoad = loadIn([], [[BP.loadTime(BP.PRESETS.bob1924), 'push'], [BP.loadTime(BP.PRESETS.bob1924) + 0.05, 'push']]);
line(wLoad.st.loadIn === 'missed' && wLoad.made === S0.strides, `W in the load-in's window does nothing: ${wLoad.made} strides, the load-in ${wLoad.st.loadIn}`);
const taps = loadIn(0, [], { loadKey: 'tap', strideKey: 'tap' });
line(taps.st.loadIn === 'clean' && taps.made === S0.strides, `on a phone a tap for every marker: ${taps.made} of ${S0.strides} strides perfect, the load-in ${taps.st.loadIn}`);
line(clean.bobs === 0, `the Space on the load-in is not also the first bob (${clean.bobs} bobs)`);

const ms = go({ drive: { start: 'miss' } });
const msD = ms.time - base.time;
line(ok(ms) && msD >= 1.5 && msD <= 2.5, `every beat and the load-in missed: ${ms.at1.toFixed(2)} m/s at curve 1, +${msD.toFixed(2)} s over the run (1.5..2.5)`);

const bl = go({ drive: { brakeLong: 0.5 } });
const blD = bl.time - base.time;
line(ok(bl) && blD >= 2 && blD <= 5, `braking 0.5 s too long before each named curve: +${blD.toFixed(2)} s (2..5)`);

const PERSON = { late: 0.15, heights: 0.2, beats: 'good', brakeEarly: 0.4 };
const pe = go({ drive: { person: PERSON } });
line(ok(pe) && pe.wallHits === 0 && pe.time >= 87 && pe.time <= 93, `a person (0.15 s late, heights a fifth off, Good beats, brakes early): ${desc(pe)} (clean, 1:27..1:33)`);
const pz = go({ drive: { person: PERSON }, help: 'easy' });
line(ok(pz) && pz.wallHits === 0 && pz.time >= 86.5 && pz.time <= 91, `easy help, the same person: ${desc(pz)} (clean, 1:26.5..1:31)`);

const a1 = go({ drive: { person: PERSON } });
line(a1.time === pe.time && a1.s === pe.s && a1.u === pe.u && a1.v === pe.v, `the same inputs twice: ${fmt(a1.time)} and ${fmt(pe.time)}, identical to the last bit`);

// ---------- the later Games' presets: a straight and a test curve, no NaN ----------
const tt = BT.makeTrack('test');
for (const p of ['bob1952', 'bob1994']) {
  const st = BP.run(tt, p, { heat: 3, drive: {} }, BT);
  const fine = [st.s, st.u, st.v, st.w, st.T].every(Number.isFinite) && st.s > 100;
  line(fine, `${p} on the test track: ${st.out ? `out at ${st.out.s.toFixed(0)} m` : `${fmt(st.time)}, top ${kmh(st.peakV)} km/h`}, no NaN`);
}

console.log(bad ? `\n${bad} outside the window` : '\nevery window kept');
if (bad) process.exitCode = 1;
